import type { Civ7LocalClient } from "@civ7/local-api/client";
import { expect, test, vi } from "vitest";
import start from "../../../src/commands/game/start";
import { run } from "../../run";

type Start = Civ7LocalClient["start"];
const input = {
  modId: "another_map-1",
  mapSize: "MAPSIZE_SMALL",
  mapSeed: -2147483648,
  gameSeed: 0,
};
const argv = [
  "--mod-id",
  input.modId,
  "--size",
  input.mapSize,
  "--map-seed",
  String(input.mapSeed),
  "--game-seed",
  "0",
];
const request = {
  ...input,
  requestId: "saved",
  action: "start",
  inventoryDigest: "ab".repeat(32),
  expectedTarget: {
    mapScript: "{another_map-1}/maps/island.js",
    serverInstanceId: "server",
    target: { realm: "shell", boot: "menu", epoch: 4 },
  },
} as const satisfies Parameters<Start["send"]>[0];
const saved = JSON.stringify(request);

function fixture() {
  const outcome = {
    requestId: "saved",
    setupWrites: "observed",
    host: "returned-true",
    reason: "host",
  } as const;
  const api = {
    prepare: vi.fn<Start["prepare"]>(async ({ requestId }) => ({ ...request, requestId })),
    send: vi.fn<Start["send"]>(async () => outcome),
    receipt: vi.fn<Start["receipt"]>(async () => outcome),
  };
  const connect = vi.fn(async () => ({ start: api }));
  return { command: start(connect), connect, api };
}

test("preparation binds all settings to one shell observation without requesting Host", async () => {
  const { command, api } = fixture();
  const result = await run(command, argv);
  expect(api.prepare).toHaveBeenCalledExactlyOnceWith({ requestId: expect.any(String), ...input });
  const { requestId } = api.prepare.mock.calls[0][0];
  expect(result).toEqual({ status: "prepared", request: { ...request, requestId } });
  expect(api.send).not.toHaveBeenCalled();
  expect(api.receipt).not.toHaveBeenCalled();
});

const refusal = { kind: "refused", reason: "size-defaults" } as const;

test.each(["size-defaults", "shell-unavailable"])(
  "a matched shell refusal reports %s without preparing a request",
  async (reason) => {
    const { command, api } = fixture();
    api.prepare.mockImplementationOnce(async ({ requestId }) => ({
      kind: "refused" as const,
      requestId,
      reason,
    }));
    expect(await run(command, [...argv, "--json"])).toEqual({ status: "unavailable", reason });
    expect(api.prepare).toHaveBeenCalledTimes(1);
    expect(api.send).not.toHaveBeenCalled();
    expect(api.receipt).not.toHaveBeenCalled();
  }
);

test.each([
  { requestId: "another" },
  { reason: "bad\noutput" },
  { reason: "x".repeat(65) },
  { action: "start" },
])("never attributes an unrelated or malformed refusal %j", async (patch) => {
  const { command, api } = fixture();
  api.prepare.mockImplementationOnce(async ({ requestId }) => ({
    ...refusal,
    requestId,
    ...patch,
  }));
  expect(await run(command, argv)).toEqual({
    status: "unavailable",
    reason: "No verified Start target.",
  });
  expect(api.send).not.toHaveBeenCalled();
});

test.each([
  [],
  argv.slice(2),
  argv.slice(0, -2),
  [...argv.slice(0, 4), ...argv.slice(6)],
  [argv[0], argv[1], ...argv.slice(4)],
  ["--mod-id", "../map", ...argv.slice(2)],
  ["--mod-id", "_map", ...argv.slice(2)],
  ["--mod-id", "CIV7-Controller", ...argv.slice(2)],
  ["--mod-id", "mod-swooper-studio-run", ...argv.slice(2)],
  [...argv.slice(0, 3), "large", ...argv.slice(4)],
  [...argv.slice(0, 5), "-2147483649", ...argv.slice(6)],
  [...argv.slice(0, -1), "2147483648"],
  [...argv.slice(0, -1), "1e3"],
  [...argv, "--map-id", "maps/island.js"],
  [...argv, "--map-id", "../island"],
  [...argv, "--map-id", "a".repeat(97)],
  [...argv, "--map-id", "Island"],
  ["--map-id", "island", "--send", saved],
  [...argv, "--map-script", "any.js"],
  [...argv, "--players", "10"],
  [...argv, "--begin"],
  [...argv, "--send", saved],
  ["--game-seed", "0", "--receipt", saved],
  ["--send", saved, "--receipt", saved],
  ["--send", JSON.stringify({ ...refusal, requestId: "saved" })],
])("rejects partial, invalid or mixed input before contacting the daemon %j", async (...args) => {
  const { command, connect } = fixture();
  await expect(run(command, args)).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test.each([
  { action: "begin" },
  { inventoryDigest: "old" },
  { mapScript: "override.js" },
  { mapId: "different" },
  { expectedTarget: { ...request.expectedTarget, mapScript: "{another_map-1}/../island.js" } },
  { expectedTarget: { ...request.expectedTarget, mapScript: "{unrelated}/maps/island.js" } },
  { modId: "mod-swooper-studio-run" },
  { modId: "a/b" },
  { modId: "civ7-controller" },
  { gameSeed: 2147483648 },
  { mapSeed: 0.5 },
  { mapSize: "SMALL" },
  {
    expectedTarget: {
      ...request.expectedTarget,
      target: { ...request.expectedTarget.target, realm: "game" },
    },
  },
])("rejects an invalid saved selection %j", async (patch) => {
  const { command, connect } = fixture();
  await expect(
    run(command, ["--send", JSON.stringify({ ...request, ...patch })])
  ).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test.each([
  { requestId: "different" },
  { mapId: "island" },
  { modId: "other" },
  { mapSize: "MAPSIZE_LARGE" },
  { mapSeed: 0 },
  { gameSeed: -1 },
])("never offers a mismatched prepared request %j", async (patch) => {
  const { command, api } = fixture();
  api.prepare.mockImplementationOnce(async ({ requestId }) => ({
    ...request,
    requestId,
    ...patch,
  }));
  const result = await run(command, argv);
  expect(result).toMatchObject({ status: "unavailable" });
  expect(result).not.toHaveProperty("request");
  expect(api.send).not.toHaveBeenCalled();
});

test.each(["send", "receipt"] as const)(
  "missing %s evidence cannot rule out setup or Host",
  async (action) => {
    const { command, api } = fixture();
    if (action === "send") api.send.mockRejectedValueOnce(new Error("lost"));
    else api.receipt.mockResolvedValueOnce(null);
    expect(await run(command, ["--" + action, saved])).toMatchObject({
      request,
      host: "unknown",
      setupWrites: "possible",
    });
    expect(api[action]).toHaveBeenCalledExactlyOnceWith(request);
    expect(api[action === "send" ? "receipt" : "send"]).not.toHaveBeenCalled();
    expect(api.prepare).not.toHaveBeenCalled();
  }
);

test("requires the exact selected map ID and registered file on the preparation reply", async () => {
  const { command, api } = fixture();
  const args = [...argv, "--map-id", "island"];
  api.prepare.mockImplementationOnce(async ({ requestId }) => ({
    ...request,
    requestId,
    mapId: "island",
  }));
  const result = await run(command, args);
  expect(api.prepare).toHaveBeenCalledExactlyOnceWith({
    ...input,
    mapId: "island",
    requestId: expect.any(String),
  });
  expect(result).toMatchObject({
    status: "prepared",
    request: { mapId: "island", expectedTarget: request.expectedTarget },
  });
  expect(await run(command, args)).toMatchObject({ status: "unavailable" });
  api.prepare.mockImplementationOnce(async ({ requestId }) => ({
    ...request,
    requestId,
    mapId: "island",
    expectedTarget: { ...request.expectedTarget, mapScript: "{another_map-1}/maps/desert.js" },
  }));
  const mismatch = await run(command, args);
  expect(mismatch).not.toHaveProperty("request");
  expect(api.send).not.toHaveBeenCalled();
});
