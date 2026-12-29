import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as operationsClient from "@civ7/operations/client";
import { makePlayReader } from "@civ7/play/client";
import { civ7Tuner } from "@civ7/tuner/runtime";
import { type AppDefinition, defineApp, defineEntrypoint } from "@habitat-ai/sdk/app";
import {
  defineServerInternalPlugin,
  type ServiceUses,
  useService,
} from "@habitat-ai/sdk/plugins/server";
import { deriveRuntimeArtifacts } from "@habitat-ai/sdk/runtime/derivation";
import { expect, it, onTestFinished, vi } from "vitest";
import * as daemon from "../civ7-daemon.app.js";
import { processes } from "../runtime/processes.js";
import { local } from "../runtime/profiles/local.js";
import { composeDaemon } from "../src/runtime/composition.js";

const tunerPort = 4318;

async function compose() {
  const root = await mkdtemp(join(tmpdir(), "daemon-authority-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const { app, close } = await composeDaemon({
    repoRoot: root,
    coordinationRoot: join(root, "state"),
    token: "offline",
    port: 0,
    tunerPort,
  });
  onTestFinished(close);
  return app;
}

function derive(app: AppDefinition) {
  const profile = local(tunerPort);
  const entrypoint = defineEntrypoint({
    id: "local",
    app,
    profile,
    process: processes.main,
    identity: {
      app: app.id,
      process: processes.main.id,
      entrypoint: "local",
      deployment: "local",
      source: "civ7-daemon",
    },
  });
  const { graph } = deriveRuntimeArtifacts({ entrypoint, profileId: profile.id });
  const writers = graph.serviceBindingPlans.filter((plan) => plan.serviceId === "civ7-operations");
  const play = graph.serviceBindingPlans.filter((plan) => plan.serviceId === "civ7-play");
  expect(play).toHaveLength(1);
  for (const writer of writers) {
    expect(writer.serviceDependencies.map((dep) => dep.bindingId)).toContain(play[0].bindingId);
  }

  const localApi = graph.surfaceRuntimePlans.filter(
    (plan) => plan.surface === "server/internal" && plan.capability === "civ7"
  );
  expect(localApi).toHaveLength(1);
  return { api: localApi[0], writers, play: play[0], serviceUses: graph.serviceUses };
}

function checkAuthority({ api, writers, serviceUses }: ReturnType<typeof derive>) {
  if (writers.length !== 1) throw new Error("Expected one Operations writer");
  // A direct use can share the very same binding as the writer's dependency.
  if (
    serviceUses.some((use) => use.serviceId === "civ7-play" || use.serviceId === "civ7-play.reader")
  ) {
    throw new Error("A plugin can bypass Operations and call Play directly");
  }
  const uses = serviceUses.filter((use) => use.pluginOwnerId === api.pluginOwnerId);
  expect(uses.map((use) => use.serviceId)).toEqual(["civ7-operations"]);
  expect(api.serviceBindings).toEqual([
    { localName: uses[0].localName, bindingId: writers[0].bindingId },
  ]);
}

it("selects one Operations writer between the Local API and Play", async () => {
  checkAuthority(derive(await compose()));
});

it("detects a direct Play use even when it shares the writer's binding", async () => {
  const { variant, operations, play } = await challenge();
  const graph = variant({
    operations: useService(operations),
    bypass: useService(play),
  });
  expect(graph.writers).toHaveLength(1);
  expect(graph.api.serviceBindings).toContainEqual({
    localName: "bypass",
    bindingId: graph.play.bindingId,
  });
  expect(() => checkAuthority(graph)).toThrow("bypass Operations");
});

it("detects a daemon plugin selecting the independent CLI reader", async () => {
  const { variant, operations } = await challenge();
  const reader = makePlayReader(civ7Tuner, () => {
    throw new Error("Derivation must not project a Controller");
  });
  const graph = variant({ operations: useService(operations), reader: useService(reader) });
  expect(graph.serviceUses.some((use) => use.serviceId === reader.serviceId)).toBe(true);
  expect(() => checkAuthority(graph)).toThrow("bypass Operations");
});

it("detects independently named Operations writers sharing one Play dependency", async () => {
  const { variant, operations } = await challenge();
  const graph = variant({
    operations: useService(operations, { instance: "first" }),
    alternate: useService(operations, { instance: "second" }),
  });
  expect(graph.writers.map((plan) => plan.serviceInstance).sort()).toEqual(["first", "second"]);
  expect(graph.api.serviceBindings.map((binding) => binding.bindingId).sort()).toEqual(
    graph.writers.map((writer) => writer.bindingId).sort()
  );
  expect(() => checkAuthority(graph)).toThrow("Expected one Operations writer");
});

// Observe the real factory arguments so the variants reuse the exact sealed services.
// Derivation must succeed before either negative assertion runs.
async function challenge() {
  const writer = vi.spyOn(operationsClient, "makeCiv7Operations");
  onTestFinished(() => writer.mockRestore());
  const factory = vi.spyOn(daemon, "daemonApp");
  onTestFinished(() => factory.mockRestore());
  const app = await compose();
  expect(writer).toHaveBeenCalledOnce();
  const [[play]] = writer.mock.calls;
  const [{ operations }] = factory.mock.calls[0];
  expect(operations).toBe(writer.mock.results[0].value);
  const [api] = app.plugins;
  function variant(services: typeof api.services & ServiceUses) {
    const plugin = defineServerInternalPlugin.factory()({
      capability: api.capability,
      routeBase: api.routeBase,
      internal: api.internal,
      services,
    });
    return derive(defineApp({ id: app.id, plugins: [plugin()] }));
  }
  return { variant, operations, play };
}
