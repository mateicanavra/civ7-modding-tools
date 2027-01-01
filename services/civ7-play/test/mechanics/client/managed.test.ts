import { expect, expectTypeOf, test } from "bun:test";
import type {
  MapGridEvidence,
  MapSummaryEvidence,
  VisibilityEvidence,
} from "@civ7/controller-wire";
import { defineApp, defineEntrypoint, defineProcessCatalog, startApp } from "@habitat-ai/sdk/app";
import type { EffectContext } from "@habitat-ai/sdk/effect/context";
import { defineCliTopicPlugin, useService } from "@habitat-ai/sdk/plugins/cli";
import { type CommandExecutionContext, defineCommand } from "@habitat-ai/sdk/plugins/cli/effect";
import type { LoweredCliCommand } from "@habitat-ai/sdk/runtime/harnesses";
import { defineRuntimeProfile, providerSelection } from "@habitat-ai/sdk/runtime/profiles";
import { defineRuntimeProvider } from "@habitat-ai/sdk/runtime/providers";
import { providerFx } from "@habitat-ai/sdk/runtime/providers/effect";
import { defineRuntimeResource } from "@habitat-ai/sdk/runtime/resources";
import { RuntimeSchema } from "@habitat-ai/sdk/runtime/schema";
import {
  defineService,
  type ServiceConstructorInput,
  sealService,
  serviceDep,
} from "@habitat-ai/sdk/service";
import { os } from "@orpc/server";
import { Effect, Exit } from "effect";
import { Type } from "typebox";
import {
  type Client,
  type Controller,
  createClient,
  makePlay,
  makePlayReader,
  type Play,
} from "../../../src/client.js";
import {
  activeParticipant,
  actor,
  inactive,
  matched,
  observed,
  ready,
  restartable,
  waiting,
} from "../../support/service/recording.js";

const reads = [
  "attention.priorities",
  "city.ready",
  "map.grid",
  "map.summary",
  "map.visibility",
  "notifications.current",
  "planning.previewPath",
  "turn.check",
  "unit.ready",
] as const;
const operations = [
  "autoplay.status",
  "autoplay.checkSettings",
  "autoplay.configure",
  "autoplay.start",
  "autoplay.stop",
  "session.begin",
  "session.restart",
  "session.returnToMenu",
] as const;
const all = [...reads, ...operations, "turn.request"] as const;
type Paths<T> = { [M in keyof T & string]: `${M}.${keyof T[M] & string}` }[keyof T & string];

// The native clients resolve properties lazily. Probe each real path, including omissions.
function checkPaths(client: object, allowed: readonly string[]) {
  for (const path of all) {
    const [module, operation] = path.split(".");
    const leaf = Reflect.get(client, module)?.[operation];
    if (allowed.includes(path)) expect(typeof leaf, path).toBe("function");
    else expect(leaf, path).toBeUndefined();
  }
}

const bounds = { x: 8, y: 5, width: 1, height: 1 };
const map = { playerId: 7, observerId: 7, turn: 42, mapSize: { width: 9, height: 6 } };
const summary: MapSummaryEvidence = {
  ...map,
  mapScript: "{civ7-controller}/maps/studio-run.js",
  loadingState: "WaitingToStart",
  mapSeed: -45,
  gameSeed: 0,
};
const area = { ...map, bounds };
const grid: MapGridEvidence = { ...area, plots: [{ x: 8, y: 5, visibility: "hidden" }] };
const visibility: VisibilityEvidence = { ...area, counts: { hidden: 1, revealed: 0, visible: 0 } };
const mapInput = { requestId: "grid", bounds };
const start = { requestId: "start", turns: 1 };
const begin = { requestId: "begin" };
const menu = { requestId: "menu", expectedTurn: activeParticipant.turn };
const restart = { requestId: "restart" };
const turn = { requestId: "turn", expectedTurn: ready.turn };

// Exercise the call even if the client defers resolving the missing procedure.
function expectOmitted(call: () => Effect.Effect<unknown, unknown>) {
  return Effect.map(Effect.exit(Effect.suspend(call)), (result) => {
    expect(Exit.isFailure(result)).toBe(true);
  });
}

// Exercise serviceDep without giving the test command a direct write binding.
function operationsProbe(play: Play) {
  const definition = defineService({ id: "test-operations", deps: { play: serviceDep(play) } });
  type ProbeContext = {
    readonly deps: ServiceConstructorInput<typeof definition>["deps"];
    readonly "effect/context": EffectContext<never>;
  };
  const probe = {
    inspect: os.$context<ProbeContext>().effect(function* ({ context }) {
      const invocation = structuredClone(actor);
      const bound = context.deps.play.withInvocation({ invocation });
      expectTypeOf<Paths<typeof bound>>().toEqualTypeOf<(typeof operations)[number]>();
      const settings = { action: "start", settings: start } as const;
      expect((yield* bound.autoplay.checkSettings(settings)).status).toBe("valid");
      // @ts-expect-error Operations may not send an end turn.
      yield* expectOmitted(() => bound.turn.request(turn));
      const viewer = context.deps.play.withInvocation({ invocation: { ...actor, playerId: 7 } });
      // @ts-expect-error Operations may not inspect a player's map.
      yield* expectOmitted(() => viewer.map.grid(mapInput));
      checkPaths(bound, operations);
      expect(yield* bound.session.restart(restart)).toEqual({
        ...restart,
        dispatch: "not-dispatched",
        reason: "permission-denied",
      });
      const admitted = context.deps.play.withInvocation({
        invocation: { ...actor, permissions: ["read", "restart"] },
      });
      expect((yield* admitted.session.begin(begin)).reason).toBe("permission-denied");
      const participant = context.deps.play.withInvocation({
        invocation: { ...actor, permissions: ["read", "begin"] },
      });
      expect((yield* participant.session.restart(restart)).reason).toBe("permission-denied");
      expect((yield* participant.session.returnToMenu(menu)).reason).toBe("permission-denied");
      expect((yield* participant.session.begin(begin)).dispatch).toBe("sent");
      expect((yield* admitted.session.restart(restart)).dispatch).toBe("sent");
      expect((yield* admitted.session.returnToMenu(menu)).reason).toBe("permission-denied");
      const confirmed = context.deps.play.withInvocation({
        invocation: { ...actor, permissions: ["read", "returnToMenu"] },
      });
      expect((yield* confirmed.session.restart(restart)).reason).toBe("permission-denied");
      expect((yield* confirmed.session.begin(begin)).reason).toBe("permission-denied");
      expect((yield* confirmed.session.returnToMenu(menu)).dispatch).toBe("sent");

      // A later caller cannot change the target or grants of a checked Start.
      invocation.actor = "other";
      invocation.target.boot = "B";
      invocation.permissions.length = 0;
      const denied = context.deps.play.withInvocation({ invocation });
      expect((yield* denied.autoplay.checkSettings(settings)).status).toBe("permission-denied");
      return yield* bound.autoplay.start(start);
    }),
  };
  return sealService(definition, { view: probe });
}

test("managed reader and Operations clients expose only their own operations even with working senders", async () => {
  const events: string[] = [];
  let state = { ...inactive };
  let current = { ...ready };
  const connection: Controller = {
    game: {
      turnObserve(call) {
        events.push("turn");
        return observed(call, current);
      },
      turnSend(call) {
        events.push("end-turn");
        current = { ...ready, turn: ready.turn + 1 };
        return matched(call, {
          kind: "dispatched" as const,
          before: ready,
          applied: [{ field: "endTurn" as const, value: true as const }],
        });
      },
      beginObserve(call) {
        events.push("begin-observe");
        expect(call).toEqual({ ...begin, target: actor.target });
        return observed(call, waiting);
      },
      beginSend(call) {
        events.push("begin-send");
        expect(call).toEqual({ ...begin, target: actor.target, expected: waiting });
        return matched(call, { kind: "dispatched" as const });
      },
      returnToMenuObserve(call) {
        events.push("menu-observe");
        expect(call).toEqual({ requestId: menu.requestId, target: actor.target });
        return observed(call, activeParticipant);
      },
      returnToMenuSend(call) {
        events.push("menu-send");
        expect(call).toEqual({
          requestId: menu.requestId,
          target: actor.target,
          expected: activeParticipant,
        });
        return matched(call, { kind: "dispatched" as const });
      },
      restartObserve(call) {
        events.push("restart-observe");
        expect(call).toEqual({
          ...restart,
          target: actor.target,
          expectedPlayerId: actor.playerId,
        });
        return observed(call, restartable);
      },
      restartSend(call) {
        events.push("restart-send");
        expect(call).toEqual({ ...restart, target: actor.target, expected: restartable });
        return matched(call, { kind: "dispatched" as const });
      },
      autoplayObserve(call) {
        events.push("autoplay");
        expect(call.target).toEqual(actor.target);
        return observed(call, state);
      },
      autoplayStart(call) {
        events.push("start");
        expect(call.target).toEqual(actor.target);
        expect(call.expected).toEqual(inactive);
        const preActivation = { ...inactive, turns: 1, isPaused: false, isPausedOrPending: false };
        state = { ...preActivation, isActive: true };
        return matched(call, {
          kind: "dispatched" as const,
          before: inactive,
          preActivation,
          applied: [
            { field: "turns" as const, value: 1 },
            { field: "pause" as const, value: false },
            { field: "active" as const, value: true },
          ],
        });
      },
      mapSummary(call) {
        events.push("summary");
        expect(call).toEqual({ requestId: "seeds", target: actor.target, expectedPlayerId: 7 });
        return observed(call, summary);
      },
      mapGrid(call) {
        events.push("grid");
        expect(call).toEqual({ ...mapInput, target: actor.target, expectedPlayerId: 7 });
        return observed(call, grid);
      },
      mapVisibility(call) {
        events.push("visibility");
        expect(call).toEqual({
          requestId: "counts",
          bounds,
          target: actor.target,
          expectedPlayerId: 7,
        });
        return observed(call, visibility);
      },
    },
  };
  const resource = defineRuntimeResource<"test-game", Controller>({
    id: "test-game",
    title: "Game",
    purpose: "Project a ready game connection.",
  });
  const provider = defineRuntimeProvider({
    id: "fixture",
    title: "Fixture",
    provides: resource,
    requires: [],
    build: () =>
      providerFx.acquireRelease({
        acquire: Effect.sync(() => {
          events.push("acquire");
          return connection;
        }),
        release: () =>
          Effect.sync(() => {
            events.push("release");
          }),
      }),
  });
  const projections = { reader: 0, operations: 0 };
  function project(view: keyof typeof projections) {
    return (controller: Controller) => {
      expect(controller).toBe(connection);
      projections[view]++;
      events.push("project");
      return controller;
    };
  }
  const play = makePlay(resource, project("operations"));
  const services = {
    reader: useService(makePlayReader(resource, project("reader"))),
    operations: useService(operationsProbe(play)),
  };
  expect(play.serviceId).toBe("civ7-play");
  expect(services.reader.serviceId).toBe("civ7-play.reader");

  const command = defineCommand({
    id: "inspect",
    source: { id: "inspect" },
    input: RuntimeSchema.fromTypeBox(Type.Object({})),
    effect: function* ({ clients }: CommandExecutionContext<object, typeof services>) {
      const empowered = clients.reader.withInvocation({
        invocation: {
          ...actor,
          permissions: [...actor.permissions, "restart", "begin", "returnToMenu"],
        },
      });
      expectTypeOf<Paths<typeof empowered>>().toEqualTypeOf<(typeof reads)[number]>();
      expect((yield* empowered.turn.check({ requestId: "check" })).available).toBe(true);
      // @ts-expect-error A ready player with permission still cannot send through the reader.
      yield* expectOmitted(() => empowered.turn.request(turn));
      // @ts-expect-error The shared operation must go through Operations.
      yield* expectOmitted(() => empowered.autoplay.start(start));
      // @ts-expect-error Even an actor with Restart permission has no sender on this binding.
      yield* expectOmitted(() => empowered.session.restart(restart));
      // @ts-expect-error Begin is unavailable to independent readers even with the grant.
      yield* expectOmitted(() => empowered.session.begin(begin));
      // @ts-expect-error A read binding cannot leave the game even with an explicit grant.
      yield* expectOmitted(() => empowered.session.returnToMenu(menu));
      checkPaths(empowered, reads);

      const invocation = structuredClone(actor);
      invocation.playerId = 7;
      invocation.permissions = ["read"];
      const reader = clients.reader.withInvocation({ invocation });
      invocation.actor = "other";
      invocation.playerId = 0;
      invocation.target.boot = "B";
      invocation.permissions.length = 0;
      const denied = clients.reader.withInvocation({ invocation });
      return {
        denied: yield* denied.map.grid({ requestId: "denied", bounds }),
        summary: yield* reader.map.summary({ requestId: "seeds" }),
        grid: yield* reader.map.grid(mapInput),
        counts: yield* reader.map.visibility({ requestId: "counts", bounds }),
        started: yield* clients.operations.withInvocation({}).inspect(),
      };
    },
  });
  const plugin = defineCliTopicPlugin({ capability: "grid", services, commands: [command] });
  const app = defineApp({ id: "play-test", plugins: [plugin] });
  const { cli } = defineProcessCatalog({ cli: { id: "cli", roles: ["cli"], harness: "test" } });
  const profile = defineRuntimeProfile({
    id: "local",
    providers: [providerSelection({ resource, provider })],
    harnesses: ["test"],
  });
  const entrypoint = defineEntrypoint({
    id: "inspect",
    app,
    process: cli,
    profile,
    identity: {
      app: app.id,
      process: cli.id,
      entrypoint: "inspect",
      deployment: "local",
      source: "test",
    },
  });
  expect(events).toEqual([]);
  let commands: readonly LoweredCliCommand[] = [];
  const host = await startApp(entrypoint, {
    sources: { appRoot: import.meta.dirname },
    integrations: [
      {
        surface: "cli/commands",
        harness: {
          id: "test",
          roles: ["cli"],
          surfaces: ["cli/commands"],
          async mount(input) {
            commands = input.mountReadyPayloads.flatMap(({ payload }) => payload);
            return { stop: async () => {} };
          },
        },
      },
    ],
    finalization: { policy: "waitForNativeStop", deadlineMs: 2000 },
  });
  try {
    expect(events).toEqual(["acquire", "project", "project"]);
    expect(commands).toHaveLength(1);
    expect(await commands[0].invoke({})).toMatchObject({
      denied: { requestId: "denied", status: "refused", reason: "permission-denied" },
      summary: {
        requestId: "seeds",
        status: "confirmed",
        value: { ...summary, target: actor.target },
      },
      grid: { requestId: "grid", status: "confirmed", value: { ...grid, target: actor.target } },
      counts: {
        requestId: "counts",
        status: "confirmed",
        value: { ...visibility, target: actor.target },
      },
      started: { requestId: "start", status: "confirmed", reason: "activated", dispatch: "sent" },
    });
    // Positive control for the same omitted request, actor and sender.
    const direct = createClient({ deps: { controller: connection }, invocation: actor });
    expectTypeOf<Paths<Client>>().toEqualTypeOf<(typeof all)[number]>();
    checkPaths(direct, all);
    expect(await direct.turn.request(turn)).toMatchObject({
      status: "confirmed",
      reason: "turn-advanced",
    });
  } finally {
    await host.stop();
  }
  expect(projections).toEqual({ reader: 1, operations: 1 });
  expect(events).toEqual([
    "acquire",
    "project",
    "project",
    "turn",
    "summary",
    "grid",
    "visibility",
    "begin-observe",
    "begin-send",
    "restart-observe",
    "restart-send",
    "menu-observe",
    "menu-send",
    "autoplay",
    "start",
    "autoplay",
    "turn",
    "end-turn",
    "turn",
    "release",
  ]);
});
