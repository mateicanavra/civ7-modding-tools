import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as link from "@civ7/controller-link";
import * as operationsClient from "@civ7/operations/client";
import * as playClient from "@civ7/play/client";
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
import { createStudioStart } from "../src/runtime/adapters/studio-start.js";
import { composeDaemon } from "../src/runtime/composition.js";
import * as watch from "../src/runtime/observations.js";

const tunerPort = 4318;

async function compose(studioStart?: typeof createStudioStart, editor = false) {
  const root = await mkdtemp(join(tmpdir(), "daemon-authority-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const { app, internal, close } = await composeDaemon(
    {
      repoRoot: root,
      modsDirectory: root,
      coordinationRoot: join(root, "state"),
      token: "offline",
      port: 0,
      tunerPort,
    },
    studioStart,
    editor ? () => "http://127.0.0.1:3000" : undefined
  );
  onTestFinished(close);
  return { app, internal };
}

function derive(app: AppDefinition, editor = false) {
  const selected = editor ? processes.studio : processes.main;
  const profile = local(tunerPort);
  const entrypoint = defineEntrypoint({
    id: "local",
    app,
    profile,
    process: selected,
    identity: {
      app: app.id,
      process: selected.id,
      entrypoint: "local",
      deployment: "local",
      source: "civ7-daemon",
    },
  });
  const { graph } = deriveRuntimeArtifacts({ entrypoint, profileId: profile.id });
  expect(graph.surfaceRuntimePlans.filter((plan) => plan.surface === "web/app")).toHaveLength(
    editor ? 1 : 0
  );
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
  const readers = graph.serviceBindingPlans.filter((plan) => plan.serviceId === "civ7-play.reader");
  return { api: localApi[0], writers, readers, play: play[0], serviceUses: graph.serviceUses };
}

function checkAuthority({ api, writers, readers, serviceUses }: ReturnType<typeof derive>) {
  if (writers.length !== 1) throw new Error("Expected one Operations writer");
  if (serviceUses.some((use) => use.serviceId === "civ7-play")) {
    throw new Error("A plugin can bypass Operations and call Play directly");
  }
  const reads = serviceUses.filter((use) => use.serviceId === "civ7-play.reader");
  if (readers.length !== 1 || reads.length !== 1 || reads[0].pluginOwnerId !== api.pluginOwnerId)
    throw new Error("Expected one Local API Play reader");
  expect(api.serviceBindings).toHaveLength(2);
  expect(api.serviceBindings).toContainEqual({
    localName: "operations",
    bindingId: writers[0].bindingId,
  });
  expect(api.serviceBindings).toContainEqual({
    localName: "reader",
    bindingId: readers[0].bindingId,
  });
}

it.each([false, true])(
  "selects one Operations writer between the Local API and Play (editor %s)",
  async (editor) => {
    const writer = vi.spyOn(operationsClient, "makeCiv7Operations");
    onTestFinished(() => writer.mockRestore());
    checkAuthority(derive((await compose(undefined, editor)).app, editor));
    expect(writer.mock.calls[0][1].observation).toBeNull();
  }
);

it.each(["reader", "writer"])("shares one Controller with %s projected first", async (first) => {
  const reader = vi.spyOn(playClient, "makePlayReader");
  onTestFinished(() => reader.mockRestore());
  const play = vi.spyOn(playClient, "makePlay");
  const observations = vi.spyOn(watch, "observations");
  const factory = vi.spyOn(link, "createSharedController");
  onTestFinished(() => play.mockRestore());
  onTestFinished(() => observations.mockRestore());
  onTestFinished(() => factory.mockRestore());
  const trial = vi.fn(createStudioStart);
  checkAuthority(derive((await compose(trial, true)).app, true));
  expect(trial).toHaveBeenCalledOnce();
  expect(play).toHaveBeenCalledOnce();
  const [[ready]] = trial.mock.calls;
  expect(observations.mock.calls[0][1]).toBe(ready);
  expect(ready).toThrow("not ready");
  expect(factory).not.toHaveBeenCalled();
  const project = play.mock.calls[0][1];
  const unexpected = () => {
    throw new Error("Composition must not open a connection");
  };
  const tuner = { execute: unexpected, inspect: unexpected, queryStates: unexpected };
  expect(reader).toHaveBeenCalledOnce();
  const read = reader.mock.calls[0][1];
  const [initial, next] = first === "reader" ? [read, project] : [project, read];
  const controller = initial(tuner);
  expect(next(tuner)).toBe(controller);
  expect(ready()).toBe(controller);
  expect(() => next({ ...tuner })).toThrow("Duplicate managed Tuner");
  expect(factory).toHaveBeenCalledOnce();
});

it("detects a direct Play use even when it shares the writer's binding", async () => {
  const { variant, operations, play, reader } = await challenge();
  const graph = variant({
    operations: useService(operations),
    reader: useService(reader),
    bypass: useService(play),
  });
  expect(graph.writers).toHaveLength(1);
  expect(graph.api.serviceBindings).toContainEqual({
    localName: "bypass",
    bindingId: graph.play.bindingId,
  });
  expect(() => checkAuthority(graph)).toThrow("bypass Operations");
});

it("detects a second Play reader even when both names share a binding", async () => {
  const { variant, operations, reader } = await challenge();
  const graph = variant({
    operations: useService(operations),
    reader: useService(reader),
    extra: useService(reader),
  });
  expect(graph.readers).toHaveLength(1);
  expect(() => checkAuthority(graph)).toThrow("Expected one Local API Play reader");
});

it("detects independently named Operations writers sharing one Play dependency", async () => {
  const { variant, operations, reader } = await challenge();
  const graph = variant({
    operations: useService(operations, { instance: "first" }),
    reader: useService(reader),
    alternate: useService(operations, { instance: "second" }),
  });
  expect(graph.writers.map((plan) => plan.serviceInstance).sort()).toEqual(["first", "second"]);
  expect(
    graph.api.serviceBindings
      .filter((binding) => binding.localName !== "reader")
      .map((binding) => binding.bindingId)
      .sort()
  ).toEqual(graph.writers.map((writer) => writer.bindingId).sort());
  expect(() => checkAuthority(graph)).toThrow("Expected one Operations writer");
});

// Observe the real factory arguments so the variants reuse the exact sealed services.
// Derivation must succeed before either negative assertion runs.
async function challenge() {
  const writer = vi.spyOn(operationsClient, "makeCiv7Operations");
  onTestFinished(() => writer.mockRestore());
  const factory = vi.spyOn(daemon, "daemonApp");
  onTestFinished(() => factory.mockRestore());
  const { app, internal: api } = await compose();
  expect(writer).toHaveBeenCalledOnce();
  const [[play]] = writer.mock.calls;
  const [{ operations, reader }] = factory.mock.calls[0];
  expect(operations).toBe(writer.mock.results[0].value);
  function variant(services: typeof api.services & ServiceUses) {
    const plugin = defineServerInternalPlugin.factory()({
      capability: api.capability,
      routeBase: api.routeBase,
      internal: api.internal,
      services,
    });
    return derive(defineApp({ id: app.id, plugins: [plugin()] }));
  }
  return { variant, operations, play, reader };
}
