import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createContext, SourceTextModule } from "node:vm";
import { createSharedController } from "@civ7/controller-link";
import { Effect } from "effect";

type Shell = ReturnType<typeof createSharedController>["shell"];
type Inspect = Parameters<Shell["setupInspect"]>[0];
type Change = Parameters<Shell["setupApply"]>[0];
type Applied = { setupWrites: "none" | "possible" | "observed"; ready?: Change["expected"] };
type Counts = { setupCalls: number; hostCalls: number };

/** Exercise the emitted shell with the Studio map already registered, without a game process. */
export async function shellPeer() {
  const code = await readFile(
    new URL("../../../civ7-controller-mod/dist/mod/ui/shell.js", import.meta.url),
    "utf8"
  );
  const modules = ["swooper-maps", "civ7-controller", "mod-swooper-studio-run"];
  const script = "{mod-swooper-studio-run}/maps/studio-run.js";
  const ids = [0, 1, 2, 3, 4, 5];
  const game = {
    gameMode: 5,
    isAnyMultiplayer: false,
    isSavedGame: false,
    enabledModCount: modules.length,
    getEnabledModId: (i: number) => modules[i],
    participatingPlayerIDs: ids,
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
  let drift = false,
    loseHost = false,
    loseSetup = false;
  const setup = {
    currentRevision: 6,
    findGameParameter: (key: string) => ({
      readOnly: false,
      invalidReason: 0,
      value: { invalidReason: 0, value: values[key] },
      domain: { possibleValues: [{ value: values[key], invalidReason: 0 }] },
    }),
    setGameParameterValue(key: string, value: number) {
      assert.ok(active);
      active.setupCalls++;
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
        getInstalledMods: () => modules.map((id) => ({ id, enabled: true })),
        getActiveMods: () => [],
        getModInfo: () => assert.fail(),
      },
      Database: {
        makeHash: (name: string) => (name === "MAPSIZE_STANDARD" ? 10 : 0),
        changes: () => 1,
        query: () => [{ File: script, Domain: "StandardMaps", WorldBuilderOnly: false }],
      },
      SlotStatus: { SS_TAKEN: 3, SS_COMPUTER: 1 },
      ServerType: { SERVER_TYPE_NONE: 7 },
      Network: {
        hostGame(server: number) {
          assert.equal(server, 7);
          assert.ok(active);
          active.hostCalls++;
          return true;
        },
      },
      Configuration: {
        getGame: () => game,
        getMap: () => map,
        getPlayer: () => player,
        editMap: () => ({
          setMapSeed(seed: number) {
            assert.ok(active);
            active.setupCalls++;
            map.mapSeed = seed;
          },
        }),
        editGame: () => ({
          setGameSeed(seed: number) {
            assert.ok(active);
            active.setupCalls++;
            game.gameSeed = seed;
          },
        }),
        editPlayer: (id: number) => ({
          setSlotStatus(status: number) {
            assert.equal(id, 0);
            assert.equal(status, 3);
            assert.ok(active);
            active.setupCalls++;
            player.slotStatus = status;
            game.aiPlayerIDs = ids.slice(1);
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
            if (swap) game.participatingPlayerIDs = ids;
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
    async replaceDocument() {
      entry = await boot();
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
    // One synthetic frame between settings and readback. Never retry a failed step or host here.
    async apply({ requestId, target, setup: desired, expected }: Change): Promise<Applied> {
      const call = { requestId, target, setup: desired };
      let setupWrites: "none" | "possible" | "observed" = "none";
      for (const step of ["settings", "human"] as const) {
        if (expected.step !== step) continue;
        const result = await Effect.runPromise(controller.shell.setupApply({ ...call, expected }));
        if (result.status !== "matched") {
          if (result.status === "indeterminate" && setupWrites === "none") setupWrites = "possible";
          return { setupWrites };
        }
        if (result.value.kind === "partial")
          return {
            setupWrites: setupWrites === "observed" ? setupWrites : result.value.setupWrites,
          };
        if (result.value.kind !== "applied") return { setupWrites };
        setupWrites = "observed";
        const fresh = await inspect(call);
        if (
          !fresh ||
          fresh.step === step ||
          (step === "settings" && fresh.revision === result.value.revision)
        )
          return { setupWrites };
        expected = fresh;
      }
      return { setupWrites, ready: expected.step === "ready" ? expected : undefined };
    },
  };
}
