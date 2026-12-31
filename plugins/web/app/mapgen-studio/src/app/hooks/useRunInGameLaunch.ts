import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { WorldSettings } from "@civ7/mapgen-studio-ui/types";
import { safe } from "@orpc/client";
import { useEffect, useRef, useState } from "react";
import { getCiv7MapSizePreset } from "../../features/civ7Setup/mapSizes";
import {
  formatCiv7StudioSeedError,
  parseCiv7StudioSeed,
} from "../../features/civ7Setup/seedPolicy";
import type { Civ7StudioSetupConfig } from "../../features/civ7Setup/setupConfig";
import { admitCanonicalConfig } from "../../features/configAuthoring/canonicalConfig";
import {
  type RunInGameClientSnapshot,
  snapshotRunInGameInputs,
} from "../../features/runInGame/clientState";
import {
  createRunAttempt,
  matchesRunSession,
  type RunAttempt,
  type RunSession,
  readRunSession,
  replaceRunSession,
} from "../../features/runInGame/session";
import type { RunInGameOperationStatus } from "../../features/runInGame/status";
import { orpcClient } from "../../lib/orpc";
import type { RunState } from "../../stores/runStore";
import { mergeRunInGameOperation } from "../operationAdoption";
import type { StudioDaemonIdentity } from "../studioEventRecovery";
import { useLatestRef } from "./useLatestRef";
import type { RunContext } from "./useRunInGame";
import type { StudioOperations } from "./useStudioOperations";

export type RunLaunchArgs = RunContext & {
  /** Identity from the authenticated hello and matching Current, never from storage. */
  origin: StudioDaemonIdentity | null;
  seed: string;
  gameSeed: string;
  worldSettings: WorldSettings;
  canonicalConfig: MapConfigEnvelope;
  setupConfig: Civ7StudioSetupConfig;
  setRunInGameOperation: StudioOperations["setRunInGameOperation"];
  setRunInGameSnapshot: RunState["setRunInGameSnapshot"];
  setLocalError: StudioOperations["setLocalError"];
};

type LocalRun = {
  attempt: RunSession;
  submitted?: RunInGameClientSnapshot;
  receipt?: RunInGameOperationStatus;
};

const unavailable = "Run in Game could not verify this tab’s saved request.";
const unknownStatus =
  "Run in Game status unknown. Check the original request before launching again.";

/** Studio mounts only the observer. None of these commands run on mount or Current. */
export function useRunInGameLaunch(args: RunLaunchArgs) {
  const { origin, setLocalError, toast } = args;
  const [local, setLocal] = useState<LocalRun>(() => ({ attempt: readRunSession() }));
  const latest = useLatestRef({ args, local });
  // A response can settle before React commits the next render. Consume each command once.
  const command = useRef<LocalRun | "busy" | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function isCurrent() {
    return (
      mounted.current &&
      latest.current.local === local &&
      latest.current.args === args &&
      command.current !== local
    );
  }

  function fail(message: string) {
    setLocalError(message);
    toast(message, { variant: "error" });
  }

  async function request(
    action: "start" | "status" | "cancel",
    attempt: RunAttempt,
    submitted?: RunInGameClientSnapshot
  ) {
    command.current = "busy";
    setLocalError(null);
    setLocal({ attempt, submitted });
    try {
      const result =
        action === "start"
          ? await safe(orpcClient.runInGame.start(attempt))
          : await safe(orpcClient.runInGame[action](attempt));
      if (!mounted.current) return;
      if (!matchesRunSession(attempt)) {
        setLocal({ attempt: "unavailable" });
        return fail(unavailable);
      }
      if (!result.isSuccess) {
        const error = result.definedError;
        if (
          action === "start" &&
          error &&
          (error.code === "CONFLICT" ||
            error.code === "BAD_REQUEST" ||
            error.code === "SERVICE_UNAVAILABLE") &&
          error.data?.beforeWrite === true &&
          error.data.requestId === attempt.requestId
        ) {
          const reasons = {
            CONFLICT: "Another operation is in progress.",
            BAD_REQUEST: "Check the map and game settings.",
            SERVICE_UNAVAILABLE: "Game controls are unavailable.",
          };

          if (!replaceRunSession(attempt, null)) {
            setLocal({ attempt: "unavailable" });
            return fail(unavailable);
          }
          setLocal({ attempt: null });
          return fail(`Run in Game failed: ${reasons[error.code]}`);
        }
        if (error?.code === "GONE") return fail("The original Run in Game receipt has expired.");
        if (error?.code === "NOT_FOUND") return fail("No matching Run in Game receipt was found.");
        return fail(unknownStatus);
      }
      const receipt = result.data;
      if (
        receipt?.requestId !== attempt.requestId ||
        !receipt.diagnosticsId ||
        !Array.isArray(receipt.recoveryActions)
      )
        return fail(unknownStatus);
      setLocal({ attempt, submitted, receipt });
      // A recovered receipt is separate from global activity and cannot adopt a new editor.
      if (submitted) args.setRunInGameSnapshot(submitted);
      args.setRunInGameOperation((current) => {
        if (
          current &&
          (current.requestId !== receipt.requestId ||
            current.diagnosticsId !== receipt.diagnosticsId)
        )
          return current;
        if (!current && action !== "start") return current;
        return mergeRunInGameOperation(current, receipt);
      });
    } finally {
      command.current = local;
    }
  }

  async function handleRunInGame() {
    if (!isCurrent()) return;
    if (command.current === "busy" || args.runInGameRunning || args.saveDeployRunning) {
      toast(
        command.current === "busy"
          ? "Run in Game is still being admitted; wait for the request to settle."
          : args.runInGameRunning
            ? "Run in Game is already running — check the status chip in the Game bar."
            : "Save & Deploy is in progress; wait for it to finish before launching.",
        { variant: "info" }
      );
      return;
    }
    if (!origin) return fail("Game controls are unavailable.");
    if (local.attempt === "unavailable") return fail(unavailable);
    if (
      local.attempt &&
      local.receipt?.status !== "cancelled" &&
      !(local.receipt?.status === "failed" && local.receipt.recoveryActions.includes("retry-run"))
    )
      return fail(
        local.receipt
          ? "The original Run in Game request does not allow another launch."
          : unknownStatus
      );
    const seed = parseCiv7StudioSeed(args.seed);
    if (!seed.ok) return fail(formatCiv7StudioSeedError(seed));
    const gameSeed = parseCiv7StudioSeed(args.gameSeed);
    if (!gameSeed.ok) return fail(`Game ${formatCiv7StudioSeedError(gameSeed).toLowerCase()}`);
    const canonicalConfig = admitCanonicalConfig(args.canonicalConfig);
    if (!canonicalConfig) return fail("Run in Game failed: config is invalid for this recipe.");
    let attempt: RunAttempt;
    let submitted: RunInGameClientSnapshot;
    try {
      const snapshot = snapshotRunInGameInputs({
        authoringRevision: args.authoringRevision,
        canonicalConfig,
        seed: seed.value,
        gameSeed: gameSeed.value,
        worldSettings: {
          mapSize: getCiv7MapSizePreset(args.worldSettings.mapSize).id,
          playerCount: args.worldSettings.playerCount,
          resources: args.worldSettings.resources,
        },
        setupConfig: args.setupConfig,
      });
      attempt = createRunAttempt(snapshot.launchEnvelope, origin);
      submitted = Object.freeze({ ...snapshot, requestId: attempt.requestId });
    } catch {
      return fail("Run in Game could not prepare the current settings.");
    }
    if (!replaceRunSession(local.attempt, attempt)) {
      setLocal({ attempt: "unavailable" });
      return fail(unavailable);
    }
    await request("start", attempt, submitted);
  }

  async function lookup(action: "status" | "cancel") {
    if (!isCurrent() || !origin || command.current === "busy") return;
    const { attempt, submitted, receipt } = local;
    if (!attempt || attempt === "unavailable") return;
    if (action === "cancel" && receipt?.status !== "running") return;
    if (!matchesRunSession(attempt)) {
      setLocal({ attempt: "unavailable" });
      return fail(unavailable);
    }
    await request(action, attempt, submitted);
  }

  return {
    handleRunInGame,
    checkRunInGame: () => lookup("status"),
    cancelRunInGame: () => lookup("cancel"),
    runAttempt: local.attempt,
    runReceipt: local.receipt,
  };
}
