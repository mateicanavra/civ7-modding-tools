import type { Civ7LocalClient } from "@civ7/local-api/client";
import { expect, test, vi } from "vitest";
import begin from "../../../src/commands/game/begin";
import restart from "../../../src/commands/game/restart";
import { run } from "../../run";

type Begin = Civ7LocalClient["begin"];
const target = { realm: "game", boot: "manual", epoch: 3 } as const;
const expectedTarget = { serverInstanceId: "server", target };
const request = {
  action: "begin",
  requestId: "ready",
  expectedTarget,
} as const satisfies Parameters<Begin["send"]>[0];
const saved = JSON.stringify(request);
const outcome = { requestId: "ready", dispatch: "sent", reason: "begin-dispatched" } as const;

function fixture() {
  const api = {
    prepare: vi.fn<Begin["prepare"]>(async ({ requestId }) => ({ ...request, requestId })),
    send: vi.fn<Begin["send"]>(async () => outcome),
    receipt: vi.fn<Begin["receipt"]>(async () => outcome),
  };
  const connect = vi.fn(async () => ({ begin: api }));
  return { command: begin(connect), connect, api };
}

test("only preparation requests a fresh manual readiness observation", async () => {
  const { command, api } = fixture();
  const result = await run(command, ["--json"]);
  expect(api.prepare).toHaveBeenCalledExactlyOnceWith({ requestId: expect.any(String) });
  const { requestId } = api.prepare.mock.calls[0][0];
  expect(result).toEqual({ status: "prepared", request: { ...request, requestId } });
  expect(api.send).not.toHaveBeenCalled();
  expect(api.receipt).not.toHaveBeenCalled();
});

test("an unavailable or unrelated read cannot supply a Begin request", async () => {
  const { command, api } = fixture();
  api.prepare.mockResolvedValueOnce(null).mockResolvedValueOnce(request);
  for (let i = 0; i < 2; i++) {
    const result = await run(command);
    expect(result).toMatchObject({ status: "unavailable" });
    expect(result).not.toHaveProperty("request");
  }
  expect(api.send).not.toHaveBeenCalled();
});

test.each([
  ["--send", JSON.stringify({ requestId: "restart", expectedTarget })],
  ["--receipt", JSON.stringify({ ...request, action: "start" })],
  [
    "--send",
    JSON.stringify({
      ...request,
      expectedTarget: { ...expectedTarget, target: { ...target, realm: "shell" } },
    }),
  ],
  ["--send", JSON.stringify({ ...request, playerId: 0 })],
  ["--send", saved, "--receipt", saved],
  ["--send", saved, "--force"],
  ["--wait"],
  ["--auto"],
  ["--restart"],
  ["--map-seed", "0"],
])("defaults to no client access for invalid Begin arguments %j", async (...args) => {
  const { command, connect } = fixture();
  await expect(run(command, args)).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test("a Begin request is never valid Restart confirmation", async () => {
  const connect = vi.fn(async () => {
    throw new Error("unexpected connection");
  });
  await expect(run(restart(connect), ["--send", saved])).rejects.toThrow(/result.request/);
  expect(connect).not.toHaveBeenCalled();
});

test("lost Begin responses preserve the exact request and never invoke another action", async () => {
  const { command, api } = fixture();
  api.send.mockRejectedValueOnce(new Error("lost"));
  api.receipt
    .mockResolvedValueOnce({ ...outcome, requestId: "unrelated" })
    .mockResolvedValueOnce(null);
  for (const action of ["send", "receipt", "receipt"])
    expect(await run(command, ["--" + action, saved])).toMatchObject({
      request,
      dispatch: "indeterminate",
    });
  expect(api.prepare).not.toHaveBeenCalled();
  expect(api.send).toHaveBeenCalledExactlyOnceWith(request);
  expect(api.receipt.mock.calls).toEqual([[request], [request]]);
});
