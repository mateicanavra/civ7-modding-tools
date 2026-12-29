import { expect, test, vi } from "vitest";
import autoplay from "../../../src/commands/game/autoplay";
import { run } from "../../run";

const decisionAfter = { requestId: "earlier-start", revision: "opaque/2" };
const review = JSON.stringify(decisionAfter);

const fixture = () => {
  const result = {
    status: "uncertain",
    dispatch: "indeterminate",
    noRepeat: true,
    reason: "No confirmation",
    next: "reconcile",
    configuration: "unknown",
  } as const;
  const reply = async ({ requestId }: { requestId: string }) => ({ ...result, requestId });
  const methods = {
    status: vi.fn(reply),
    start: vi.fn(reply),
    startReceipt: vi.fn(async () => ({ receipt: null, decisionAfter: null })),
    stop: vi.fn(reply),
    configure: vi.fn(reply),
  };
  const connect = vi.fn(async () => ({ autoplay: methods }));
  return { command: autoplay(connect), methods, connect, result };
};

test.each([
  ["--turns", "2"],
  ["--action", "start", "--turns", "51"],
  ["--action", "configure", "--observe-as-player", "-1"],
  ["--action", "stop", "--no-pause"],
  ["--action", "stop", "--turns", "1"],
  ["--action", "status", "--return-as-player", "0"],
  ["--action", "start-receipt", "--observe-as-player", "0"],
  ["--action", "start-receipt", "--return-as-player", "0"],
  ["--action", "start-receipt", "--turns", "1"],
  ["--action", "start-receipt", "--no-pause"],
  ["--action", "start-receipt", "--request-id", "x".repeat(129)],
  ["--request-id", "id"],
  ["--action", "start", "--request-id", "id"],
  ["--action", "status", "--request-id", "id"],
  ["--new-decision-after", review],
  ["--action", "configure", "--new-decision-after", review],
  ["--action", "start-receipt", "--new-decision-after", review],
  ["--action", "stop", "--new-decision-after", review],
  ["--action", "status", "--new-decision-after", review],
  ["--action", "start", "--host", "127.0.0.1"],
  ["--action", "start", "--port", "1000"],
  ["--action", "stop", "--timeout-ms", "100"],
])("refuses unsupported settings before connecting: %s %s", async (...args) => {
  const { command, connect } = fixture();
  await expect(run(command, args)).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test.each([
  "{",
  "null",
  "[]",
  '{"requestId":"a"}',
  '{"revision":"r"}',
  '{"requestId":"","revision":"r"}',
  '{"requestId":42,"revision":"r"}',
  '{"requestId":"a","revision":""}',
  '{"requestId":"a","revision":1}',
  JSON.stringify({ ...decisionAfter, requestId: "x".repeat(129) }),
  JSON.stringify({ ...decisionAfter, actor: "unexpected" }),
])("refuses a malformed review before connecting: %s", async (invalid) => {
  const { command, connect } = fixture();
  await expect(
    run(command, ["--action", "start", "--new-decision-after", invalid])
  ).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});

test("a receipt lookup selects the current or exact start without a generated ID", async () => {
  const { command, methods } = fixture();
  const args = ["--action", "start-receipt"];
  expect(await run(command, args)).toEqual({ receipt: null, decisionAfter: null });
  const requestId = "𐀀".repeat(128); // The service counts Unicode code points.
  await run(command, [...args, "--request-id", requestId]);
  expect(methods.startReceipt.mock.calls).toEqual([[{}], [{ requestId }]]);
  expect(methods.start).not.toHaveBeenCalled();
  expect(methods.status).not.toHaveBeenCalled();
});

test("a failed receipt lookup reports a read failure without a new start ID", async () => {
  const { command, methods } = fixture();
  methods.startReceipt.mockRejectedValueOnce(new Error("credential fixture"));
  const response = await run(command, ["--action", "start-receipt"]);
  expect(response).toEqual({ source: "cli", status: "failed", reason: expect.any(String) });
  expect(JSON.stringify(response)).not.toContain("credential fixture");
  expect(methods.startReceipt).toHaveBeenCalledTimes(1);
  expect(methods.start).not.toHaveBeenCalled();
});

test("a reviewed start sends the exact pair and explicit settings once with a new ID", async () => {
  const { command, methods } = fixture();
  await run(command, [
    "--action",
    "start",
    "--new-decision-after",
    review,
    "--no-pause",
    "--turns",
    "1",
    "--return-as-player",
    "0",
  ]);
  expect(methods.start.mock.calls).toEqual([
    [
      {
        requestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        newDecisionAfter: decisionAfter,
        pause: false,
        turns: 1,
        returnAsPlayer: 0,
      },
    ],
  ]);
  expect(methods.startReceipt).not.toHaveBeenCalled();
});

test("defaults to a status read without caller-selected authority", async () => {
  const { command, methods } = fixture();
  await run(command);
  expect(methods.status).toHaveBeenCalledWith({ requestId: expect.any(String) });
  expect(methods.start).not.toHaveBeenCalled();
});
test.each(["start", "configure"] as const)(
  "forwards %s options exactly once and retains uncertainty",
  async (action) => {
    const { command, methods, result, connect } = fixture();
    const response = await run(command, [
      "--action",
      action,
      "--turns",
      "2",
      "--observe-as-player",
      "0",
      "--no-pause",
    ]);
    expect(methods[action]).toHaveBeenCalledWith({
      requestId: expect.any(String),
      observeAsPlayer: 0,
      pause: false,
      turns: 2,
    });
    expect(methods[action]).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(response).toEqual({ ...result, requestId: methods[action].mock.calls[0][0].requestId });
  }
);

test.each(["configure", "start", "stop", "status"] as const)(
  "does not attribute a different request's reply to %s",
  async (action) => {
    const { command, methods, result } = fixture();
    methods[action].mockResolvedValueOnce({ ...result, requestId: "unrelated" });
    const reply = await run(command, ["--action", action]);
    expect(methods[action]).toHaveBeenCalledTimes(1);
    expect(reply).toMatchObject({
      source: "cli",
      requestId: methods[action].mock.calls[0][0].requestId,
      ...(action === "status"
        ? { status: "failed" }
        : { status: "uncertain", dispatch: "indeterminate", noRepeat: true }),
    });
    expect(JSON.stringify(reply)).not.toContain("unrelated");
  }
);

test("stop sends only player selection", async () => {
  const { command, methods } = fixture();
  await run(command, ["--action", "stop", "--return-as-player", "0"]);
  expect(methods.stop).toHaveBeenCalledWith({ requestId: expect.any(String), returnAsPlayer: 0 });
});

test("stop leaves the return player to Play when no selection was supplied", async () => {
  const { command, methods } = fixture();
  await run(command, ["--action", "stop"]);
  expect(methods.stop.mock.calls).toEqual([[{ requestId: expect.any(String) }]]);
  expect(methods.startReceipt).not.toHaveBeenCalled();
});

test("configuration failure is distinct from an unacknowledged write", async () => {
  const command = autoplay(() => {
    throw new Error("credential fixture");
  });
  const response = await run(command, ["--action", "start"]);
  expect(response).toMatchObject({ status: "not-dispatched", source: "cli" });
  expect(JSON.stringify(response)).not.toContain("credential fixture");
});

test("a transport failure after a possible write forbids a blind retry", async () => {
  const { command, methods } = fixture();
  methods.stop.mockRejectedValueOnce(new Error("credential fixture"));
  const response = await run(command, ["--action", "stop"]);
  expect(response).toMatchObject({
    requestId: expect.any(String),
    status: "uncertain",
    source: "cli",
    dispatch: "indeterminate",
    noRepeat: true,
  });
  expect(JSON.stringify(response)).not.toContain("credential fixture");
  expect(methods.stop).toHaveBeenCalledTimes(1);
  expect(methods.status).not.toHaveBeenCalled();
});
