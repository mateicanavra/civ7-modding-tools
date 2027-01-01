import { expect, test } from "bun:test";
import { Effect } from "effect";
import { barrier, fixture, save } from "../support/service/fixture.js";

test("only a separately granted waiting participant can authorize Begin", async () => {
  const { client, host, boot } = fixture();
  const requestId = "manual";
  expect(await client.session.prepareBegin({ requestId })).toBeNull();
  const target = { realm: "game" as const, boot: "waiting", epoch: 2 };
  const input = {
    requestId,
    action: "begin" as const,
    expectedTarget: { serverInstanceId: "server", target },
  };
  const limited = boot({
    ...host,
    async observePlayer() {
      return { playerId: 1, target };
    },
  })();
  expect((await limited.session.sendBegin(input)).reason).toBe("permission-denied");
});

test("lost Begin settlement is spent after daemon replacement without any file claim", async () => {
  const { host, boot, calls, play } = fixture();
  const requestId = "lost";
  const target = { realm: "game" as const, boot: "waiting", epoch: 2 };
  const client = boot({
    ...host,
    allowedActors: [{ actor: "editor", playPermissions: ["read", "begin"] }],
    observePlayer: async (action) => {
      expect(action).toEqual({ action: "begin", requestId });
      return { playerId: 1, target };
    },
  })();
  const input = await client.session.prepareBegin({ requestId });
  if (!input) throw new Error("Missing Begin request");
  const enter = barrier(),
    resume = barrier();
  let sends = 0;
  const write = host.records.write;
  host.records.write = async (record, revision) => {
    if (revision !== null) throw new Error("lost");
    return write(record, revision);
  };
  Object.assign(play, {
    withInvocation: ({ invocation }: { invocation: unknown }) => ({
      session: {
        begin: () =>
          Effect.promise(async () => {
            sends++;
            enter.open();
            expect(invocation).toEqual({
              actor: "editor",
              playerId: 1,
              target,
              permissions: ["read", "begin"],
            });
            await resume.wait;
            return { requestId, dispatch: "sent", reason: "begin-dispatched" };
          }),
      },
    }),
  });
  const result = client.session.sendBegin(input);
  await enter.wait;
  try {
    expect((await client.session.beginReceipt(input))?.dispatch).toBe("indeterminate");
    await expect(client.saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
  } finally {
    resume.open();
  }
  expect((await result).dispatch).toBe("sent");
  const next = boot({
    ...host,
    target: { game: host.target.game },
    identity: { serverInstanceId: "new", serverStartedAt: "later" },
  })();
  expect((await next.session.beginReceipt(input))?.dispatch).toBe("indeterminate");
  expect((await next.session.sendBegin(input)).dispatch).toBe("indeterminate");
  expect(sends).toBe(1);
  expect(calls.filter((x) => x === "acquire")).toHaveLength(1);
});
