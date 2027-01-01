import {
  controllerModId,
  equalChoice,
  type HostReceipt,
  isNamedMap,
  isRule,
  matchesChoices,
  type NamedSetup,
  type NamedSetupCheck,
  NamedSetupEvidence,
  PlayerCount,
  type SetupChoice,
  SetupEvidence,
  type SetupIssue,
  type SetupReceipt,
  type StudioSetup,
  setupChoices,
  setupStep,
} from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { mapEligibility } from "./map-selection.js";
import { moduleStatus } from "./module-status.js";
import { issue, readChoice, writeChoice } from "./options.js";
import { identity, loadSaved, lookup } from "./saved.js";

type Current = () => Document | undefined;
type Setup = StudioSetup | NamedSetup;
type Change = { requestId: string; setup: Setup; expected: SetupEvidence };

function ordered(ids: unknown, expected: readonly number[]) {
  return (
    Array.isArray(ids) && ids.length === expected.length && expected.every((id, i) => ids[i] === id)
  );
}

function slots(length: number) {
  return Array.from({ length }, (_, i) => i);
}
function unavailable(check: NamedSetupCheck) {
  return { check };
}

function sample(document: Document, current: Current, setup: Setup, requestId: string) {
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

  const required = named ? [controllerModId, setup.modId] : [controllerModId];
  const rows = moduleStatus(document, current, required);
  if (!rows) return unavailable("modules");
  for (const row of rows) {
    if (row.configuredCount !== 1 || row.installedCount !== 1 || row.enabledCount !== 1)
      return unavailable(named ? "modules" : "module-civ7-controller");
  }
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
    if (p?.invalidReason !== 0 || p.value?.invalidReason !== 0) return;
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
  const playerCount = Array.isArray(g.participatingPlayerIDs)
    ? g.participatingPlayerIDs.length
    : undefined;
  if (!Check(PlayerCount, playerCount)) return unavailable("participating-slots");
  const ids = slots(playerCount);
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
    !Check(PlayerCount, m.maxMajorPlayers) ||
    m.maxMajorPlayers < ids.length ||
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
  for (const id of ids.slice(1)) {
    if (Configuration.getPlayer(id).slotStatus !== computer) return unavailable("player-slots");
  }
  const sizes = Database.query(
    "config",
    named
      ? "SELECT DefaultPlayers from MapSizes where MapSizeType=?"
      : "SELECT MinPlayers, MaxPlayers, DefaultPlayers from MapSizes where MapSizeType=?",
    setup.mapSize
  );
  // A size can occur in several age domains. Never pick an arbitrary row.
  if (!Array.isArray(sizes) || !sizes.length) return unavailable("size-defaults");
  const defaultPlayers: unknown = sizes[0]?.DefaultPlayers;
  if (
    !Check(PlayerCount, defaultPlayers) ||
    !sizes.every((row) => row?.DefaultPlayers === defaultPlayers)
  )
    return unavailable("size-defaults");
  const count = named ? defaultPlayers : (setup.playerCount ?? defaultPlayers);
  const choices: SetupChoice[] = [];
  let saved: boolean | undefined;
  if (!named) {
    if (
      !sizes.every(
        (row) =>
          Check(PlayerCount, row.MinPlayers) &&
          Check(PlayerCount, row.MaxPlayers) &&
          row.MinPlayers <= count &&
          count <= row.MaxPlayers &&
          row.MinPlayers <= defaultPlayers &&
          defaultPlayers <= row.MaxPlayers
      )
    )
      return unavailable("size-range");
    for (const { playerId } of setup.playerOptions) {
      if (playerId >= count) return { ...unavailable("player-slot"), playerId };
    }
    if (setup.savedConfig) {
      const pending = bindings.pending.saved;
      if (
        !pending ||
        pending.requestId !== requestId ||
        pending.identity !== identity(setup.savedConfig)
      )
        return unavailable("saved-config");
      saved = pending.revision !== undefined;
      if (saved && pending.revision === revision) return unavailable("saved-unverified");
    }
    if (saved !== false) {
      const wanted = setupChoices(setup);
      const rules = wanted.filter(isRule);
      for (const option of rules) {
        const actual = readChoice(GameSetup, option);
        if ("check" in actual) return actual;
        choices.push(actual);
      }
      const effective =
        matchesChoices(rules, choices) &&
        mapScript === setup.mapScript &&
        mapSize === setup.mapSize &&
        mapSeed === setup.mapSeed &&
        gameSeed === setup.gameSeed &&
        playerCount === count;
      if (effective && human) {
        for (const option of wanted.filter((c) => !isRule(c))) {
          const actual = readChoice(GameSetup, option);
          if ("check" in actual) return actual;
          choices.push(actual);
        }
      }
    }
  }
  const values = {
    ...settings,
    playerCount,
    defaultPlayers,
    ...(saved === undefined ? {} : { saved }),
    ...(choices.length ? { choices } : {}),
  };
  const step = setupStep(setup, values);
  const evidence: SetupEvidence = { ...values, step };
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
    count,
    capacity: m.maxMajorPlayers,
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
): NamedSetupEvidence | NamedSetupCheck {
  try {
    const read = sample(document, current, setup, "");
    if ("check" in read) return read.check;
    if (Check(NamedSetupEvidence, read.evidence)) return read.evidence;
  } catch {
    return "native-read";
  }
  return "setup-evidence";
}

export async function inspectDraft(
  document: Document,
  current: Current,
  setup: StudioSetup,
  requestId: string
): Promise<SetupEvidence | SetupIssue> {
  try {
    const bindings = document.start?.();
    if (setup.savedConfig) {
      if (!bindings) return unavailable("bindings");
      const saved = bindings.pending.saved;
      if (saved?.requestId !== requestId) {
        if (bindings.attempts.has(requestId)) return unavailable("saved-unverified");
        const result = await lookup(bindings, setup.savedConfig);
        if (current()?.boot !== document.boot || bindings.attempts.has(requestId))
          return unavailable("setup-changed");
        if ("check" in result) return result;
        bindings.pending.saved = {
          requestId,
          identity: identity(setup.savedConfig),
          entry: result.entry,
        };
      }
    }
    const read = sample(document, current, setup, requestId);
    if ("check" in read) return read;
    return read.evidence;
  } catch {
    return unavailable("native-read");
  }
}

const stages = ["saved", "rules", "settings", "human", "options", "ready"];
function guard(document: Document, current: Current, { setup, expected, requestId }: Change) {
  const read = sample(document, current, setup, requestId);
  if ("check" in read) return;
  const {
    evidence,
    bindings: { attempts, pending },
  } = read;
  const previous = attempts.get(requestId);
  if (
    previous === "closed" ||
    (previous && stages.indexOf(previous) >= stages.indexOf(evidence.step))
  )
    return;
  if (
    evidence.playerCount !== expected.playerCount ||
    evidence.defaultPlayers !== expected.defaultPlayers ||
    evidence.saved !== expected.saved ||
    !matchesChoices(evidence.choices ?? [], expected.choices ?? []) ||
    ("modId" in setup && evidence.revision === pending.revision && evidence.step === "settings") ||
    evidence.revision !== expected.revision ||
    evidence.step !== expected.step ||
    evidence.mapScript !== expected.mapScript ||
    evidence.mapSize !== expected.mapSize ||
    evidence.mapSeed !== expected.mapSeed ||
    evidence.gameSeed !== expected.gameSeed ||
    evidence.human !== expected.human
  )
    return;
  return read;
}

export async function applySetup(
  document: Document,
  current: Current,
  input: Change
): Promise<SetupReceipt | undefined> {
  let problem: SetupIssue | undefined;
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
    if (evidence.step === "saved") {
      const pending = bindings.pending.saved;
      if (!pending || !read.Network.loadGame) return;
      problem = unavailable("saved-config");
      const completed = await loadSaved(bindings, () => {
        if (
          current()?.boot !== document.boot ||
          bindings.pending.saved !== pending ||
          GameSetup.currentRevision !== evidence.revision
        )
          return false;
        let accepted = false;
        write(() => {
          accepted = read.Network.loadGame?.(pending.entry, read.server) === true;
        });
        return accepted;
      });
      if (!writes) return;
      if (!completed || current()?.boot !== document.boot || bindings.pending.saved !== pending)
        return { kind: "partial", setupWrites: writes, check: "saved-unverified" };
      pending.revision = evidence.revision;
    } else if (evidence.step === "rules" || evidence.step === "options") {
      if ("modId" in setup) return;
      const wanted = setupChoices(setup);
      for (const choice of wanted) {
        if (isRule(choice) !== (evidence.step === "rules")) continue;
        problem = issue(choice, "option-unavailable");
        const actual = readChoice(GameSetup, choice);
        if ("check" in actual) {
          problem = actual;
          throw new Error("Unavailable choice");
        }
        if (equalChoice(actual.value, choice.value)) continue;
        if (current()?.boot !== document.boot) throw new Error("Changed document");
        write(() => writeChoice(GameSetup, choice));
      }
    } else if (evidence.step === "human") {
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
      // Native size changes may retain the old roster or synchronously select
      // the size default before an explicit override.
      const allowed = (n: unknown) =>
        n === count || n === evidence.playerCount || n === evidence.defaultPlayers;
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
      if (!allowed(maximum) && maximum !== read.capacity)
        throw new Error("Unexpected player limit");
      roster();
      if (
        maximum !== count &&
        (setup.mapSize !== evidence.mapSize || evidence.playerCount !== count)
      )
        write(() => Configuration.editMap().setMaxMajorPlayers(count));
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
    // A fresh matching sample can authorize a later step, never a settings replay.
    if ("modId" in setup && evidence.step === "settings") bindings.pending.revision = revision;
    bindings.attempts.set(input.requestId, evidence.step);
    return { kind: "applied", revision };
  } catch {
    if (writes) return { kind: "partial", setupWrites: writes, ...problem };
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
    if (accepted === undefined) return { kind: "unknown", returned: "void" };
  } catch {
    if (!attempted) return;
  }
  return { kind: "unknown" };
}
