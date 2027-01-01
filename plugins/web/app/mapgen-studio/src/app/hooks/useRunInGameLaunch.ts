import { supportsStudioDraftSetup } from "@civ7/mapgen-catalog/editor";
import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { WorldSettings } from "@civ7/mapgen-studio-ui/types";
import { canonicalSortedJson } from "@civ7/studio-run-workspace";
import { safe } from "@orpc/client";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { findRecipeArtifacts } from "../../recipes/catalog";
import type { RunState } from "../../stores/runStore";
import { MAP_SIZE_SHORT } from "../../ui/constants";
import { mergeRunInGameOperation } from "../operationAdoption";
import { type StudioDaemonIdentity, sameStudioDaemonIdentity } from "../studioEventRecovery";
import { useLatestRef } from "./useLatestRef";
import type { RunContext } from "./useRunInGame";
import type { StudioOperations } from "./useStudioOperations";

export type RunLaunchArgs = RunContext & {
  /** Identity from the authenticated hello and matching Current, never from storage. */
  origin: StudioDaemonIdentity | null;
  /** Selection gates a fresh Start only. Exact checks must survive an ordinary replacement. */
  studioStart: boolean;
  seed: string;
  gameSeed: string;
  worldSettings: WorldSettings;
  canonicalConfig: MapConfigEnvelope;
  setupConfig: Civ7StudioSetupConfig;
  runInGameOperation: StudioOperations["runInGameOperation"];
  setRunInGameOperation: StudioOperations["setRunInGameOperation"];
  setRunInGameSnapshot: RunState["setRunInGameSnapshot"];
  setLocalError: StudioOperations["setLocalError"];
};

type Draft = Pick<
  RunLaunchArgs,
  "seed" | "gameSeed" | "worldSettings" | "setupConfig" | "authoringRevision"
> & { canonicalConfig: MapConfigEnvelope | undefined };

/** The installed slot still has to be verified by Operations. This only gates fresh Start. */
function draftProblem({ canonicalConfig, setupConfig, worldSettings }: RunLaunchArgs) {
  const slot = findRecipeArtifacts(canonicalConfig.recipe)?.draft;
  if (!slot) return "No draft registration is available for this recipe.";
  const { mapSize, playerCount } = worldSettings;
  if (!supportsStudioDraftSetup(slot, mapSize, playerCount)) {
    const size = slot.sizes.find((row) => row.mapSizeId === mapSize);
    const label = MAP_SIZE_SHORT[mapSize] ?? mapSize;
    return size
      ? `Choose ${size.minPlayers} to ${size.maxPlayers} players for ${label}.`
      : `This draft does not support ${label}. Choose a different map size.`;
  }
  if (worldSettings.resources !== "balanced" && worldSettings.resources !== "strategic")
    return "This draft has an unsupported resource setting.";
  if (setupConfig.mapScript !== undefined)
    return "This setup selects a different map script. Choose a setup that uses the draft map.";
  const outside = setupConfig.playerOptions.find(
    ({ playerId }) =>
      !Number.isInteger(playerId) || playerId < 0 || playerId >= worldSettings.playerCount
  );
  if (outside)
    return `Player ${outside.playerId + 1} has settings outside this roster. Adjust the player count or choose another setup.`;
}

/** Compare the same immutable inputs Start would submit, before adding request identity. */
function prepareDraft(args: Draft) {
  const seed = parseCiv7StudioSeed(args.seed);
  if (!seed.ok) return { error: formatCiv7StudioSeedError(seed) };
  const gameSeed = parseCiv7StudioSeed(args.gameSeed);
  if (!gameSeed.ok) return { error: `Game ${formatCiv7StudioSeedError(gameSeed).toLowerCase()}` };
  const { canonicalConfig } = args;
  if (!canonicalConfig) return { error: "Run in Game failed: config is invalid for this recipe." };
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
    return { snapshot };
  } catch {
    return { error: "Run in Game could not prepare the current settings." };
  }
}

function useDraftRelation(current: string | undefined, attempt?: RunAttempt) {
  const submitted = useMemo(() => {
    if (!attempt) return undefined;
    const { origin, requestId, ...inputs } = attempt;
    return canonicalSortedJson(inputs);
  }, [attempt]);
  if (current === undefined || submitted === undefined) return "invalid" as const;
  return current === submitted ? ("matches" as const) : ("different" as const);
}

type Submission = {
  attempt: RunAttempt;
  submitted?: RunInGameClientSnapshot;
  receipt?: RunInGameOperationStatus;
  checkedBy?: StudioDaemonIdentity | null;
  missingAt?: StudioDaemonIdentity | null;
  error?: string;
};

function matchesReceipt(entry: Submission, receipt: RunInGameOperationStatus) {
  return (
    receipt?.requestId === entry.attempt.requestId &&
    !!receipt.diagnosticsId &&
    (!entry.receipt || entry.receipt.diagnosticsId === receipt.diagnosticsId) &&
    ["running", "uncertain", "failed", "cancelled", "acknowledged"].includes(receipt.status) &&
    Array.isArray(receipt.recoveryActions) &&
    (receipt.status !== "acknowledged" ||
      (receipt.phase === "acknowledged" &&
        receipt.host === "returned-true" &&
        receipt.recoveryActions.length === 0))
  );
}

type LocalRun = {
  latest?: Submission;
  previous?: Submission;
  pending?: string;
  unavailable?: boolean;
};

function restore(): LocalRun {
  const stored = readRunSession();
  if (!stored) return {};
  if (stored === "unavailable") return { unavailable: true };
  return "previous" in stored
    ? { previous: { attempt: stored.previous }, latest: { attempt: stored.latest } }
    : { latest: { attempt: stored } };
}

function session({ latest, previous }: LocalRun): RunSession {
  if (!latest) return null;
  return previous ? { previous: previous.attempt, latest: latest.attempt } : latest.attempt;
}

function settled(submission?: Submission) {
  const receipt = submission?.receipt;
  return !submission || (receipt && receipt.status !== "running" && receipt.settled === true);
}

const unavailable = "Run in Game could not verify this tab’s saved request.";
const unknownStatus =
  "Run in Game status unknown. Check this attempt before starting another game.";

/** Studio mounts only the observer. None of these commands run on mount or Current. */
export function useRunInGameLaunch(args: RunLaunchArgs) {
  const { origin, setLocalError, toast } = args;
  const [local, setLocal] = useState<LocalRun>(restore);
  // Only a direct reply binds the frozen draft to a server-issued diagnostics ID.
  // Keep its settlement when shared activity moves on. A lost reply still needs Check.
  const shared = args.runInGameOperation;
  const entry = local.latest;
  if (
    !local.pending &&
    !local.unavailable &&
    entry?.receipt?.status === "running" &&
    sameStudioDaemonIdentity(entry.checkedBy, origin) &&
    shared &&
    shared.status !== "running" &&
    shared.settled === true &&
    matchesReceipt(entry, shared)
  ) {
    setLocal({ ...local, latest: { ...entry, receipt: shared } });
  }

  const { seed, gameSeed, worldSettings, setupConfig, authoringRevision } = args;
  const canonicalConfig = useMemo(
    () => admitCanonicalConfig(args.canonicalConfig),
    [args.canonicalConfig]
  );
  const draft = useMemo(
    () =>
      prepareDraft({
        seed,
        gameSeed,
        worldSettings,
        canonicalConfig,
        setupConfig,
        authoringRevision,
      }),
    [seed, gameSeed, worldSettings, canonicalConfig, setupConfig, authoringRevision]
  );
  const hasAttempt = Boolean(local.latest);
  const currentInputs = useMemo(
    () =>
      hasAttempt && draft.snapshot ? canonicalSortedJson(draft.snapshot.launchEnvelope) : undefined,
    [draft, hasAttempt]
  );
  const latestRelation = useDraftRelation(currentInputs, local.latest?.attempt);
  const previousRelation = useDraftRelation(currentInputs, local.previous?.attempt);
  const latest = useLatestRef({ args, local });
  const startProblem = draft.snapshot ? draftProblem(args) : draft.error;
  const outstanding = [local.latest, local.previous].find((entry) => !settled(entry));
  const canStart = Boolean(
    draft.snapshot &&
      !startProblem &&
      args.studioStart &&
      origin &&
      !local.unavailable &&
      !outstanding &&
      !args.runInGameRunning &&
      !args.saveDeployRunning
  );
  const canCancel = Boolean(
    origin &&
      !local.unavailable &&
      !local.pending &&
      local.latest?.checkedBy === origin &&
      local.latest.receipt?.status === "running" &&
      local.latest.receipt.canCancel === true
  );
  const canWithdraw = Boolean(
    origin &&
      !local.unavailable &&
      !local.pending &&
      local.latest?.missingAt === origin &&
      sameStudioDaemonIdentity(local.latest.attempt.origin, origin)
  );
  // A response can settle before React commits the next render. Consume each command once.
  const command = useRef<LocalRun | "busy" | null>(null);
  // Only rechecking a settled receipt can overlap a deliberate new submission.
  // The new submission carries the settled receipt forward and supersedes that read.
  const generation = useRef(0);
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

  function blockStorage() {
    setLocal({ ...local, unavailable: true });
    fail(unavailable);
  }

  async function request(
    action: "start" | "status" | "cancel" | "withdraw",
    state: LocalRun,
    slot: "previous" | "latest"
  ) {
    const entry = state[slot];
    if (!entry) return;
    const { attempt, submitted } = entry;
    const expected = session(state);
    const ticket = ++generation.current;
    if (action !== "status" || !settled(entry)) command.current = "busy";
    setLocalError(null);
    setLocal({ ...state, pending: attempt.requestId });
    function checkFailed(message: string, missingAt?: StudioDaemonIdentity | null) {
      setLocal({
        ...state,
        [slot]: { attempt, submitted, missingAt, error: message },
      });
      fail(message);
    }
    try {
      const result =
        action === "start"
          ? await safe(orpcClient.runInGame.start(attempt))
          : action === "withdraw"
            ? await safe(
                orpcClient.runInGame.cancel({ ...attempt, condition: "only-if-unadmitted" })
              )
            : await safe(orpcClient.runInGame[action](attempt));
      if (!mounted.current || ticket !== generation.current) return;
      if (!matchesRunSession(expected)) {
        setLocal({ ...state, unavailable: true });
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
          // A refusal describes one HTTP delivery. An identical copy may still arrive.
          if (error.code === "CONFLICT")
            return checkFailed(
              "Another operation or request conflicted. Check this attempt again."
            );
          if (error.code === "SERVICE_UNAVAILABLE")
            return checkFailed("Game controls were unavailable. Check this attempt again.");
          // Only deterministic validation of the frozen inputs applies to every copy.
          if (error.data.safeFailureCategory !== "request-validation")
            return checkFailed(unknownStatus);
          if (!replaceRunSession(expected, session(local))) return blockStorage();
          setLocal({ ...local, pending: undefined });
          return fail("Run in Game failed. Check the map and game settings.");
        }
        if (error?.code === "GONE")
          return checkFailed("The original Run in Game receipt has expired.");
        if (error?.code === "NOT_FOUND") {
          const replacement =
            action === "status" && origin && !sameStudioDaemonIdentity(attempt.origin, origin);
          return checkFailed(
            replacement
              ? "No matching Run in Game receipt was found. Only the original Studio session can withdraw a missing request. Without a saved result, checking again cannot resolve it."
              : "No matching Run in Game receipt was found.",
            action === "status" ? origin : null
          );
        }
        return checkFailed(unknownStatus);
      }
      const receipt = result.data;
      if (!matchesReceipt(entry, receipt)) return checkFailed(unknownStatus);
      // A racing admission can return a live receipt. Never turn withdrawal into
      // a live Cancel button under the same click. Refresh eligibility by status.
      const checkedBy = action === "withdraw" ? null : origin;
      setLocal({ ...state, [slot]: { attempt, submitted, receipt, checkedBy } });
      if (slot === "previous") return;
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
      if (ticket === generation.current) command.current = local;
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
    if (!origin || !args.studioStart) return fail("Game controls are unavailable.");
    if (local.unavailable) return fail(unavailable);
    if (!draft.snapshot) return fail(draft.error);
    if (startProblem) return fail(startProblem);
    if (!canStart) return fail(unknownStatus);
    let attempt: RunAttempt;
    let submitted: RunInGameClientSnapshot;
    try {
      const snapshot = draft.snapshot;
      attempt = createRunAttempt(snapshot.launchEnvelope, origin);
      submitted = Object.freeze({ ...snapshot, requestId: attempt.requestId });
    } catch {
      return fail("Run in Game could not prepare the current settings.");
    }
    const next: LocalRun = { latest: { attempt, submitted }, previous: local.latest };
    if (
      attempt.requestId === local.latest?.attempt.requestId ||
      attempt.requestId === local.previous?.attempt.requestId
    )
      return fail(unavailable);
    if (!replaceRunSession(session(local), session(next))) {
      ++generation.current;
      return blockStorage();
    }
    await request("start", next, "latest");
  }

  async function lookup(action: "status" | "cancel" | "withdraw", slot: "previous" | "latest") {
    if (
      !isCurrent() ||
      !origin ||
      command.current === "busy" ||
      local.pending ||
      local.unavailable ||
      !local[slot]
    )
      return;
    if (action === "cancel" && !canCancel) return;
    if (action === "withdraw" && !canWithdraw) return;
    if (!matchesRunSession(session(local))) return blockStorage();
    await request(action, { ...local, pending: undefined }, slot);
  }

  return {
    handleRunInGame,
    draftInvalid: !draft.snapshot,
    startProblem,
    latestRelation,
    previousRelation,
    checkRunInGame: () => lookup("status", "latest"),
    checkPreviousRun: () => lookup("status", "previous"),
    cancelRunInGame: () => lookup("cancel", "latest"),
    withdrawRunInGame: () => lookup("withdraw", "latest"),
    runAttempt: local.unavailable ? ("unavailable" as const) : (local.latest?.attempt ?? null),
    runReceipt: local.latest?.receipt,
    local,
    outstanding,
    canStart,
    canCancel,
    canWithdraw,
  };
}
