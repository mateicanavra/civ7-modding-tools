import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { RecipePanelProps } from "@civ7/mapgen-studio-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  admitCanonicalConfig,
  createNamedCanonicalConfig,
} from "../../features/configAuthoring/canonicalConfig";
import {
  readSaveStatus,
  type SaveSubmission,
  saveRepoBackedConfig,
  toConfigId,
} from "../../features/mapConfigSave/api";
import {
  readSaveSession,
  replaceSaveSession,
  type SaveSession,
} from "../../features/mapConfigSave/session";
import type { MapConfigSaveDeployStatus } from "../../features/mapConfigSave/status";
import {
  isSaveDeployTerminal,
  previousSaveMessage,
  saveDeployFailureMessage,
} from "../../features/mapConfigSave/status";
import type { StudioOperationsCurrent } from "../../lib/orpc";
import type { AuthoringState } from "../../stores/authoringStore";
import { mergeSaveDeployOperation } from "../operationAdoption";
import {
  identityFromStudioOperationsCurrent,
  type StudioDaemonIdentity,
  sameStudioDaemonIdentity,
} from "../studioEventRecovery";
import type { StudioOperations } from "./useStudioOperations";
import type { ToastFn } from "./useToast";

const SAVE_DEPLOY_TERMINAL_EVENT_TIMEOUT_MS = 5 * 60_000;

type Terminal = Extract<MapConfigSaveDeployStatus, { status: "complete" | "failed" }>;

type Lookup = {
  submission: SaveSubmission;
  lookup: number;
};

type PendingSave = Lookup & {
  saveAsOnly: boolean;
  adopt(): boolean;
  stopWaiting(status?: Terminal): void;
  waiting: boolean;
};

export type UseSaveDeployArgs = {
  enabled?: boolean;
  onSaveStart?(): void;
  /** A store edit or import can precede the next React render. */
  getDocument(): Pick<AuthoringState, "documentGeneration" | "canonicalConfig" | "startingCopy">;
  saveDeployOperation: StudioOperations["saveDeployOperation"];
  setPendingSaveId: StudioOperations["setPendingSaveId"];
  setSaveDeployOperation: StudioOperations["setSaveDeployOperation"];
  saveDeployRunning: StudioOperations["saveDeployRunning"];
  browserRunning: boolean;
  runInGameRunning: StudioOperations["runInGameRunning"];
  /**
   * Save As installs the latest working values under the new identity and
   * compares subsequent saves against the submitted project copy.
   */
  installCanonicalConfig: AuthoringState["installCanonicalConfig"];
  /**
   * Baseline-only adoption for save-to-current: the just-saved values become
   * the loaded baseline WITHOUT touching the canonical config (edits made
   * while the save was in flight survive) and without a revision bump.
   */
  adoptSavedBaseline: AuthoringState["adoptSavedBaseline"];
  toast: ToastFn;
};

export type UseSaveDeployResult = {
  /** Only the validated hello/current pair can establish the source of future events. */
  reconcileSaveDeploy(current: StudioOperationsCurrent | null): void;
  checkSaveStatus?: () => Promise<void>;
  saveReview?: RecipePanelProps["saveReview"];
  saveAsOnly: boolean;
  openConfig: AuthoringState["installCanonicalConfig"];
  saveDialogState: { open: boolean; name: string; description?: string };
  openSaveDialog: (seed?: { name?: string; description?: string }) => void;
  closeSaveDialog: () => void;
  handleSaveDialogConfirm: (args: { name: string; description?: string }) => Promise<void>;
  handleSaveAsNew: () => void;
  handleSaveToCurrent: () => Promise<void>;
};

/** Tracks the editor's pending save. Only the daemon can admit or finish an operation. */
export function useSaveDeploy(args: UseSaveDeployArgs): UseSaveDeployResult {
  const {
    getDocument,
    onSaveStart,
    saveDeployOperation,
    setPendingSaveId,
    setSaveDeployOperation,
    saveDeployRunning,
    browserRunning,
    runInGameRunning,
    installCanonicalConfig,
    adoptSavedBaseline,
    toast,
  } = args;
  const [saveDialogState, setSaveDialogState] = useState({
    open: false,
    name: "",
    description: "",
  });
  const [session, setSession] = useState<SaveSession>(() =>
    args.enabled === false ? null : readSaveSession()
  );
  const restored = session && typeof session === "object" ? session : null;
  const [previousStatus, setPreviousStatus] = useState<MapConfigSaveDeployStatus | null>(null);
  // A reloaded tab has a lookup, never the original document's adoption callback.
  const pendingRef = useRef<Lookup | PendingSave | null>(
    restored ? { submission: restored, lookup: 0 } : null
  );
  const [needsStatus, setNeedsStatus] = useState(false);
  const daemonRef = useRef<StudioDaemonIdentity | null>(null);

  useEffect(
    () => () => {
      const pending = pendingRef.current;
      if (!pending) return;
      pending.lookup++;
      if ("waiting" in pending) {
        pendingRef.current = null;
        pending.stopWaiting();
      }
    },
    []
  );

  const finishSubmission = useCallback(
    (pending: PendingSave, adopted: boolean) => {
      const next = pending.saveAsOnly && !adopted ? "save-as-only" : null;
      if (replaceSaveSession(pending.submission, next)) {
        setSession(next);
      } else {
        setSession("unavailable");
        toast("Studio could not clear the previous Save. Reload to check its status.", {
          variant: "error",
        });
      }
    },
    [toast]
  );

  const settle = useCallback(
    (pending: PendingSave, status: Terminal) => {
      if (pendingRef.current !== pending || pending.submission.requestId !== status.requestId)
        return;
      pendingRef.current = null;
      pending.stopWaiting(status);
      setNeedsStatus(false);
      finishSubmission(pending, Boolean(status.saved && status.deployed && pending.adopt()));
      if (status.saved === undefined || status.deployed === undefined) {
        const saved =
          status.saved === undefined
            ? "Save status unknown"
            : status.saved
              ? "Config saved"
              : "Config not saved";
        // Restoring the source cannot tell us which files the installer copied.
        const deployed =
          status.deployed === undefined
            ? "Deployment status unknown"
            : status.deployed
              ? "Deployed"
              : "Not deployed";
        const guidance =
          status.deployed === undefined && status.recoveryActions.includes("inspect-deploy-output")
            ? "Check the deployment output and installed files before saving again."
            : "Check the result before saving again.";
        toast(`${saved}. ${deployed}. ${guidance}`, { variant: "error" });
        return;
      }
      if (!status.saved || !status.deployed) {
        const message = saveDeployFailureMessage(status.safeFailureCategory);
        toast(
          status.safeFailureCategory === "source-conflict"
            ? message
            : `Config save failed: ${message}`,
          {
            variant: "error",
          }
        );
        return;
      }
      if (status.ok) {
        toast("Config saved and deployed.", { variant: "success" });
      } else {
        toast(
          status.safeFailureCategory === "cleanup"
            ? "Config saved and deployed, but cleanup failed."
            : "Config saved and deployed before the service stopped.",
          { variant: "error" }
        );
      }
    },
    [finishSubmission, toast]
  );

  const checkSaveStatus = useCallback(
    async (manual = true) => {
      const pending = pendingRef.current;
      if (!pending) return;
      const daemon = daemonRef.current;
      const lookup = ++pending.lookup;
      const isCurrent = () =>
        pendingRef.current === pending && daemonRef.current === daemon && pending.lookup === lookup;
      const unknown = () => {
        if (isCurrent() && !("waiting" in pending)) setPreviousStatus(null);
        if (manual && isCurrent())
          toast("Save status unknown. Check again later.", { variant: "info" });
      };
      if (!daemon) return unknown();
      // The authenticated host scopes the lookup to the actor and installation.
      // A snapshot identifies its reader. The retained receipt must match its issuer.
      let status: MapConfigSaveDeployStatus;
      try {
        status = await readSaveStatus(pending.submission);
      } catch {
        return unknown();
      }
      if (!isCurrent() || status.requestId !== pending.submission.requestId) return unknown();
      if (!("waiting" in pending)) {
        // A terminal receipt is historical. Later events don't need to re-fetch it.
        if (isSaveDeployTerminal(status)) pendingRef.current = null;
        setPreviousStatus(status);
        return;
      }
      setSaveDeployOperation((current) =>
        current &&
        current.requestId !== pending.submission.requestId &&
        current.status === "running"
          ? current
          : status
      );
      if (isSaveDeployTerminal(status)) settle(pending, status);
      else if (manual) {
        toast(
          status.status === "running"
            ? "Save is still running."
            : "Save status unknown. Check again later.",
          { variant: "info" }
        );
      }
    },
    [setSaveDeployOperation, settle, toast]
  );

  const reconcileSaveDeploy = useCallback(
    (current: StudioOperationsCurrent | null) => {
      daemonRef.current = current && identityFromStudioOperationsCurrent(current);
      const pending = pendingRef.current;
      if (!pending || !current) return;
      const { active, recent } = current.saveDeploy;
      const { requestId, origin } = pending.submission;
      if (!("waiting" in pending)) {
        void checkSaveStatus(false);
        return;
      }
      if (active?.requestId === requestId && sameStudioDaemonIdentity(origin, daemonRef.current))
        return;
      // Hide an unverified same-ID result, keeping another active operation visible.
      if ((active ?? recent[0])?.requestId === requestId) setSaveDeployOperation(null);
      void checkSaveStatus(false);
    },
    [checkSaveStatus, setSaveDeployOperation]
  );

  const resolveReview = useCallback(
    (next: "save-as-only" | null) => {
      const pending = pendingRef.current;
      if (pending && "waiting" in pending) {
        toast("Check the pending Save before opening a project map.", { variant: "info" });
        return false;
      }
      if (!replaceSaveSession(session, next)) {
        toast("Studio could not remember your choice. Your draft is unchanged.", {
          variant: "error",
        });
        return false;
      }
      pendingRef.current = null;
      setPreviousStatus(null);
      setSession(next);
      return true;
    },
    [session, toast]
  );

  const openConfig = useCallback<AuthoringState["installCanonicalConfig"]>(
    (next, project) => {
      if (project && session && !resolveReview(null)) return;
      installCanonicalConfig(next, project);
    },
    [installCanonicalConfig, resolveReview, session]
  );

  const saveCanonicalConfig = useCallback(
    async (
      intent: SaveSubmission["intent"],
      value: MapConfigEnvelope,
      adopt: (current: MapConfigEnvelope) => boolean
    ) => {
      const unresolved = pendingRef.current;
      if (
        restored ||
        session === "unavailable" ||
        (intent === "current" && session === "save-as-only")
      ) {
        toast("Review the previous Save or reopen a project map. No Save was sent.", {
          variant: "error",
        });
        return;
      }
      if (unresolved && (!("waiting" in unresolved) || !unresolved.waiting)) {
        toast("Save status unknown. Check status before saving again.", { variant: "info" });
        return;
      }
      if (unresolved || browserRunning || runInGameRunning || saveDeployRunning) {
        const reason = unresolved
          ? "Save/deploy admission is already in progress"
          : browserRunning
            ? "Map generation is running"
            : runInGameRunning
              ? "Run in Game is running"
              : "Save/deploy is already running";
        toast(`Config save failed: ${reason}; finish that operation before saving.`, {
          variant: "error",
        });
        return;
      }
      if (admitCanonicalConfig(value) === undefined) {
        toast("Config save failed: Config is invalid for this recipe.", { variant: "error" });
        return;
      }

      const origin = daemonRef.current;
      if (!origin?.serverInstanceId || !origin.serverStartedAt) {
        toast("Waiting for the Studio daemon. No Save was sent.", { variant: "info" });
        return;
      }
      const { documentGeneration, startingCopy } = getDocument();
      const target =
        intent === "create"
          ? ({ intent } as const)
          : startingCopy && ({ intent, startingCopy } as const);
      if (!target) {
        toast(
          "Studio could not verify the starting copy. Use Save & Deploy As or reopen the project map.",
          {
            variant: "error",
          }
        );
        return;
      }
      const requestId = `studio-save-deploy-${crypto.randomUUID()}`;
      const submission: SaveSubmission = {
        requestId,
        origin,
        canonicalConfig: value,
        ...target,
      };
      if (!replaceSaveSession(session, submission)) {
        toast("Studio could not record this request. No Save was sent.", { variant: "error" });
        return;
      }
      // Register before dispatch: the stream can win the race with the HTTP reply.
      return new Promise<Terminal | undefined>((resolve) => {
        const pending: PendingSave = {
          submission,
          saveAsOnly: session === "save-as-only",
          lookup: 0,
          waiting: true,
          adopt: () => {
            const current = getDocument();
            return (
              current.documentGeneration === documentGeneration && adopt(current.canonicalConfig)
            );
          },
          stopWaiting: (status) => {
            clearTimeout(timeoutId);
            if (!pending.waiting) return;
            setPendingSaveId((current) => (current === requestId ? null : current));
            pending.waiting = false;
            resolve(status);
          },
        };
        const timeoutId = setTimeout(() => {
          // Expiring the local wait does not authorize another submission.
          pending.stopWaiting();
          setNeedsStatus(true);
          toast("Save status unknown. Check status before saving again.", {
            variant: "info",
          });
        }, SAVE_DEPLOY_TERMINAL_EVENT_TIMEOUT_MS);
        pendingRef.current = pending;
        onSaveStart?.();
        setPendingSaveId(requestId);

        const reportUnknown = () => {
          if (pendingRef.current !== pending || !pending.waiting) return;
          toast("Save status unknown. Waiting for the original operation.", { variant: "info" });
        };
        void saveRepoBackedConfig(pending.submission).then((result) => {
          if (pendingRef.current !== pending) return;
          if (!sameStudioDaemonIdentity(origin, daemonRef.current)) return;
          if (!result.isSuccess) {
            const data = result.definedError?.data;
            if (
              !result.definedError ||
              !data?.beforeWrite ||
              data.requestId !== requestId ||
              !["BAD_REQUEST", "CONFLICT", "SERVICE_UNAVAILABLE"].includes(result.definedError.code)
            ) {
              reportUnknown();
              return;
            }
            // This call was refused. That does not invalidate a prior receipt.
            pendingRef.current = null;
            pending.stopWaiting();
            setNeedsStatus(false);
            finishSubmission(pending, false);
            toast(saveDeployFailureMessage(data.safeFailureCategory), { variant: "error" });
            return;
          }
          const status = result.data;
          if (status.requestId !== requestId) {
            reportUnknown();
            return;
          }
          setSaveDeployOperation((current) => {
            // The stream may already show a later phase or another operation.
            if (current === null || current === saveDeployOperation) return status;
            if (current.requestId !== requestId || !isSaveDeployTerminal(status)) return current;
            return mergeSaveDeployOperation(current, status);
          });
          if (isSaveDeployTerminal(status)) settle(pending, status);
        }, reportUnknown);
      });
    },
    [
      browserRunning,
      runInGameRunning,
      saveDeployRunning,
      session,
      restored,
      finishSubmission,
      getDocument,
      onSaveStart,
      saveDeployOperation,
      setPendingSaveId,
      setSaveDeployOperation,
      settle,
      toast,
    ]
  );

  const openSaveDialog = useCallback((seed?: { name?: string; description?: string }) => {
    setSaveDialogState({
      open: true,
      name: seed?.name ?? "",
      description: seed?.description ?? "",
    });
  }, []);
  const closeSaveDialog = useCallback(
    () => setSaveDialogState((current) => ({ ...current, open: false })),
    []
  );

  const handleSaveDialogConfirm = useCallback(
    async ({ name, description }: { name: string; description?: string }) => {
      const { canonicalConfig } = getDocument();
      const next = createNamedCanonicalConfig({
        current: canonicalConfig,
        id: toConfigId(name),
        name,
        description,
      });
      if (next === undefined) {
        toast("Config save failed: config is invalid for this recipe.", { variant: "error" });
        closeSaveDialog();
        return;
      }
      if (next.id === canonicalConfig.id) {
        toast(saveDeployFailureMessage("config-exists"), { variant: "error" });
        return;
      }
      const receipt = await saveCanonicalConfig("create", next, (current) => {
        if (current === canonicalConfig) {
          installCanonicalConfig(next, next);
          return true;
        }
        const renamedCurrent = createNamedCanonicalConfig({
          current,
          id: next.id,
          name: next.name,
          description: next.description,
        });
        if (renamedCurrent === undefined) return false;
        installCanonicalConfig(renamedCurrent, next);
        return true;
      });
      if (receipt?.status === "failed" && receipt.safeFailureCategory === "config-exists") return;
      closeSaveDialog();
    },
    [getDocument, closeSaveDialog, saveCanonicalConfig, installCanonicalConfig, toast]
  );

  const handleSaveAsNew = useCallback(() => {
    const { canonicalConfig } = getDocument();
    openSaveDialog({
      name: `Copy of ${canonicalConfig.name}`,
      description: canonicalConfig.description,
    });
  }, [getDocument, openSaveDialog]);

  const handleSaveToCurrent = useCallback(async () => {
    const { canonicalConfig } = getDocument();
    await saveCanonicalConfig("current", canonicalConfig, () => {
      adoptSavedBaseline(canonicalConfig);
      return true;
    });
  }, [adoptSavedBaseline, getDocument, saveCanonicalConfig]);

  return {
    reconcileSaveDeploy,
    checkSaveStatus:
      needsStatus || (restored && !(previousStatus && isSaveDeployTerminal(previousStatus)))
        ? () => checkSaveStatus()
        : undefined,
    saveReview:
      restored || session === "unavailable"
        ? {
            requestId: restored?.requestId,
            target: restored
              ? { id: restored.canonicalConfig.id, name: restored.canonicalConfig.name }
              : undefined,
            message: restored
              ? previousSaveMessage(previousStatus)
              : "Previous Save unavailable. The result is unknown.",
            onKeepDraft: () => resolveReview("save-as-only"),
          }
        : undefined,
    saveAsOnly: session === "save-as-only",
    openConfig,
    saveDialogState,
    openSaveDialog,
    closeSaveDialog,
    handleSaveDialogConfirm,
    handleSaveAsNew,
    handleSaveToCurrent,
  };
}
