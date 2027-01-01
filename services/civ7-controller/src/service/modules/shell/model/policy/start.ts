import {
  type HostReceipt,
  isNamedMap,
  type NamedSetup,
  type NamedSetupCheck,
  NamedSetupEvidence,
  PlayerCount,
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
type Setup = StudioSetup | NamedSetup;
type Change = { requestId: string; setup: Setup; expected: SetupEvidence | NamedSetupEvidence };
const modules = ["swooper-maps", "civ7-controller", "mod-swooper-studio-run"];

function ordered(ids: unknown, expected: readonly number[]) {
  return (
    Array.isArray(ids) && ids.length === expected.length && expected.every((id, i) => ids[i] === id)
  );
}

function slots(length: number) {
  return Array.from({ length }, (_, i) => i);
}
function unavailable(check: NamedSetupCheck) {
  return check;
}

function sample(document: Document, current: Current, setup: Setup) {
  const named = "modId" in setup;
  if (named && !isNamedMap(setup)) return unavailable("map-eligibility");
  const bindings = document.start?.();
  if (!bindings) return unavailable("bindings");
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
    return unavailable("bindings");

  const rows = moduleStatus(document, current, named ? ["civ7-controller", setup.modId] : modules);
  if (
    !rows?.every(
      (row) => row.configuredCount === 1 && row.installedCount === 1 && row.enabledCount === 1
    )
  )
    return unavailable("modules");
  const map = mapEligibility(document, current, setup.mapScript);
  if (
    map?.matchingRowCount !== 1 ||
    map.standardRowCount !== 1 ||
    map.matchingChoiceCount !== 1 ||
    map.eligibleChoiceCount !== 1
  )
    return unavailable("map-eligibility");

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
  if (mapScript !== map.selectedScript) return unavailable("map-parameter");
  if (typeof mapSize !== "string") return unavailable("map-size-choice");
  if (typeof mapSeed !== "number") return unavailable("map-seed-parameter");
  if (typeof gameSeed !== "number") return unavailable("game-seed-parameter");
  const size = Database.makeHash(mapSize);
  const m = Configuration.getMap();
  const g = Configuration.getGame();
  const playerCount = m.maxMajorPlayers;
  if (!Check(PlayerCount, playerCount)) return unavailable("participating-slots");
  const ids = named ? slots(playerCount) : setup.playerIds;
  if (
    typeof size !== "number" ||
    !Number.isSafeInteger(size) ||
    m.mapSize !== size ||
    m.script !== mapScript ||
    m.mapSeed !== mapSeed ||
    g.gameSeed !== gameSeed
  )
    return unavailable("configuration");
  if (
    m.maxMajorPlayers !== ids.length ||
    g.hiddenPlayerCount !== 0 ||
    !ordered(g.participatingPlayerIDs, ids)
  )
    return unavailable("participating-slots");

  const { SS_TAKEN: taken, SS_COMPUTER: computer } = SlotStatus;
  if (
    typeof taken !== "number" ||
    typeof computer !== "number" ||
    !Number.isSafeInteger(taken) ||
    !Number.isSafeInteger(computer) ||
    taken === computer
  )
    return unavailable("bindings");
  const slot = Configuration.getPlayer(0).slotStatus;
  const human = slot === taken;
  if (
    (!human && slot !== computer) ||
    !ordered(g.humanPlayerIDs, human ? [0] : []) ||
    !ordered(g.aiPlayerIDs, human ? ids.slice(1) : ids)
  )
    return unavailable("player-slots");
  const settings = { revision, mapScript, mapSize, mapSeed, gameSeed, human };
  let counts: { playerCount: number; defaultPlayers: number } | undefined;
  if (named) {
    for (const id of ids.slice(1)) {
      if (Configuration.getPlayer(id).slotStatus !== computer) return unavailable("player-slots");
    }
    const sizes = Database.query(
      "config",
      "SELECT DefaultPlayers from MapSizes where MapSizeType=?",
      setup.mapSize
    );
    // StartAge scopes the eligible choice. The same size can occur in multiple
    // domains, so only use a default that is independent of the domain.
    if (!Array.isArray(sizes) || !sizes.length) return unavailable("size-defaults");
    const defaultPlayers: unknown = sizes[0]?.DefaultPlayers;
    if (
      !Check(PlayerCount, defaultPlayers) ||
      !sizes.every((row) => row?.DefaultPlayers === defaultPlayers)
    )
      return unavailable("size-defaults");
    counts = { playerCount, defaultPlayers };
  }
  const values = { ...settings, ...counts };
  const step = setupStep(setup, values);
  const evidence = { ...values, step };
  if (!Check(named ? NamedSetupEvidence : SetupEvidence, evidence))
    return unavailable("setup-evidence");
  if (!human && typeof Configuration.editPlayer !== "function") return unavailable("bindings");
  if (
    step === "settings" &&
    (typeof GameSetup.setGameParameterValue !== "function" ||
      typeof Configuration.editMap !== "function" ||
      typeof Configuration.editGame !== "function")
  )
    return unavailable("bindings");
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
    return unavailable("setup-changed");
  return {
    count: counts?.defaultPlayers ?? ids.length,
    bindings,
    evidence,
    server,
    taken,
    Network,
    Configuration,
    GameSetup,
  };
}

export function inspect(
  document: Document,
  current: Current,
  setup: NamedSetup
): NamedSetupEvidence | NamedSetupCheck;
export function inspect(
  document: Document,
  current: Current,
  setup: StudioSetup
): SetupEvidence | undefined;
export function inspect(document: Document, current: Current, setup: Setup) {
  try {
    const read = sample(document, current, setup);
    if (typeof read !== "string") return read.evidence;
    return "modId" in setup ? read : undefined;
  } catch {
    return "modId" in setup ? unavailable("native-read") : undefined;
  }
}

function guard(document: Document, current: Current, { setup, expected, requestId }: Change) {
  const read = sample(document, current, setup);
  if (typeof read === "string") return;
  const {
    evidence,
    bindings: { attempts, pending },
  } = read;
  // The native setters can finish synchronously. A fresh named sample already
  // proves the requested settings and default roster at the human/ready steps.
  const verifiedNamedSettings = "playerCount" in evidence && evidence.step !== "settings";
  if (
    ("playerCount" in evidence &&
      (!("playerCount" in expected) ||
        evidence.playerCount !== expected.playerCount ||
        evidence.defaultPlayers !== expected.defaultPlayers)) ||
    (evidence.revision === pending.revision && !verifiedNamedSettings) ||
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
    const { count, Configuration, GameSetup, evidence, taken, bindings } = read;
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
      // Native size changes may resize the roster immediately or leave the prior count.
      // Only accept these two ordered rosters, with the same human. Studio keeps its fixed six.
      const named = "playerCount" in evidence;
      const other = named ? evidence.playerCount : setup.mapSize !== evidence.mapSize ? 8 : count;
      const allowed = (n: unknown) => n === count || n === other;
      const roster = () => {
        const game = Configuration.getGame();
        const ids = game.participatingPlayerIDs;
        if (
          !Array.isArray(ids) ||
          !allowed(ids.length) ||
          !ordered(ids, slots(ids.length)) ||
          game.hiddenPlayerCount !== 0 ||
          !ordered(game.humanPlayerIDs, evidence.human ? [0] : []) ||
          !ordered(game.aiPlayerIDs, evidence.human ? ids.slice(1) : ids)
        )
          throw new Error("Unexpected roster");
        return ids.length;
      };
      const maximum = Configuration.getMap().maxMajorPlayers;
      if (!allowed(maximum)) throw new Error("Unexpected player limit");
      roster();
      if (maximum !== count) write(() => Configuration.editMap().setMaxMajorPlayers(count));
      if (roster() !== count)
        write(() => Configuration.editGame().setParticipatingPlayerCount(count));
    }
    const revision = GameSetup.currentRevision;
    if (
      typeof revision !== "number" ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      current()?.boot !== document.boot
    )
      return { kind: "partial", setupWrites: "observed" };
    // Keep the barrier for Studio and further settings writes. Never schedule a continuation.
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
    const host = read.Network.hostGame;
    if (typeof host !== "function" || current()?.boot !== document.boot) return;
    attempted = true;
    const accepted = host.call(read.Network, read.server);
    if (typeof accepted === "boolean") return { kind: "returned", accepted };
  } catch {
    if (!attempted) return;
  }
  return { kind: "unknown" };
}
