import {
  type HostReceipt,
  SetupEvidence,
  type SetupReceipt,
  type StudioSetup,
  setupStep,
} from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { mapEligibility } from "./map-selection.js";
import { moduleStatus } from "./module-status.js";

type Current = () => Document | undefined;
type Change = { requestId: string; setup: StudioSetup; expected: SetupEvidence };
const modules = ["swooper-maps", "civ7-controller", "mod-swooper-studio-run"];

function ordered(ids: unknown, expected: readonly number[]) {
  return (
    Array.isArray(ids) && ids.length === expected.length && expected.every((id, i) => ids[i] === id)
  );
}

function sample(document: Document, current: Current, setup: StudioSetup) {
  const bindings = document.start?.();
  if (!bindings) return;
  const { Configuration, GameSetup, Database, SlotStatus, Network, ServerType } = bindings;
  const revision = GameSetup?.currentRevision;
  const server = ServerType?.SERVER_TYPE_NONE;
  if (
    !Configuration ||
    !GameSetup ||
    !Database ||
    !SlotStatus ||
    typeof Network?.hostGame !== "function" ||
    typeof server !== "number" ||
    !Number.isSafeInteger(server) ||
    typeof revision !== "number"
  )
    return;

  const rows = moduleStatus(document, current, modules);
  if (
    !rows?.every(
      (row) => row.configuredCount === 1 && row.installedCount === 1 && row.enabledCount === 1
    )
  )
    return;
  const map = mapEligibility(document, current, setup.mapScript);
  if (
    map?.matchingRowCount !== 1 ||
    map.standardRowCount !== 1 ||
    map.matchingChoiceCount !== 1 ||
    map.eligibleChoiceCount !== 1
  )
    return;

  function parameter(key: string, wanted: string | number) {
    const p = GameSetup?.findGameParameter(key);
    if (p?.invalidReason !== 0 || p.value.invalidReason !== 0) return;
    if (p.value.value !== wanted && p.readOnly !== false) return;
    if (key === "MapSize") {
      const choices = p.domain?.possibleValues;
      const valid = document.selection?.()?.GameSetupDomainValueInvalidReason?.Valid;
      if (!choices || valid !== p.value.invalidReason) return;
      let matches = 0;
      for (const choice of choices) {
        if (typeof choice.value !== "string" || !choice.value.trim()) return;
        if (choice.value !== wanted) continue;
        if (choice.invalidReason !== valid) return;
        matches++;
      }
      if (matches !== 1) return;
    }
    return p.value.value;
  }
  const mapScript = parameter("Map", setup.mapScript);
  const mapSize = parameter("MapSize", setup.mapSize);
  const mapSeed = parameter("MapRandomSeed", setup.mapSeed);
  const gameSeed = parameter("GameRandomSeed", setup.gameSeed);
  if (
    mapScript !== map.selectedScript ||
    typeof mapSize !== "string" ||
    typeof mapSeed !== "number" ||
    typeof gameSeed !== "number"
  )
    return;
  const size = Database.makeHash(mapSize);
  const m = Configuration.getMap();
  const g = Configuration.getGame();
  const ids = setup.playerIds;
  if (
    typeof size !== "number" ||
    !Number.isSafeInteger(size) ||
    m.mapSize !== size ||
    m.script !== mapScript ||
    m.mapSeed !== mapSeed ||
    g.gameSeed !== gameSeed ||
    m.maxMajorPlayers !== ids.length ||
    g.hiddenPlayerCount !== 0 ||
    !ordered(g.participatingPlayerIDs, ids)
  )
    return;

  const { SS_TAKEN: taken, SS_COMPUTER: computer } = SlotStatus;
  if (
    typeof taken !== "number" ||
    typeof computer !== "number" ||
    !Number.isSafeInteger(taken) ||
    !Number.isSafeInteger(computer) ||
    taken === computer
  )
    return;
  const slot = Configuration.getPlayer(0).slotStatus;
  const human = slot === taken;
  if (
    (!human && slot !== computer) ||
    !ordered(g.humanPlayerIDs, human ? [0] : []) ||
    !ordered(g.aiPlayerIDs, human ? ids.slice(1) : ids)
  )
    return;
  const values = { revision, mapScript, mapSize, mapSeed, gameSeed, human };
  const step = setupStep(setup, values);
  const evidence = { ...values, step };
  if (!Check(SetupEvidence, evidence)) return;
  if (!human && typeof Configuration.editPlayer !== "function") return;
  if (
    step === "settings" &&
    (typeof GameSetup.setGameParameterValue !== "function" ||
      typeof Configuration.editMap !== "function" ||
      typeof Configuration.editGame !== "function")
  )
    return;
  const after = document.start?.();
  const latest = current();
  if (
    !after ||
    after.Configuration !== Configuration ||
    after.GameSetup !== GameSetup ||
    after.Database !== Database ||
    after.Network !== Network ||
    after.SlotStatus !== SlotStatus ||
    after.ServerType !== ServerType ||
    GameSetup.currentRevision !== revision ||
    latest?.realm !== "shell" ||
    latest.boot !== document.boot
  )
    return;
  return { bindings, evidence, server, taken, Network, Configuration, GameSetup };
}

export function inspect(document: Document, current: Current, setup: StudioSetup) {
  try {
    return sample(document, current, setup)?.evidence;
  } catch {
    return;
  }
}

function guard(document: Document, current: Current, { setup, expected, requestId }: Change) {
  const read = sample(document, current, setup);
  if (!read) return;
  const {
    evidence,
    bindings: { attempts, pending },
  } = read;
  if (
    evidence.revision === pending.revision ||
    evidence.revision !== expected.revision ||
    evidence.step !== expected.step ||
    evidence.mapScript !== expected.mapScript ||
    evidence.mapSize !== expected.mapSize ||
    evidence.mapSeed !== expected.mapSeed ||
    evidence.gameSeed !== expected.gameSeed ||
    evidence.human !== expected.human
  )
    return;
  const previous = attempts.get(requestId);
  if (
    previous === "closed" ||
    (previous && evidence.step === "settings") ||
    (previous === "human" && evidence.step === "human")
  )
    return;
  return read;
}

export function applySetup(
  document: Document,
  current: Current,
  input: Change
): SetupReceipt | undefined {
  let writes: "possible" | "observed" | undefined;
  function write(call: () => void) {
    if (!writes) writes = "possible";
    call();
    writes = "observed";
  }
  try {
    const read = guard(document, current, input);
    if (!read) return;
    const { Configuration, GameSetup, evidence, taken, bindings } = read;
    if (evidence.step === "ready") return;
    const { setup } = input;
    // A partial attempt stays closed even if a native setter changed state before throwing.
    bindings.attempts.set(input.requestId, "closed");
    if (evidence.step === "human") {
      const player = Configuration.editPlayer(0);
      if (typeof player.setSlotStatus !== "function") return;
      write(() => player.setSlotStatus(taken));
    } else {
      const pair = (key: string, value: string | number, set: () => void) => {
        write(set);
        GameSetup.setGameParameterValue(key, value);
      };
      if (setup.mapScript !== evidence.mapScript)
        pair("Map", setup.mapScript, () => Configuration.editMap().setScript(setup.mapScript));
      if (setup.mapSize !== evidence.mapSize)
        pair("MapSize", setup.mapSize, () => Configuration.editMap().setMapSize(setup.mapSize));
      if (setup.mapSeed !== evidence.mapSeed)
        pair("MapRandomSeed", setup.mapSeed, () =>
          Configuration.editMap().setMapSeed(setup.mapSeed)
        );
      if (setup.gameSeed !== evidence.gameSeed)
        pair("GameRandomSeed", setup.gameSeed, () =>
          Configuration.editGame().setGameSeed(setup.gameSeed)
        );
      // A size change can restore Standard's default count. Never repair a different order.
      const count = setup.playerIds.length;
      const maximum = Configuration.getMap().maxMajorPlayers;
      const changedSize = setup.mapSize !== evidence.mapSize;
      const expanded = [...setup.playerIds, 6, 7];
      const expectedOrder = () => {
        const game = Configuration.getGame();
        const ids = game.participatingPlayerIDs;
        return (
          game.hiddenPlayerCount === 0 &&
          ordered(game.humanPlayerIDs, evidence.human ? [0] : []) &&
          (ordered(ids, setup.playerIds) ||
            (changedSize &&
              ordered(ids, expanded) &&
              ordered(game.aiPlayerIDs, evidence.human ? expanded.slice(1) : expanded)))
        );
      };
      if (!expectedOrder() || (maximum !== count && !(changedSize && maximum === expanded.length)))
        return { kind: "partial", setupWrites: "observed" };
      if (maximum !== count) Configuration.editMap().setMaxMajorPlayers(count);
      if (!expectedOrder()) return { kind: "partial", setupWrites: "observed" };
      if (ordered(Configuration.getGame().participatingPlayerIDs, expanded))
        Configuration.editGame().setParticipatingPlayerCount(count);
    }
    const revision = GameSetup.currentRevision;
    if (
      typeof revision !== "number" ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      current()?.boot !== document.boot
    )
      return { kind: "partial", setupWrites: "observed" };
    // A later revision allows a fresh sample. Nothing here schedules a continuation.
    if (evidence.step === "settings") bindings.pending.revision = revision;
    bindings.attempts.set(input.requestId, evidence.step);
    return { kind: "applied", revision };
  } catch {
    if (writes) return { kind: "partial", setupWrites: writes };
    return;
  }
}

export function hostGame(
  document: Document,
  current: Current,
  input: Change
): HostReceipt | undefined {
  let attempted = false;
  try {
    const read = guard(document, current, input);
    if (!read || read.evidence.step !== "ready") return;
    read.bindings.attempts.set(input.requestId, "closed");
    attempted = true;
    const accepted = read.Network.hostGame(read.server);
    if (typeof accepted === "boolean") return { kind: "returned", accepted };
  } catch {
    if (!attempted) return;
  }
  return { kind: "unknown" };
}
