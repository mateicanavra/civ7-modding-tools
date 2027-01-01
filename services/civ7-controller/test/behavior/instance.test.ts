import assert from "node:assert/strict";
import { test } from "node:test";
import * as controller from "@civ7/controller/client";

test("the compiled client exposes only the direct constructor", () => {
  assert.deepEqual(Object.keys(controller), ["createClient"]);
});

test("the local client checks the current document inside the handler", async () => {
  let reads = 0;
  let document: ReturnType<controller.CreateClientOptions["deps"]["instance"]> = {
    realm: "game",
    boot: "A",
    manager: {
      isGameActive() {
        reads++;
        return false;
      },
    },
  };
  const client = controller.createClient({ deps: { instance: () => document } });
  const input = { realm: "game", expectedBoot: "A" } as const;
  assert.deepEqual(await client.instance.ping(input), {
    realm: "game",
    boot: "A",
    gameActive: false,
  });
  const pending = client.instance.ping(input);
  document = { ...document, boot: "B" };
  await assert.rejects(pending, { code: "REPLACED", data: { actualBoot: "B" } });
  assert.equal(reads, 1);
  document = { realm: "game", boot: "A" };
  await assert.rejects(client.instance.ping(input), { code: "ACTIVITY_UNAVAILABLE" });
  document = undefined;
  await assert.rejects(client.instance.ping(input), { code: "WRONG_DOCUMENT" });
});

test("selection checks the shell document at execution before accessing native bindings", async () => {
  let boot = "first";
  let realm: "shell" | "game" = "shell";
  let reads = 0;
  const client = controller.createClient({
    deps: {
      instance: () => ({
        boot,
        realm,
        selection() {
          reads++;
          return {};
        },
      }),
    },
  });
  const input = { expectedBoot: boot };
  const pending = client.shell.mapSelection(input);
  boot = "second";
  await assert.rejects(pending, { code: "REPLACED", data: { actualBoot: boot } });
  realm = "game";
  await assert.rejects(client.shell.mapSelection(input), { code: "WRONG_DOCUMENT" });
  assert.equal(reads, 0);
  realm = "shell";
  await assert.rejects(client.shell.mapSelection({ expectedBoot: boot }), { code: "UNAVAILABLE" });
  assert.equal(reads, 1);
});

test("eligibility rechecks the document and refuses missing native bindings", async () => {
  let boot = "first";
  let realm: "shell" | "game" = "shell";
  let reads = 0;
  const client = controller.createClient({
    deps: {
      instance: () => ({
        realm,
        boot,
        selection() {
          reads++;
          return {};
        },
      }),
    },
  });
  const input = { expectedBoot: boot, query: { desiredScript: "draft" } };
  const pending = client.shell.mapEligibility(input);
  boot = "second";
  await assert.rejects(pending, { code: "REPLACED", data: { actualBoot: boot } });
  realm = "game";
  await assert.rejects(client.shell.mapEligibility(input), { code: "WRONG_DOCUMENT" });
  assert.equal(reads, 0);
  realm = "shell";
  await assert.rejects(client.shell.mapEligibility({ ...input, expectedBoot: boot }), {
    code: "UNAVAILABLE",
  });
  assert.equal(reads, 1);
});

test("a setup inspection cannot carry authority across shell boots or realms", async () => {
  let boot = "A";
  let realm: "game" | "shell" = "shell";
  const client = controller.createClient({ deps: { instance: () => ({ boot, realm }) } });
  const setup: Parameters<typeof client.shell.setupInspect>[0]["setup"] = {
    mapScript: "{civ7-controller}/maps/studio-run.js",
    mapSize: "MAPSIZE_STANDARD",
    mapSeed: -456,
    gameSeed: 789,
    playerCount: 6,
    gameOptions: {},
    mapOptions: {},
    playerOptions: [],
  };
  const input = { expectedBoot: boot, requestId: "a", setup };
  const pending = client.shell.setupInspect(input);
  boot = "B";
  await assert.rejects(pending, { code: "REPLACED", data: { actualBoot: boot } });
  await assert.rejects(client.shell.setupInspect({ ...input, expectedBoot: boot }), {
    code: "UNAVAILABLE",
  });
  realm = "game";
  await assert.rejects(client.shell.setupInspect({ ...input, expectedBoot: boot }), {
    code: "WRONG_DOCUMENT",
  });
});
