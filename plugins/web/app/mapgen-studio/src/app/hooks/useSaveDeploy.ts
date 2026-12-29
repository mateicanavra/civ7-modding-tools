import type { MapConfigEnvelope } from "@swooper/mapgen-config";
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
import type { MapConfigSaveDeployStatus } from "../../features/mapConfigSave/status";
import {
  isSaveDeployTerminal,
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
import { useLatestRef } from "./useLatestRef";
import type { StudioOperations } from "./useStudioOperations";
import type { ToastFn } from "./useToast";

const SAVE_DEPLOY_TERMINAL_EVENT_TIMEOUT_MS = 5 * 60_000;

type Terminal = Extract<MapConfigSaveDeployStatus, { status: "complete" | "failed" }>;

type PendingSave = {
  submission: SaveSubmission;
  origin: StudioDaemonIdentity | null;
  lookup: number;
  onSaved(): void;
  stopWaiting(status?: Terminal): void;
  waiting: boolean;
};

export type UseSaveDeployArgs = {
  documentGeneration: number;
  saveDeployOperation: StudioOperations["saveDeployOperation"];
  setPendingSaveId: StudioOperations["setPendingSaveId"];
  setSaveDeployOperation: StudioOperations["setSaveDeployOperation"];
  saveDeployRunning: StudioOperations["saveDeployRunning"];
  browserRunning: boolean;
  runInGameRunning: StudioOperations["runInGameRunning"];
  canonicalConfig: MapConfigEnvelope;
  /**
   * Whole-envelope install for save-as-new identity adoption. When working
   * values changed during the save, the install receives those latest values;
   * `adoptSavedBaseline` then restores the values that were actually saved as
   * the working-change baseline.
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
  observeSaveDeploy(status: MapConfigSaveDeployStatus): void;
  saveDialogState: { open: boolean; name: string; description?: string };
  openSaveDialog: (seed?: { name?: string; description?: string }) => void;
  closeSaveDialog: () => void;
  handleSaveDialogConfirm: (args: { name: string; description?: string }) => Promise<void>;
  handleSaveAsNew: () => void;
  handleSaveToCurrent: () => Promise<void>;
  canSaveToCurrent: boolean;
};

/** Tracks the editor's pending save. Only the daemon can admit or finish an operation. */
export function useSaveDeploy(args: UseSaveDeployArgs): UseSaveDeployResult {
  const {
    documentGeneration,
    saveDeployOperation,
    setPendingSaveId,
    setSaveDeployOperation,
    saveDeployRunning,
    browserRunning,
    runInGameRunning,
    canonicalConfig,
    installCanonicalConfig,
    adoptSavedBaseline,
    toast,
  } = args;
  const [saveDialogState, setSaveDialogState] = useState({
    open: false,
    name: "",
    description: "",
  });
  const pendingRef = useRef<PendingSave | null>(null);
  const [needsStatus, setNeedsStatus] = useState(false);
  const daemonRef = useRef<StudioDaemonIdentity | null>(null);
  const generationRef = useLatestRef(documentGeneration);
  const canonicalConfigRef = useLatestRef(canonicalConfig);

  useEffect(
    () => () => {
      const pending = pendingRef.current;
      pendingRef.current = null;
      pending?.stopWaiting();
    },
    []
  );

  const settle = useCallback(
    (pending: PendingSave, status: Terminal) => {
      if (pendingRef.current !== pending || pending.submission.requestId !== status.requestId)
        return;
      pendingRef.current = null;
      pending.stopWaiting(status);
      setNeedsStatus(false);
      if (status.saved === undefined || status.deployed === undefined) {
        const saved =
          status.saved === undefined
            ? "Save status unknown"
            : status.saved
              ? "Config saved"
              : "Config not saved";
        const deployed =
          status.deployed === undefined
            ? "deployment status unknown"
            : status.deployed
              ? "deployed"
              : "not deployed";
        toast(`${saved}; ${deployed}. Check the result before saving again.`, { variant: "error" });
        return;
      }
      if (!status.saved || !status.deployed) {
        toast(`Config save failed: ${saveDeployFailureMessage(status.safeFailureCategory)}`, {
          variant: "error",
        });
        return;
      }
      pending.onSaved();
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
    [toast]
  );

  const observeSaveDeploy = useCallback(
    (status: MapConfigSaveDeployStatus) => {
      const pending = pendingRef.current;
      if (
        pending &&
        isSaveDeployTerminal(status) &&
        sameStudioDaemonIdentity(pending.origin, daemonRef.current)
      ) {
        settle(pending, status);
      }
    },
    [settle]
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
        if (manual && isCurrent())
          toast("Save status unknown. Check again later.", { variant: "info" });
      };
      if (!daemon) return unknown();
      // The authenticated host scopes the lookup to the actor and installation.
      // A replacement daemon's current snapshot alone cannot confirm this draft.
      let status: MapConfigSaveDeployStatus;
      try {
        status = await readSaveStatus(pending.submission);
      } catch {
        return unknown();
      }
      if (!isCurrent() || status.requestId !== pending.submission.requestId) return unknown();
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
      if (!sameStudioDaemonIdentity(pending.origin, daemonRef.current)) {
        // The snapshot was just adopted for the Game bar. Do not display a
        // different daemon's same-ID result until it matches the submission.
        if ((active ?? recent[0])?.requestId === pending.submission.requestId) {
          setSaveDeployOperation(null);
        }
        void checkSaveStatus(false);
        return;
      }
      if (active?.requestId === pending.submission.requestId) return;
      const match = recent.find((row) => row.requestId === pending.submission.requestId);
      if (match) observeSaveDeploy(match);
      else void checkSaveStatus(false);
    },
    [checkSaveStatus, observeSaveDeploy, setSaveDeployOperation]
  );

  const saveCanonicalConfig = useCallback(
    async (intent: SaveSubmission["intent"], value: MapConfigEnvelope, onSaved: () => void) => {
      const unresolved = pendingRef.current;
      if (unresolved && !unresolved.waiting) {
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

      const requestId = `studio-save-deploy-${crypto.randomUUID()}`;
      // Register before dispatch: the stream can win the race with the HTTP reply.
      return new Promise<Terminal | undefined>((resolve) => {
        const pending: PendingSave = {
          submission: { requestId, intent, canonicalConfig: value },
          origin: daemonRef.current,
          lookup: 0,
          waiting: true,
          onSaved: () => {
            if (generationRef.current === documentGeneration) onSaved();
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
        setPendingSaveId(requestId);

        const reportUnknown = () => {
          if (pendingRef.current !== pending || !pending.waiting) return;
          toast("Save status unknown. Waiting for the original operation.", { variant: "info" });
        };
        void saveRepoBackedConfig(pending.submission).then((result) => {
          if (pendingRef.current !== pending) return;
          if (
            pending.origin !== daemonRef.current &&
            !sameStudioDaemonIdentity(pending.origin, daemonRef.current)
          )
            return;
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
      generationRef,
      documentGeneration,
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
      const receipt = await saveCanonicalConfig("create", next, () => {
        const current = canonicalConfigRef.current;
        if (current === canonicalConfig) {
          installCanonicalConfig(next);
        } else {
          const renamedCurrent = createNamedCanonicalConfig({
            current,
            id: next.id,
            name: next.name,
            description: next.description,
          });
          if (renamedCurrent !== undefined) {
            installCanonicalConfig(renamedCurrent);
            adoptSavedBaseline(next.config);
          }
        }
      });
      if (receipt?.status === "failed" && receipt.safeFailureCategory === "config-exists") return;
      closeSaveDialog();
    },
    [
      canonicalConfig,
      closeSaveDialog,
      saveCanonicalConfig,
      adoptSavedBaseline,
      canonicalConfigRef,
      installCanonicalConfig,
      toast,
    ]
  );

  const handleSaveAsNew = useCallback(() => {
    openSaveDialog({
      name: `Copy of ${canonicalConfig.name}`,
      description: canonicalConfig.description,
    });
  }, [canonicalConfig.description, canonicalConfig.name, openSaveDialog]);

  const handleSaveToCurrent = useCallback(async () => {
    await saveCanonicalConfig("current", canonicalConfig, () =>
      adoptSavedBaseline(canonicalConfig.config)
    );
  }, [adoptSavedBaseline, canonicalConfig, saveCanonicalConfig]);

  return {
    reconcileSaveDeploy,
    checkSaveStatus: needsStatus ? () => checkSaveStatus() : undefined,
    observeSaveDeploy,
    saveDialogState,
    openSaveDialog,
    closeSaveDialog,
    handleSaveDialogConfirm,
    handleSaveAsNew,
    handleSaveToCurrent,
    canSaveToCurrent: !needsStatus,
  };
}
