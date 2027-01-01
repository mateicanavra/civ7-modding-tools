import { expect, spyOn, test } from "bun:test";
import { type Controller, makePlay } from "@civ7/play/client";
import { defineApp, defineEntrypoint, defineProcessCatalog, startApp } from "@habitat-ai/sdk/app";
import { defineCliTopicPlugin, useService } from "@habitat-ai/sdk/plugins/cli";
import { type CommandExecutionContext, defineCommand } from "@habitat-ai/sdk/plugins/cli/effect";
import type { LoweredCliCommand } from "@habitat-ai/sdk/runtime/harnesses";
import { defineRuntimeProfile, providerSelection } from "@habitat-ai/sdk/runtime/profiles";
import { defineRuntimeProvider } from "@habitat-ai/sdk/runtime/providers";
import { providerFx } from "@habitat-ai/sdk/runtime/providers/effect";
import { defineRuntimeResource } from "@habitat-ai/sdk/runtime/resources";
import { RuntimeSchema } from "@habitat-ai/sdk/runtime/schema";
import type { ServiceClients, ServiceUse } from "@habitat-ai/sdk/service";
import { Effect } from "effect";
import { Type } from "typebox";
import { type Civ7Operations, makeCiv7Operations } from "../../../src/client.js";
import { barrier, offlineHost, run, save, until } from "../../support/service/fixture.js";

type Managed = ServiceClients<{ operations: ServiceUse<Civ7Operations> }>["operations"];
type Offline = ReturnType<typeof offlineHost>;
type Drain = () => Promise<void>;

// A test-only command keeps every held client inside the same SDK admission.
async function exercise(
  probe: (client: Managed, offline: Offline, drain: Drain) => Effect.Effect<void, unknown>
) {
  const drains: Drain[] = [];
  const offline = offlineHost((stop) => drains.push(stop));
  const resource = defineRuntimeResource<"offline-game", Controller>({
    id: "offline-game",
    title: "Offline game",
    purpose: "Observe autoplay through the managed Play service.",
  });
  const provider = defineRuntimeProvider({
    id: "fixture",
    title: "Fixture",
    provides: resource,
    requires: [],
    build: () =>
      providerFx.acquireRelease({
        acquire: Effect.succeed({ game: offline.game }),
        release: () => Effect.void,
      }),
  });
  const play = makePlay(resource, (ready) => ready);
  const operations = makeCiv7Operations(play, offline.host);
  expect(drains).toHaveLength(1);
  // biome-ignore lint/correctness/useHookAtTopLevel: Habitat service selection is not a React hook.
  const services = { operations: useService(operations) };
  const command = defineCommand({
    id: "exercise",
    source: { id: "exercise" },
    input: RuntimeSchema.fromTypeBox(Type.Object({})),
    effect: function* ({ clients }: CommandExecutionContext<object, typeof services>) {
      yield* probe(clients.operations, offline, drains[0]);
      return "checked";
    },
  });
  const plugin = defineCliTopicPlugin({ capability: "probe", services, commands: [command] });
  const app = defineApp({ id: "operations-test", plugins: [plugin] });
  const { cli } = defineProcessCatalog({ cli: { id: "cli", roles: ["cli"], harness: "test" } });
  const profile = defineRuntimeProfile({
    id: "local",
    providers: [providerSelection({ resource, provider })],
    harnesses: ["test"],
  });
  const entrypoint = defineEntrypoint({
    id: "exercise",
    app,
    process: cli,
    profile,
    identity: {
      app: app.id,
      process: cli.id,
      entrypoint: "exercise",
      deployment: "local",
      source: "test",
    },
  });
  let commands: readonly LoweredCliCommand[] = [];
  const runtime = await startApp(entrypoint, {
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
    expect(commands).toHaveLength(1);
    expect(await commands[0].invoke({})).toBe("checked");
    expect(drains).toHaveLength(1);
  } finally {
    await runtime.stop();
  }
}

test("managed Run recovers a dropped admission from the caller's attempt and dispatches once", async () => {
  await exercise((client, { calls, disk }, drain) =>
    Effect.gen(function* () {
      const invocation = { actor: "editor" };
      const attempt = structuredClone(run);
      yield* Effect.asVoid(client.withInvocation({ invocation }).runInGame.start(attempt));
      const reloaded = client.withInvocation({ invocation }).runInGame;
      const receipt = yield* reloaded.status(run);
      expect(receipt.requestId).toBe(run.requestId);
      expect((yield* reloaded.start(run)).diagnosticsId).toBe(receipt.diagnosticsId);
      yield* Effect.promise(() => until(async () => calls.includes("launch"), Boolean));
      yield* Effect.promise(drain);
      const terminal = yield* reloaded.status(run);
      expect(terminal).toMatchObject({
        status: "acknowledged",
        host: "returned-true",
        diagnosticsId: receipt.diagnosticsId,
      });
      expect(yield* reloaded.cancel(run)).toEqual(terminal);
      expect(disk.size).toBe(1);
      expect(calls.filter((call) => call === "launch")).toHaveLength(1);
    })
  );
});

test("held clients share one writer through drain and keep their own access", async () => {
  await exercise((client, { host, calls, realization }, drain) =>
    Effect.gen(function* () {
      const invocation = { actor: "editor" };
      const writer = client.withInvocation({ invocation });
      invocation.actor = "guest";
      const guest = client.withInvocation({ invocation });
      const reader = client.withInvocation({ invocation: { actor: "editor" } });
      const read = spyOn(host.records, "read");
      const list = spyOn(host.records, "list");
      const forbidden = { code: "FORBIDDEN" };
      expect(yield* Effect.flip(guest.operations.current({}))).toMatchObject(forbidden);
      invocation.actor = "editor";
      expect(yield* Effect.flip(guest.saveDeploy.start(save))).toMatchObject(forbidden);
      expect(yield* Effect.flip(guest.session.restartTarget({}))).toMatchObject(forbidden);
      expect(read).not.toHaveBeenCalled();
      expect(list).not.toHaveBeenCalled();
      expect(calls).toEqual([]);

      const deploying = barrier();
      const resume = barrier();
      realization.deployStable = async () => {
        deploying.open();
        await resume.wait;
        return { deployed: true };
      };
      try {
        invocation.actor = "guest";
        yield* writer.saveDeploy.start(save);
        yield* Effect.promise(() => deploying.wait);
        const current = yield* reader.operations.current({});
        expect(current.saveDeploy.active?.requestId).toBe(save.requestId);
        expect(yield* Effect.flip(reader.runInGame.start(run))).toMatchObject({
          code: "CONFLICT",
          data: { beforeWrite: true },
        });
        // A split writer could also see CONFLICT by trying the physical lease.
        expect(calls.filter((call) => call === "acquire")).toHaveLength(1);
        expect(yield* reader.autoplay.status({ requestId: "observe" })).toMatchObject({
          status: "confirmed",
          reason: "inactive",
        });
        const stopped = drain().then(() => calls.push("drained"));
        expect(yield* Effect.flip(guest.operations.current({}))).toMatchObject(forbidden);
        expect(calls).not.toContain("drained");
        resume.open();
        yield* Effect.promise(() => stopped);
        expect(calls.filter((call) => call === "release" || call === "drained")).toEqual([
          "release",
          "drained",
        ]);
        expect(yield* writer.saveDeploy.status({ requestId: save.requestId })).toMatchObject({
          status: "complete",
        });
      } finally {
        resume.open();
      }
    })
  );
});

test("closing before the first call prevents a held client from acquiring a lease", async () => {
  await exercise((client, { calls, disk }, drain) =>
    Effect.gen(function* () {
      const held = client.withInvocation({ invocation: { actor: "editor" } });
      yield* Effect.promise(drain);
      expect(yield* Effect.flip(held.saveDeploy.start(save))).toMatchObject({
        code: "SERVICE_UNAVAILABLE",
        data: { beforeWrite: true },
      });
      expect(calls).toEqual([]);
      expect(disk.size).toBe(0);
    })
  );
});
