import { expect, test } from "bun:test";
import type { MapGridEvidence } from "@civ7/controller-wire";
import { defineApp, defineEntrypoint, defineProcessCatalog, startApp } from "@habitat-ai/sdk/app";
import { defineCliTopicPlugin, useService } from "@habitat-ai/sdk/plugins/cli";
import { type CommandExecutionContext, defineCommand } from "@habitat-ai/sdk/plugins/cli/effect";
import type { LoweredCliCommand } from "@habitat-ai/sdk/runtime/harnesses";
import { defineRuntimeProfile, providerSelection } from "@habitat-ai/sdk/runtime/profiles";
import { defineRuntimeProvider } from "@habitat-ai/sdk/runtime/providers";
import { providerFx } from "@habitat-ai/sdk/runtime/providers/effect";
import { defineRuntimeResource } from "@habitat-ai/sdk/runtime/resources";
import { RuntimeSchema } from "@habitat-ai/sdk/runtime/schema";
import { serviceDep } from "@habitat-ai/sdk/service";
import { Effect } from "effect";
import { Type } from "typebox";
import { type Controller, makePlay } from "../../../src/client.js";
import { actor, observed } from "../../support/service/recording.js";

test("managed Play projects one ready Controller and binds each grid read to its viewer", async () => {
  const events: string[] = [];
  const bounds = { x: 8, y: 5, width: 1, height: 1 };
  const sample: MapGridEvidence = {
    playerId: 7,
    observerId: 7,
    turn: 42,
    mapSize: { width: 9, height: 6 },
    bounds,
    plots: [{ x: 8, y: 5, visibility: "hidden" }],
  };
  function unexpected(): never {
    throw new Error("Unexpected Controller operation");
  }
  const connection: Controller = {
    game: {
      turnObserve: unexpected,
      autoplayObserve: unexpected,
      mapGrid(call) {
        events.push("grid");
        expect(call).toEqual({
          requestId: "read",
          target: actor.target,
          expectedPlayerId: 7,
          bounds,
        });
        return observed(call, sample);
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
  const play = makePlay(resource, (ready) => {
    expect(ready).toBe(connection);
    events.push("project");
    return ready;
  });
  const services = { play: useService(play) };
  expect(serviceDep(play).service).toBe(play);
  expect(services.play.serviceId).toBe("civ7-play");

  const command = defineCommand({
    id: "inspect",
    source: { id: "inspect" },
    input: RuntimeSchema.fromTypeBox(Type.Object({})),
    effect: function* ({ clients }: CommandExecutionContext<object, typeof services>) {
      const denied = clients.play.withInvocation({ invocation: { ...actor, permissions: [] } });
      const reader = clients.play.withInvocation({
        invocation: { ...actor, playerId: 7, permissions: ["read"] },
      });
      return {
        denied: yield* denied.map.grid({ requestId: "denied", bounds }),
        read: yield* reader.map.grid({ requestId: "read", bounds }),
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
    expect(events).toEqual(["acquire", "project"]);
    expect(commands).toHaveLength(1);
    expect(await commands[0].invoke({})).toEqual({
      denied: { requestId: "denied", status: "refused", reason: "permission-denied" },
      read: { requestId: "read", status: "confirmed", value: { ...sample, target: actor.target } },
    });
  } finally {
    await host.stop();
  }
  expect(events).toEqual(["acquire", "project", "grid", "release"]);
});
