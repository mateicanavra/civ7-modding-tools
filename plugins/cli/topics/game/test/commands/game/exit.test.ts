import type { Civ7LocalClient } from "@civ7/local-api/client";
import { expect, test, vi } from "vitest";
import exit from "../../../src/commands/game/exit";
import { run } from "../../run";

type Exit = Civ7LocalClient["exit"];
const target = { realm: "shell", boot: "menu", epoch: 2 } as const;
const expectedTarget = { serverInstanceId: "daemon", target };
const request = {
  action: "exit",
  requestId: "saved",
  expectedTarget,
} as const satisfies Parameters<Exit["send"]>[0];
const saved = JSON.stringify(request);

function fixture() {
  const api = {
    prepare: vi.fn<Exit["prepare"]>(async ({ requestId }) => ({ ...request, requestId })),
    send: vi.fn<Exit["send"]>(),
    receipt: vi.fn<Exit["receipt"]>(),
  };
  const connect = vi.fn(async () => ({ exit: api }));
  return { command: exit(connect), connect, api };
}

test("Exit prepares one fresh shell target and never treats it as permission to send", async () => {
  const { command, api } = fixture();
  const result = await run(command, ["--json"]);
  expect(api.prepare).toHaveBeenCalledExactlyOnceWith({ requestId: expect.any(String) });
  const [{ requestId }] = api.prepare.mock.calls[0];
  expect(result).toEqual({ status: "prepared", request: { ...request, requestId } });
  api.prepare.mockResolvedValueOnce(null).mockResolvedValueOnce(request);
  for (let i = 0; i < 2; i++) expect(await run(command)).toMatchObject({ status: "unavailable" });
  expect(api.send).not.toHaveBeenCalled();
  expect(api.receipt).not.toHaveBeenCalled();
});

test.each([
  ["--force"],
  ["--now", "--send", saved],
  ["--now", "--receipt", saved],
  ["--send", saved, "--receipt", saved],
  ["--send", JSON.stringify({ ...request, action: "start" })],
  [
    "--send",
    JSON.stringify({
      ...request,
      expectedTarget: { ...expectedTarget, target: { ...target, realm: "game" } },
    }),
  ],
  ["--receipt", JSON.stringify({ ...request, actor: "user" })],
])("invalid Exit input refuses before connecting (%s)", async (...args) => {
  const { command, connect } = fixture();
  await expect(run(command, args)).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test("Exit preserves refusal and leaves an absent or unrelated receipt unresolved", async () => {
  const { command, api } = fixture();
  const refused = { dispatch: "not-dispatched", reason: "unavailable" } as const;
  api.send.mockResolvedValueOnce({ ...refused, requestId: request.requestId });
  expect(await run(command, ["--send", saved])).toEqual({ request, ...refused });
  api.receipt.mockResolvedValueOnce(null).mockResolvedValueOnce({
    requestId: "another",
    dispatch: "sent",
    reason: "exit-requested",
  });
  for (let i = 0; i < 2; i++) {
    expect(await run(command, ["--receipt", saved])).toMatchObject({
      request,
      dispatch: "indeterminate",
    });
  }
  expect(api.prepare).not.toHaveBeenCalled();
  expect(api.send).toHaveBeenCalledExactlyOnceWith(request);
  expect(api.receipt).toHaveBeenCalledTimes(2);
});

test("a disconnected CLI rules out a new Exit but cannot resolve an earlier send", async () => {
  const command = exit(async () => {
    throw new Error("private");
  });
  expect(await run(command, ["--send", saved])).toMatchObject({
    request,
    dispatch: "not-dispatched",
  });
  expect(await run(command, ["--receipt", saved])).toMatchObject({
    request,
    dispatch: "indeterminate",
  });
});

test("--now does not send an unavailable or unrelated preparation", async () => {
  const { command, api } = fixture();
  api.prepare.mockResolvedValueOnce(null).mockResolvedValueOnce(request);
  for (let i = 0; i < 2; i++) {
    expect(await run(command, ["--now"])).toMatchObject({ status: "unavailable" });
  }
  expect(api.send).not.toHaveBeenCalled();
});

test.each(["lost", "unrelated", "refused"] as const)(
  "--now keeps one request and never retries a %s response",
  async (mode) => {
    const { command, api, connect } = fixture();
    api.send.mockImplementationOnce(async ({ requestId }) => {
      if (mode === "lost") throw new Error("reply lost");
      if (mode === "unrelated")
        return { requestId: "other", dispatch: "sent", reason: "exit-requested" };
      return { requestId, dispatch: "not-dispatched", reason: "target-changed" };
    });
    const result = await run(command, ["--now", "--json"]);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(api.prepare).toHaveBeenCalledTimes(1);
    const [{ requestId }] = api.prepare.mock.calls[0];
    const exact = { ...request, requestId };
    expect(api.send).toHaveBeenCalledExactlyOnceWith(exact);
    expect(api.receipt).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      request: exact,
      dispatch: mode === "refused" ? "not-dispatched" : "indeterminate",
    });
  }
);
