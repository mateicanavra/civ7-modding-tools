import { expect, test, vi } from "vitest";
import restart from "../../../src/commands/game/restart";
import { run } from "../../run";

const target = { realm: "game", boot: "document", epoch: 2 } as const;
const expectedTarget = { serverInstanceId: "daemon", target };
const request = { requestId: "chosen", expectedTarget };
const saved = JSON.stringify(request);
const sent = { requestId: request.requestId, dispatch: "sent", reason: "dispatched" } as const;

function fixture() {
  const api = {
    target: vi.fn(async () => expectedTarget),
    send: vi.fn(async () => sent),
    receipt: vi.fn(async () => sent),
  };
  const connect = vi.fn(async () => ({ restart: api }));
  return { api, connect, command: restart(connect) };
}

test("preparing binds one new request to the observed daemon and document without sending", async () => {
  const { command, api } = fixture();
  expect(await run(command)).toEqual({
    status: "prepared",
    request: { requestId: expect.any(String), expectedTarget },
  });
  expect(api.target).toHaveBeenCalledExactlyOnceWith({});
  expect(api.send).not.toHaveBeenCalled();
  expect(api.receipt).not.toHaveBeenCalled();
});

test.each([
  ["--send"],
  ["--send", saved, "--receipt", saved],
  ["--send", saved, "--send", saved],
  ["--send", saved, "--begin"],
  ["--send", saved, "--wait"],
  ["--send", saved, "--map-seed", "7"],
  ["--send", saved, "--game-seed", "7"],
  ["--send", saved, "--player-id", "7"],
  ["--send", saved, "--force"],
  ["--send", saved, "--host", "localhost"],
  ["--request-id", "new"],
  ["--receipt", "{}"],
])("rejects incompatible arguments before connecting %j", async (...args) => {
  const { command, connect } = fixture();
  await expect(run(command, args)).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test.each([
  "null",
  "{",
  JSON.stringify({ ...request, requestId: "" }),
  JSON.stringify({ ...request, requestId: "a".repeat(129) }),
  JSON.stringify({ ...request, extra: true }),
  JSON.stringify({ ...request, expectedTarget: target }),
  JSON.stringify({ ...request, expectedTarget: { ...expectedTarget, serverInstanceId: "" } }),
  ...[
    { epoch: 0 },
    { epoch: 0.5 },
    { epoch: 2 ** 53 },
    { realm: "shell" },
    { boot: "" },
    { seed: 1 },
  ].map((patch) =>
    JSON.stringify({
      ...request,
      expectedTarget: { ...expectedTarget, target: { ...target, ...patch } },
    })
  ),
])("rejects incomplete or widened request %s", async (invalid) => {
  const { command, connect } = fixture();
  await expect(run(command, ["--send", invalid])).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test.each(["send", "receipt"] as const)("uses only the saved request for %s", async (action) => {
  const { command, api } = fixture();
  expect(await run(command, ["--" + action, saved])).toEqual({
    request,
    dispatch: "sent",
    reason: "dispatched",
  });
  expect(api[action]).toHaveBeenCalledExactlyOnceWith(request);
  expect(api[action === "send" ? "receipt" : "send"]).not.toHaveBeenCalled();
  expect(api.target).not.toHaveBeenCalled();
});

test.each(["send", "receipt"] as const)(
  "lost %s replies preserve the request without retry",
  async (action) => {
    const { command, api } = fixture();
    api[action].mockRejectedValueOnce(new Error("private transport detail"));
    const result = await run(command, ["--" + action, saved]);
    expect(result).toMatchObject({ request, dispatch: "indeterminate" });
    expect(JSON.stringify(result)).not.toContain("private");
    expect(api[action]).toHaveBeenCalledExactlyOnceWith(request);
    expect(api.target).not.toHaveBeenCalled();
    expect(api[action === "send" ? "receipt" : "send"]).not.toHaveBeenCalled();
  }
);
