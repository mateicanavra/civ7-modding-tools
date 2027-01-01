import { expect, test } from "bun:test";
import type { OperationsAdapters } from "../../src/client.js";
import { barrier, fixture, save } from "../support/service/fixture.js";

const requestId = "exit";
const target = { realm: "shell" as const, boot: "menu", epoch: 7 };
const expectedTarget = { serverInstanceId: "server", target };
const input = { requestId, action: "exit" as const, expectedTarget };

function setup() {
  const f = fixture();
  const observed: string[] = [];
  const sent: unknown[] = [];
  const adapter: NonNullable<OperationsAdapters["exitToDesktop"]> = {
    async observeShell(id) {
      observed.push(id);
      return { ...target };
    },
    async request(id, pinned) {
      sent.push({ id, pinned });
      return "sent";
    },
  };
  const host = {
    ...f.host,
    target: { game: "game" },
    allowedActors: [...f.host.allowedActors, { actor: "operator", canExit: true }],
    exitToDesktop: adapter,
  };
  const connect = f.boot(host);
  const client = connect("operator");
  return { ...f, host, connect, adapter, observed, sent, client };
}

test("Exit requires separate host authority and a closed shell request, never a player or installation", async () => {
  const { connect, client, observed, sent, calls, disk, adapter } = setup();
  await expect(connect("guest").exit.prepare({ requestId })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  expect(await connect().exit.prepare({ requestId })).toBeNull();
  expect((await connect().exit.send(input)).reason).toBe("permission-denied");
  for (const change of [
    { canExit: true },
    { action: "returnToMenu" },
    { expectedTarget: { ...expectedTarget, target: { ...target, realm: "game" } } },
  ]) {
    await expect(client.exit.send({ ...input, ...change } as typeof input)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  }
  expect(
    (
      await client.exit.send({
        ...input,
        expectedTarget: { ...expectedTarget, serverInstanceId: "previous" },
      })
    ).reason
  ).toBe("target-changed");
  expect(observed).toEqual([]);
  expect(sent).toEqual([]);
  expect(disk.size).toBe(0);
  expect(await client.exit.prepare({ requestId })).toEqual(input);
  adapter.observeShell = async () => null;
  expect(await client.exit.prepare({ requestId })).toBeNull();
  expect(await client.exit.receipt(input)).toBeNull();
  expect(sent).toEqual([]);
  expect(calls).not.toContain("play");
});

test("Exit spends the exact attempt before a lost reply and shares the existing game writer", async () => {
  const { host, boot, client, adapter, disk, observed, sent } = setup();
  const entered = barrier(),
    release = barrier();
  const request = adapter.request;
  adapter.request = async (id, pinned) => {
    await request(id, pinned);
    entered.open();
    await release.wait;
    throw new Error("reply lost");
  };
  const unknown = { requestId, dispatch: "indeterminate", reason: "dispatch-unverified" } as const;
  const submitted = structuredClone(input);
  const running = client.exit.send(submitted);
  await entered.wait;
  try {
    submitted.expectedTarget.target.boot = "later";
    expect(disk.has("exit/" + requestId)).toBe(true);
    expect(await client.exit.receipt(input)).toEqual(unknown);
    expect(await client.exit.send(input)).toEqual(unknown);
    await expect(client.saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await client.exit.send({ ...input, requestId: "other" })).dispatch).toBe(
      "not-dispatched"
    );
  } finally {
    release.open();
  }
  expect(await running).toEqual(unknown);
  const replacement = boot({
    ...host,
    identity: { serverInstanceId: "new", serverStartedAt: "later" },
    allowedActors: [{ actor: "operator" }, { actor: "other", canExit: true }],
  });
  const next = replacement("operator").exit;
  expect(await next.receipt(input)).toEqual(unknown);
  expect(await next.send(input)).toEqual(unknown);
  for (const [caller, changed] of [
    [next, submitted],
    [replacement("other").exit, input],
    [boot({ ...host, target: { game: "elsewhere" } })("operator").exit, input],
  ] as const) {
    expect(await caller.receipt(changed)).toBeNull();
    expect((await caller.send(changed)).reason).toBe("request-conflict");
  }
  expect(observed).toEqual([]);
  expect(sent).toEqual([{ id: requestId, pinned: target }]);
});

test("lost settlement cannot turn a submitted native exit into another dispatch", async () => {
  const { host, boot, client, sent } = setup();
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    if (revision !== null) throw new Error("settlement lost");
    return write(record, revision);
  };
  const sentOnce = await client.exit.send(input);
  expect(sentOnce).toEqual({ requestId, dispatch: "sent", reason: "exit-requested" });
  expect(await client.exit.receipt(input)).toEqual(sentOnce);
  const next = boot(host)("operator").exit;
  expect((await next.send(input)).dispatch).toBe("indeterminate");
  expect(sent).toHaveLength(1);
});
