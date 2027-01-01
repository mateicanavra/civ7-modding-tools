import type { Civ7LocalClient } from "@civ7/local-api/client";
import { expect, test, vi } from "vitest";
import returnToMenu from "../../../src/commands/game/return-to-menu";
import { run } from "../../run";

type Menu = Civ7LocalClient["returnToMenu"];
const target = { realm: "game", boot: "active", epoch: 3 } as const;
const expectedTarget = { serverInstanceId: "server", target, playerId: 0, turn: 7 };
const request = {
  action: "returnToMenu",
  requestId: "prepared",
  expectedTarget,
} as const satisfies Parameters<Menu["send"]>[0];
const saved = JSON.stringify(request);
const confirm = "--discard-unsaved-progress";
const outcome = { requestId: request.requestId, dispatch: "sent", reason: "dispatched" } as const;

function fixture() {
  const api = {
    prepare: vi.fn<Menu["prepare"]>(async ({ requestId }) => ({ ...request, requestId })),
    send: vi.fn<Menu["send"]>(async () => outcome),
    receipt: vi.fn<Menu["receipt"]>(async () => outcome),
  };
  const connect = vi.fn(async () => ({ returnToMenu: api }));
  return { command: returnToMenu(connect), connect, api };
}

test("preparation binds the document, participant and turn without leaving", async () => {
  const { command, api } = fixture();
  const result = await run(command, ["--json"]);
  expect(api.prepare).toHaveBeenCalledExactlyOnceWith({ requestId: expect.any(String) });
  const { requestId } = api.prepare.mock.calls[0][0];
  expect(result).toEqual({ status: "prepared", request: { ...request, requestId } });
  expect(api.send).not.toHaveBeenCalled();
  expect(api.receipt).not.toHaveBeenCalled();
});

test("an absent, unrelated or malformed observation grants no request", async () => {
  const { command, api } = fixture();
  api.prepare
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(request)
    .mockImplementationOnce(async ({ requestId }) => ({
      ...request,
      requestId,
      expectedTarget: { ...expectedTarget, turn: -1 },
    }));
  for (let i = 0; i < 3; i++) {
    const result = await run(command);
    expect(result).toMatchObject({ status: "unavailable" });
    expect(result).not.toHaveProperty("request");
  }
  expect(api.send).not.toHaveBeenCalled();
});

test.each([
  [confirm],
  ["--send", saved],
  ["--send", saved, confirm + "=false"],
  ["--send", saved, "--force"],
  ["--receipt", saved, confirm],
  ["--send", saved, confirm, "--receipt", saved],
  ["--send", JSON.stringify({ ...request, action: "begin" }), confirm],
  ["--receipt", JSON.stringify({ ...request, action: "start" })],
  [
    "--send",
    JSON.stringify({
      requestId: "restart",
      expectedTarget: { serverInstanceId: "server", target },
    }),
    confirm,
  ],
  ["--send", saved, confirm, "--start"],
  ["--quit"],
])("rejects ambiguous or unrelated arguments before connecting %j", async (...args) => {
  const { command, connect } = fixture();
  await expect(run(command, args)).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test.each([
  { playerId: undefined },
  { playerId: -1 },
  { playerId: 1025 },
  { turn: undefined },
  { turn: 1.5 },
  { turn: -1 },
  { turn: 2147483648 },
  { serverInstanceId: "" },
  { target: { ...target, realm: "shell" } },
  { target: { ...target, epoch: 0 } },
  { force: true },
])("rejects an invalid saved target %j", async (patch) => {
  const { command, connect } = fixture();
  const invalid = JSON.stringify({ ...request, expectedTarget: { ...expectedTarget, ...patch } });
  await expect(run(command, ["--send", invalid, confirm])).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test("a changed turn is a refusal, never permission to refresh the confirmation", async () => {
  const { command, api } = fixture();
  api.send.mockResolvedValueOnce({
    ...outcome,
    dispatch: "not-dispatched",
    reason: "turn-changed",
  });
  expect(await run(command, ["--send", saved, confirm])).toEqual({
    request,
    dispatch: "not-dispatched",
    reason: "turn-changed",
  });
  expect(api.send).toHaveBeenCalledExactlyOnceWith(request);
  expect(api.prepare).not.toHaveBeenCalled();
  expect(api.receipt).not.toHaveBeenCalled();
});

test("lost or unmatched replies preserve uncertainty without another send", async () => {
  const { command, api } = fixture();
  api.send.mockRejectedValueOnce(new Error("lost"));
  api.receipt
    .mockResolvedValueOnce({ ...outcome, requestId: "unrelated" })
    .mockResolvedValueOnce(null);
  for (const args of [
    ["--send", saved, confirm],
    ["--receipt", saved],
    ["--receipt", saved],
  ])
    expect(await run(command, args)).toMatchObject({ request, dispatch: "indeterminate" });
  expect(api.prepare).not.toHaveBeenCalled();
  expect(api.send).toHaveBeenCalledExactlyOnceWith(request);
  expect(api.receipt.mock.calls).toEqual([[request], [request]]);
});
