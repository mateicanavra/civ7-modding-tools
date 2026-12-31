import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createContext, SourceTextModule } from "node:vm";
import { createSharedController } from "@civ7/controller-link";
import { Effect } from "effect";

type Shell = ReturnType<typeof createSharedController>["shell"];
type Inspect = Parameters<Shell["setupInspect"]>[0];
type Counts = { setupCalls: number; hostCalls: number; hosted?: unknown };

/** Exercise the emitted shell with the Studio map already registered, without a game process. */
export async function shellPeer() {
  const code = await readFile(
    new URL("../../../civ7-controller-mod/dist/mod/ui/shell.js", import.meta.url),
    "utf8"
  );
  const modules = ["swooper-maps", "civ7-controller", "mod-swooper-studio-run"];
  const script = "{mod-swooper-studio-run}/maps/studio-run.js";
  const river = "{swooper-maps}/maps/river-trial.js";
  const hash = (size: string) => (size === "MAPSIZE_STANDARD" ? 10 : -54);
  const choices: Record<string, string[]> = {
    Map: [river, script],
    MapSize: ["MAPSIZE_SMALL", "MAPSIZE_STANDARD"],
  };
  const ids = [0, 1, 2, 3, 4, 5];
  const game = {
    gameMode: 5,
    isAnyMultiplayer: false,
    isSavedGame: false,
    enabledModCount: modules.length,
    getEnabledModId: (i: number) => modules[i],
    participatingPlayerIDs: [...ids],
    hiddenPlayerCount: 0,
    aiPlayerIDs: [...ids],
    humanPlayerIDs: [] as number[],
    gameSeed: 2,
  };
  const map = { script, mapSize: 10, maxMajorPlayers: 6, mapSeed: -1 };
  const player = { slotStatus: 1 };
  const values: Record<string, string | number> = {
    Map: script,
    MapSize: "MAPSIZE_STANDARD",
    MapRandomSeed: -1,
    GameRandomSeed: 2,
  };
  const counts = new Map<string, Counts>();
  let active: Counts | undefined;
  let registered = true,
    drift = false,
    loseHost = false,
    loseSetup = false;
  function countSetter() {
    assert.ok(active);
    active.setupCalls++;
  }
  const setup = {
    currentRevision: 6,
    findGameParameter: (key: string) => ({
      readOnly: false,
      invalidReason: 0,
      value: { invalidReason: 0, value: values[key] },
      domain: {
        possibleValues: (choices[key] ?? [values[key]]).map((value) => ({
          value,
          invalidReason: 0,
        })),
      },
    }),
    setGameParameterValue(key: string, value: string | number) {
      countSetter();
      values[key] = value;
    },
  };
  async function boot() {
    const context = createContext({
      document: {},
      UI: { isInShell: () => true, isInGame: () => false, isInLoading: () => false },
      GameModeTypes: { SINGLEPLAYER: 5 },
      GameSetup: setup,
      GameSetupDomainValueInvalidReason: { Valid: 0 },
      Modding: {
        getInstalledMods: () =>
          (registered ? modules : modules.slice(0, -1)).map((id) => ({ id, enabled: true })),
        getActiveMods: () => [],
        getModInfo: () => assert.fail(),
      },
      Database: {
        makeHash: hash,
        changes: () => 1,
        query: () =>
          [river, script].map((File) => ({
            File,
            Domain: "StandardMaps",
            WorldBuilderOnly: false,
          })),
      },
      SlotStatus: { SS_TAKEN: 3, SS_COMPUTER: 1 },
      ServerType: { SERVER_TYPE_NONE: 7 },
      Network: {
        hostGame(server: number) {
          assert.ok(active);
          active.hostCalls++;
          // The Controller can turn a thrown native assertion into an unknown outcome.
          // Capture by value before a later shell changes the bindings.
          active.hosted = {
            server,
            map: { ...map },
            parameters: { ...values },
            gameSeed: game.gameSeed,
            players: [...game.participatingPlayerIDs],
            human: [...game.humanPlayerIDs],
            ai: [...game.aiPlayerIDs],
            hidden: game.hiddenPlayerCount,
            slot: player.slotStatus,
          };
          return true;
        },
      },
      Configuration: {
        getGame: () => game,
        getMap: () => map,
        getPlayer: () => player,
        editMap: () => ({
          setScript(value: string) {
            countSetter();
            map.script = value;
          },
          setMapSize(value: string) {
            countSetter();
            map.mapSize = hash(value);
            // Standard expands the roster. Only explicit subsequent setters can shrink it.
            map.maxMajorPlayers = 8;
            game.participatingPlayerIDs.push(6, 7);
            game.aiPlayerIDs.push(6, 7);
          },
          setMaxMajorPlayers(value: number) {
            countSetter();
            map.maxMajorPlayers = value;
          },
          setMapSeed(seed: number) {
            countSetter();
            map.mapSeed = seed;
          },
        }),
        editGame: () => ({
          setParticipatingPlayerCount(value: number) {
            countSetter();
            game.participatingPlayerIDs.length = value;
            game.aiPlayerIDs.length = value - game.humanPlayerIDs.length;
          },
          setGameSeed(seed: number) {
            countSetter();
            game.gameSeed = seed;
          },
        }),
        editPlayer: (id: number) => ({
          setSlotStatus(status: number) {
            countSetter();
            assert.equal(id, 0);
            assert.equal(status, 3);
            player.slotStatus = status;
            game.aiPlayerIDs = game.participatingPlayerIDs.slice(1);
            game.humanPlayerIDs = [id];
          },
        }),
      },
    });
    const module = new SourceTextModule(code, { context });
    await module.link(() => assert.fail("Unexpected shell import"));
    await module.evaluate();
    return context.Civ7ControllerV1 as { begin(raw: unknown): string; take(raw: unknown): string };
  }
  let entry = await boot();
  const controller = createSharedController({
    execute({ command, expectedConnectionEpoch }) {
      if (expectedConnectionEpoch !== undefined && expectedConnectionEpoch !== 1)
        return Effect.fail({ dispatchStatus: "not-dispatched" });
      return Effect.promise(async () => {
        const match = /^globalThis\.Civ7ControllerV1\.(begin|take)\((.*)\)$/.exec(command);
        assert.ok(match);
        const raw = JSON.parse(match[2]);
        const frame = { connectionEpoch: 1, state: { name: "App UI", id: "shell" } };
        if (match[1] === "begin") {
          const { operation, requestId } = raw.request;
          const swap = drift && operation === "shell.hostStart";
          if (swap) {
            drift = false;
            game.participatingPlayerIDs = [0, 2, 1, 3, 4, 5];
          }
          assert.equal(active, undefined);
          active = counts.get(requestId) ?? { setupCalls: 0, hostCalls: 0 };
          counts.set(requestId, active);
          const before = active.setupCalls;
          try {
            const ticket = entry.begin(raw);
            await new Promise<void>((resolve) => setImmediate(resolve));
            // The synthetic frame happens independently of collecting the reply.
            if (
              operation === "shell.setupApply" &&
              raw.request.input.expected.step === "settings" &&
              active.setupCalls > before
            )
              setup.currentRevision++;
            return { ...frame, output: [ticket] };
          } finally {
            if (swap) game.participatingPlayerIDs = [...ids];
            active = undefined;
          }
        }
        const output = entry.take(raw);
        if (raw.operation === "shell.hostStart" && loseHost) {
          loseHost = false;
          return { ...frame, output: [] };
        }
        if (raw.operation === "shell.setupApply" && loseSetup) {
          loseSetup = false;
          return { ...frame, output: [] };
        }
        return { ...frame, output: [output] };
      });
    },
  });
  const inspect = async (call: Inspect) => {
    const receipt = await Effect.runPromise(controller.shell.setupInspect(call));
    return receipt.status === "matched" && receipt.value.kind === "observed"
      ? receipt.value.evidence
      : undefined;
  };
  return {
    controller,
    inspect,
    setRegistered(value: boolean) {
      registered = value;
    },
    async replaceDocument(initial: "small" | "spare-capacity" | "retained" = "retained") {
      if (initial === "small") {
        setup.currentRevision = 6;
        Object.assign(values, {
          Map: river,
          MapSize: "MAPSIZE_SMALL",
          MapRandomSeed: -1,
          GameRandomSeed: 2,
        });
        Object.assign(map, {
          script: river,
          mapSize: hash("MAPSIZE_SMALL"),
          maxMajorPlayers: 6,
          mapSeed: -1,
        });
        game.gameSeed = 2;
        game.participatingPlayerIDs = [...ids];
        game.aiPlayerIDs = [...ids];
        game.humanPlayerIDs = [];
        player.slotStatus = 1;
      } else if (initial === "spare-capacity") {
        assert.deepEqual(game.participatingPlayerIDs, ids);
        assert.equal(map.maxMajorPlayers, 6);
        map.maxMajorPlayers = 8;
      }
      entry = await boot();
    },
    hosted(requestId: string) {
      return counts.get(requestId)?.hosted;
    },
    loseNextHostReply() {
      loseHost = true;
    },
    loseNextSetupReply() {
      loseSetup = true;
    },
    driftBeforeNextHost() {
      drift = true;
    },
    counts(requestId?: string) {
      const result = { setupCalls: 0, hostCalls: 0 };
      for (const [id, n] of counts)
        if (requestId === undefined || requestId === id) {
          result.setupCalls += n.setupCalls;
          result.hostCalls += n.hostCalls;
        }
      return result;
    },
  };
}
