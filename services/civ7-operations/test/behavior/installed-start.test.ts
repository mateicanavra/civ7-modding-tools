import { expect, test } from "bun:test";
import { Fiber } from "effect";
import type { OperationsAdapters } from "../../src/client.js";
import { barrier, fixture, save } from "../support/service/fixture.js";

const selection = {
  requestId: "named",
  modId: "other-map",
  mapSize: "MAPSIZE_LARGE",
  mapSeed: -1486618096,
  gameSeed: 2147483647,
};
const map = {
  modId: selection.modId,
  inventoryDigest: "c".repeat(64),
  mapScript: "{other-map}/actual.js",
};
const target = { realm: "shell" as const, boot: "original", epoch: 2 };

async function installed() {
  const { host, boot, calls, disk } = fixture();
  const enter = barrier(),
    resume = barrier();
  const acquire = host.ownership.tryAcquire;
  let current = map;
  host.ownership.tryAcquire = async (...args) => {
    const lease = await acquire(...args);
    if (!lease.acquired || !lease.tryBindInstallation) return lease;
    const bind = lease.tryBindInstallation;
    return {
      ...lease,
      tryBindInstallation() {
        const claim = bind();
        return (
          claim && {
            ...claim,
            readInstalledMap: async () => current,
            async release() {
              calls.push("install-release");
              await claim.release();
            },
          }
        );
      },
    };
  };
  const attempts: boolean[] = [];
  const adapters: OperationsAdapters = {
    ...host,
    installedStart: {
      forAttempt() {
        attempts.push(Fiber.getCurrent() !== undefined);
        return {
          read: async () => current,
          prepare: async () => target,
          async bind(_input, script, verify) {
            expect(script).toBe(map.mapScript);
            return {
              async apply() {
                calls.push("setup");
                enter.open();
                await resume.wait;
                return { setupWrites: "observed", ready: true };
              },
              async hostStart() {
                if (!(await verify())) return "withheld";
                calls.push("host");
                return "returned-true";
              },
            };
          },
        };
      },
    },
  };
  const client = boot(adapters)();
  const input = await client.start.prepare(selection);
  if (!input || !("action" in input)) throw new Error("Missing preparation");
  return {
    adapters,
    attempts,
    boot,
    calls,
    disk,
    enter,
    resume,
    input,
    client,
    drift() {
      current = { ...map, inventoryDigest: "d".repeat(64) };
    },
  };
}
test("Start preparation returns a verified refusal without granting a request or claiming a writer", async () => {
  const { adapters, boot, calls } = await installed();
  const start = adapters.installedStart!;
  let reason = "size-defaults";
  const client = boot({
    ...adapters,
    installedStart: {
      forAttempt: () => ({
        ...start.forAttempt(),
        prepare: async () => ({ kind: "refused", reason }),
      }),
    },
  })();
  expect(await client.start.prepare(selection)).toEqual({
    kind: "refused",
    requestId: selection.requestId,
    reason,
  });
  reason = "unbounded detail / local/path";
  expect(await client.start.prepare(selection)).toBeNull();
  expect(calls).toEqual([]);
});

for (const change of ["none", "drift", "lost-settlement"]) {
  test(
    "installed Start holds both claims and preserves separate exposure on " + change,
    async () => {
      const { adapters, attempts, boot, calls, disk, enter, resume, input, client, drift } =
        await installed();
      const write = adapters.records.write;
      adapters.records.write = async (record, revision) => {
        if (change === "lost-settlement" && JSON.parse(record.content).receipt.status !== "running")
          throw new Error("lost");
        return write(record, revision);
      };
      const result = client.start.send(input);
      await enter.wait;
      try {
        expect(await client.start.send(input)).toMatchObject({
          setupWrites: "possible",
          host: "withheld",
        });
        await expect(client.saveDeploy.start(save)).rejects.toMatchObject({ code: "CONFLICT" });
        expect(calls.filter((x) => x !== "event")).toEqual(["acquire", "setup"]);
        if (change === "drift") drift();
      } finally {
        resume.open();
      }
      const confirmed = await result;
      expect(confirmed).toMatchObject({
        setupWrites: "observed",
        host: change === "drift" ? "withheld" : "returned-true",
        mapScript: map.mapScript,
      });
      expect(calls.filter((x) => x !== "event")).toEqual([
        "acquire",
        "setup",
        ...(change === "drift" ? [] : ["host"]),
        "install-release",
        "release",
      ]);
      const recovery = {
        ...adapters,
        identity: { serverInstanceId: "new", serverStartedAt: "later" },
        allowedActors: [...adapters.allowedActors, { actor: "someone" }],
      };
      const next = boot(recovery)();
      const receipt = await next.start.receipt(input);
      if (!receipt) throw new Error("Missing exact Start receipt");
      expect(receipt).toMatchObject({
        host: change === "lost-settlement" ? "unknown" : confirmed.host,
        setupWrites: "observed",
      });
      expect(await next.start.send(input)).toEqual(receipt);
      expect(await next.start.receipt({ ...input, gameSeed: -1 })).toBeNull();
      expect(await boot(recovery)("someone").start.receipt(input)).toBeNull();
      expect(
        await boot({
          ...recovery,
          target: { game: "game", installation: "other" },
        })().start.receipt(input)
      ).toBeNull();
      expect(calls.filter((x) => x === "acquire")).toHaveLength(1);
      // Prepare and the winning send bind on their caller fibers. Recovery never rebinds.
      expect(attempts).toEqual([true, true]);
      expect(disk.size).toBe(1);
    }
  );
}
