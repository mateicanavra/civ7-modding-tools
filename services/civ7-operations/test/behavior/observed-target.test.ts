import { expect, test } from "bun:test";
import type { Client } from "../../src/client.js";
import { barrier, fixture } from "../support/service/fixture.js";

type ObservedTarget = NonNullable<Parameters<Client["autoplay"]["start"]>[0]["expectedTarget"]>;
const live: ObservedTarget = {
  serverInstanceId: "server",
  target: { realm: "game", boot: "instance", epoch: 1 },
};
const stale: ObservedTarget[] = [
  { ...live, serverInstanceId: "old" },
  { ...live, target: { ...live.target, realm: "shell" } },
  { ...live, target: { ...live.target, boot: "different" } },
  { ...live, target: { ...live.target, epoch: 2 } },
];

test("every autoplay write refuses a stale observation before recording or dispatching", async () => {
  const { client, disk, calls } = fixture();
  await expect(
    client.autoplay.start({
      requestId: "invalid",
      expectedTarget: { ...live, target: { ...live.target, epoch: -1 } },
    })
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  for (const expectedTarget of stale) {
    for (const action of ["start", "configure", "stop"] as const) {
      const requestId = "stale-" + action;
      expect(await client.autoplay[action]({ requestId, expectedTarget })).toMatchObject({
        requestId,
        status: "refused",
        reason: "target-changed",
        dispatch: "not-dispatched",
      });
    }
  }
  expect(disk.size).toBe(0);
  expect(calls).not.toContain("activate");
  expect(calls).not.toContain("event");
  expect(calls.filter((c) => c === "release")).toHaveLength(12);
});

test("the reviewed target participates in replay but a mismatch never consumes the review", async () => {
  const { host, client, boot, calls, disk } = fixture();
  const input = { requestId: "first", turns: 1, expectedTarget: live };
  const first = await client.autoplay.start(input);
  expect(first).toMatchObject({ status: "uncertain", dispatch: "indeterminate" });
  const peer = boot({ ...host, identity: { ...host.identity, serverInstanceId: "replacement" } })();
  const current = { ...live, serverInstanceId: "replacement" };
  const review = await peer.autoplay.startReceipt({});
  if (!review.decisionAfter) throw new Error("Missing review");
  expect(await peer.autoplay.start(input)).toEqual(first);
  expect(await peer.autoplay.start({ ...input, expectedTarget: current })).toMatchObject({
    status: "refused",
    reason: "request-conflict",
  });
  const next = { ...input, requestId: "next", newDecisionAfter: review.decisionAfter };
  expect(await peer.autoplay.start(next)).toMatchObject({
    status: "refused",
    reason: "target-changed",
  });
  expect(await peer.autoplay.startReceipt({})).toEqual(review);
  expect(disk.size).toBe(1);
  expect(await peer.autoplay.start({ ...next, expectedTarget: current })).toMatchObject({
    status: "uncertain",
    dispatch: "indeterminate",
  });
  expect(calls.filter((c) => c === "activate")).toHaveLength(2);
});

test("a caller cannot replace the reviewed game while the trusted observation is pending", async () => {
  const { host, boot, calls, disk } = fixture();
  const checking = barrier(),
    resume = barrier();
  const client = boot({
    ...host,
    async playContext(actor) {
      checking.open();
      await resume.wait;
      return host.playContext(actor);
    },
  })();
  const expectedTarget = { ...live, target: { ...live.target, boot: "old" } };
  const result = client.autoplay.start({ requestId: "pending", expectedTarget });
  await checking.wait;
  expectedTarget.target.boot = live.target.boot;
  resume.open();
  expect(await result).toMatchObject({
    status: "refused",
    reason: "target-changed",
    dispatch: "not-dispatched",
  });
  expect(disk.size).toBe(0);
  expect(calls).not.toContain("activate");
});
