import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";

type Counts = { setupCalls: number; hostCalls: number; hosted?: unknown };

/** Exercise the emitted shell with the Studio map already registered, without a game process. */
export async function shellPeer(installed?: { modId: string; scripts: string[] }) {
  const code = await readFile(
    new URL("../../../civ7-controller-mod/dist/mod/ui/shell.js", import.meta.url),
    "utf8"
  );
  const modules = installed ? [installed.modId, "civ7-controller"] : ["civ7-controller"];
  const script = "{civ7-controller}/maps/studio-run.js";
  const otherMaps = installed?.scripts ?? ["{base-standard}/maps/continents.js"];
  const [initialScript] = otherMaps;
  const hash = (size: string) =>
    size === "MAPSIZE_STANDARD" ? 10 : size === "MAPSIZE_LARGE" ? 20 : -54;
  const choices: Record<string, string[]> = {
    Map: [...otherMaps, script],
    MapSize: ["MAPSIZE_SMALL", "MAPSIZE_STANDARD", "MAPSIZE_LARGE"],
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
  function roster(count: number) {
    game.participatingPlayerIDs = Array.from({ length: count }, (_, i) => i);
    game.aiPlayerIDs = game.participatingPlayerIDs.filter(
      (id) => !game.humanPlayerIDs.includes(id)
    );
  }
  const map = { script, mapSize: 10, maxMajorPlayers: 6, mapSeed: -1 };
  const player = { slotStatus: 1 };
  const values: Record<string, string | number> = {
    Map: script,
    MapSize: "MAPSIZE_STANDARD",
    MapRandomSeed: -1,
    GameRandomSeed: 2,
  };
  const saved = {
    location: 1,
    // A manual configuration can report zero even though the query requests NORMAL.
    locationCategories: 0,
    isDirectory: false,
    isAutosave: false,
    isQuicksave: false,
    isPrevious: false,
    type: 3,
    contentType: 4,
    fileName: "River Trial.Civ7Cfg",
    displayName: "River Trial",
    enabledMods: [] as { ID: string }[],
    slot: 1,
    additionalInfo: "",
  };
  let loaded: string | undefined;
  const players = new Map<number, Record<string, string>>();
  const domains: Record<string, string[]> = {
    Difficulty: ["DIFFICULTY_PRINCE", "DIFFICULTY_DEITY"],
    GameSpeeds: ["GAMESPEED_QUICK", "GAMESPEED_STANDARD"],
    StartPosition: ["START_POSITION_HISTORICAL", "START_POSITION_STANDARD"],
    PlayerLeader: ["LEADER_AMINA", "LEADER_AUGUSTUS"],
    PlayerCivilization: ["CIVILIZATION_EGYPT", "CIVILIZATION_ROME"],
  };
  function parameter(key: string, value: string | number | undefined) {
    if (value === undefined) return;
    return {
      readOnly: false,
      invalidReason: 0,
      value: { invalidReason: 0, value },
      domain: {
        possibleValues: (choices[key] ?? domains[key] ?? [value]).map((v) => ({
          value: v,
          invalidReason: 0,
        })),
      },
    };
  }
  const counts = new Map<string, Counts>();
  let exitCalls = 0;
  let canExit = true;
  let loseExit = false;
  let active: Counts | undefined;
  let lostRequest: string | undefined;
  let registered = true,
    clearConfiguredMods = false,
    drift = false,
    loseHost = false,
    loseSetup = false;
  function countSetter() {
    assert.ok(active);
    active.setupCalls++;
  }
  const setup = {
    currentRevision: 6,
    findGameParameter: (key: string) => parameter(key, values[key] ?? domains[key]?.[0]),
    findPlayerParameter: (id: number, key: string) =>
      parameter(key, players.get(id)?.[key] ?? domains[key]?.[0]),
    setPlayerParameterValue(id: number, key: string, value: string) {
      countSetter();
      players.set(id, { ...players.get(id), [key]: value });
    },
    setGameParameterValue(key: string, value: string | number) {
      countSetter();
      values[key] = value;
    },
  };
  async function boot() {
    let nextQuery = 0;
    const listeners = new Map<string, (...args: unknown[]) => void>();
    const context = createContext({
      setTimeout,
      clearTimeout,
      engine: {
        isAttached: true,
        async call(...args: unknown[]) {
          assert.deepEqual(args, ["exitToDesktop"]);
          exitCalls++;
        },
        on(name: string, callback: (...args: unknown[]) => void) {
          listeners.set(name, callback);
        },
        off(name: string, callback: (...args: unknown[]) => void) {
          if (listeners.get(name) === callback) listeners.delete(name);
        },
      },
      SaveLocations: { LOCAL_STORAGE: 1 },
      SaveLocationCategories: { NORMAL: 1 },
      SaveTypes: { SINGLE_PLAYER: 3 },
      SaveFileTypes: { GAME_CONFIGURATION: 4 },
      SerializerResult: { RESULT_OK: 0, RESULT_PENDING: 1 },
      GameStateStorage: {
        querySaveGameList(query: Record<string, unknown>) {
          assert.deepEqual(
            { ...query },
            { Location: 1, Type: 3, ContentType: 4, LocationOptions: 1, ForceRefresh: true }
          );
          const id = ++nextQuery;
          queueMicrotask(() => listeners.get("FileListQueryResults")?.(id, [saved]));
          return id;
        },
        closeFileListQuery(id: number) {
          assert.equal(id, nextQuery);
        },
      },
      document: {},
      UI: {
        canExitToDesktop: () => canExit,
        isInShell: () => true,
        isInGame: () => false,
        isInLoading: () => false,
      },
      GameModeTypes: { SINGLEPLAYER: 5 },
      GameSetup: setup,
      GameSetupDomainValueInvalidReason: { Valid: 0 },
      ModAllowance: { Full: 7 },
      Modding: {
        getModulesToExclude: () => [],
        getModHandle: (id: string) => (modules.includes(id) ? modules.indexOf(id) : undefined),
        getInstalledMods: () =>
          modules
            .filter((id) => registered || id !== "civ7-controller")
            .map((id) => ({ id, enabled: true, handle: modules.indexOf(id), allowance: 7 })),
        getActiveMods: () => [],
        getModInfo: () => assert.fail(),
      },
      Database: {
        makeHash: hash,
        changes: () => 1,
        query: (_db: string, sql: string, size?: string) =>
          sql.includes("DefaultPlayers")
            ? [
                {
                  DefaultPlayers:
                    size === "MAPSIZE_LARGE" ? 10 : size === "MAPSIZE_STANDARD" ? 8 : 6,
                  ...(sql.includes("MinPlayers")
                    ? {
                        MinPlayers: 2,
                        MaxPlayers:
                          size === "MAPSIZE_LARGE" ? 10 : size === "MAPSIZE_STANDARD" ? 8 : 6,
                      }
                    : {}),
                },
              ]
            : choices.Map.map((File) => ({
                File,
                Domain: "StandardMaps",
                WorldBuilderOnly: false,
              })),
      },
      SlotStatus: { SS_TAKEN: 3, SS_COMPUTER: 1 },
      ServerType: { SERVER_TYPE_NONE: 7 },
      Network: {
        loadGame(file: Record<string, unknown>, server: number) {
          assert.equal(server, 7);
          assert.deepEqual(
            { ...file },
            {
              Location: 1,
              LocationCategories: 0,
              Type: 3,
              ContentType: 4,
              FileName: saved.fileName,
              DisplayName: saved.displayName,
              Slot: 1,
              AdditionalInfo: "",
            }
          );
          countSetter();
          loaded = saved.fileName;
          if (clearConfiguredMods) game.enabledModCount = 0;
          setup.currentRevision++;
          Object.assign(values, {
            Difficulty: "DIFFICULTY_PRINCE",
            GameSpeeds: "GAMESPEED_QUICK",
            StartPosition: "START_POSITION_HISTORICAL",
          });
          players.clear();
          players.set(0, {
            PlayerLeader: "LEADER_AMINA",
            PlayerCivilization: "CIVILIZATION_EGYPT",
          });
          queueMicrotask(() => listeners.get("LoadComplete")?.({ result: 0 }));
          return true;
        },
        hostGame(server: number) {
          assert.ok(active);
          active.hostCalls++;
          // The Controller can turn a thrown native assertion into an unknown outcome.
          // Capture by value before a later shell changes the bindings.
          active.hosted = {
            server,
            ...(loaded ? { savedConfig: loaded } : {}),
            ...(players.size
              ? {
                  playerOptions: [...players].map(([playerId, options]) => ({
                    playerId,
                    options: { ...options },
                  })),
                }
              : {}),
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
        getPlayer: (id: number) => (id === 0 ? player : { slotStatus: 1 }),
        editMap: () => ({
          setScript(value: string) {
            countSetter();
            map.script = value;
          },
          setMapSize(value: string) {
            countSetter();
            map.mapSize = hash(value);
            const count = value === "MAPSIZE_LARGE" ? 10 : value === "MAPSIZE_STANDARD" ? 8 : 6;
            map.maxMajorPlayers = count;
            roster(count);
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
            roster(value);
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
    const classList = { contains: () => false };
    const menu = {
      tagName: "MAIN-MENU",
      maybeComponent: { mainMenuActivated: true, inSubScreen: false },
      getAttribute: () => null,
      classList,
      querySelector(selector: string) {
        if (selector === "#MainMenuSlot") return { classList };
        if (selector === ".movie-container") return { children: [] };
        return null;
      },
    };
    await module.link((specifier) => {
      assert.equal(specifier, "/core/ui/context-manager/context-manager.js");
      return new SyntheticModule(
        ["ContextManager"],
        function () {
          this.setExport("ContextManager", { getCurrentTarget: () => menu });
        },
        { context }
      );
    });
    await module.evaluate();
    return context.Civ7ControllerV1 as { begin(raw: unknown): string; take(raw: unknown): string };
  }
  let entry = await boot();
  async function command(command: string) {
    const match = /^globalThis\.Civ7ControllerV1\.(begin|take)\((.*)\)$/.exec(command);
    assert.ok(match);
    const raw = JSON.parse(match[2]);
    if (match[1] === "begin") {
      const { operation, requestId } = raw.request;
      assert.notEqual(requestId, lostRequest, "Recovery sent a command for a lost request");
      const swap = drift && (operation === "shell.hostStart" || operation === "shell.namedHost");
      if (swap) {
        drift = false;
        game.participatingPlayerIDs = [0, 2, 1, 3, 4, 5];
      }
      assert.equal(active, undefined);
      active = counts.get(requestId) ?? { setupCalls: 0, hostCalls: 0 };
      counts.set(requestId, active);
      try {
        const ticket = entry.begin(raw);
        await new Promise<void>((resolve) => setImmediate(resolve));
        return ticket;
      } finally {
        if (swap) game.participatingPlayerIDs = [...ids];
        active = undefined;
      }
    }
    const output = entry.take(raw);
    if (JSON.parse(output).status !== "ready") return output;
    if (raw.operation === "shell.exitToDesktop" && loseExit) {
      loseExit = false;
      lostRequest = raw.requestId;
      return null;
    }
    if ((raw.operation === "shell.hostStart" || raw.operation === "shell.namedHost") && loseHost) {
      loseHost = false;
      lostRequest = raw.requestId;
      return null;
    }
    if (
      (raw.operation === "shell.setupApply" || raw.operation === "shell.namedApply") &&
      loseSetup
    ) {
      loseSetup = false;
      return null;
    }
    return output;
  }
  return {
    command,
    exitCalls: () => exitCalls,
    setCanExit(value: boolean) {
      canExit = value;
    },
    loseNextExitReply() {
      loseExit = true;
    },
    setRegistered(value: boolean) {
      registered = value;
    },
    setSavedMods(ids: string[]) {
      saved.enabledMods = ids.map((ID) => ({ ID }));
    },
    clearConfiguredModsOnLoad() {
      clearConfiguredMods = true;
    },
    async replaceDocument(initial: "small" | "spare-capacity" | "retained" = "retained") {
      // A withdrawn attempt can leave the previous document's fault unused.
      loseHost = false;
      if (initial === "small") {
        setup.currentRevision = 6;
        players.clear();
        loaded = undefined;
        for (const key of Object.keys(domains)) delete values[key];
        Object.assign(values, {
          Map: initialScript,
          MapSize: "MAPSIZE_SMALL",
          MapRandomSeed: -1,
          GameRandomSeed: 2,
        });
        Object.assign(map, {
          script: initialScript,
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
    advanceSetupRevision() {
      setup.currentRevision++;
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
