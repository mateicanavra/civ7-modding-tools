import { expect, test } from "bun:test";
import { barrier, fixture, save, until } from "../support/service/fixture.js";

const copy = { configId: save.canonicalConfig.id, digest: save.startingCopy.digest };

test("a check observes the saved copy independently of receipts, writers and game access", async () => {
  const { boot, host, calls, disk, client } = fixture();
  const seen: unknown[] = [];
  const connect = boot({
    ...host,
    async checkInstallation(input) {
      seen.push(input);
      return "matches";
    },
  });
  const check = connect().saveDeploy.checkInstallation;
  await expect(connect("guest").saveDeploy.checkInstallation(copy)).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  for (const input of [
    { ...copy, path: "other" },
    { ...copy, recipe: "" },
    { ...copy, configId: "../x" },
    { ...copy, digest: "bad" },
  ])
    await expect(check(input)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  expect(seen).toEqual([]);
  const observed = await check(copy);
  expect(observed).toEqual({ ...host.identity, observedAt: expect.any(String), result: "matches" });
  expect(new Date(observed.observedAt).toISOString()).toBe(observed.observedAt);
  const selected = { ...copy, recipe: save.canonicalConfig.recipe };
  expect((await check(selected)).result).toBe("matches");
  expect(seen).toEqual([copy, selected]);
  expect((await client.saveDeploy.checkInstallation(copy)).result).toBe("unavailable");
  const broken = boot({
    ...host,
    async checkInstallation() {
      throw new Error("private host detail");
    },
  })();
  expect((await broken.saveDeploy.checkInstallation(copy)).result).toBe("unavailable");
  expect(calls).toEqual([]);
  expect(disk.size).toBe(0);
});

test("a writer active at entry or completed during inspection invalidates the observation", async () => {
  const { boot, host, realization, calls, disk } = fixture();
  const reading = barrier(),
    finish = barrier(),
    writing = barrier(),
    resume = barrier();
  let reads = 0;
  const client = boot({
    ...host,
    async checkInstallation() {
      reads++;
      reading.open();
      await finish.wait;
      return "differs";
    },
  })();
  const deploy = realization.deployStable;
  realization.deployStable = async (revision) => {
    writing.open();
    await resume.wait;
    return deploy(revision);
  };
  const pending = client.saveDeploy.checkInstallation(copy);
  await reading.wait;
  try {
    await client.saveDeploy.start(save);
    await writing.wait;
    expect((await client.saveDeploy.checkInstallation(copy)).result).toBe("unavailable");
    expect(reads).toBe(1);
  } finally {
    resume.open();
  }
  const receipt = await until(
    () => client.saveDeploy.status({ requestId: save.requestId }),
    (record) => record.status === "complete" && calls.includes("release")
  );
  const before = [...disk.values()];
  finish.open();
  expect((await pending).result).toBe("unavailable");
  expect((await client.saveDeploy.checkInstallation(copy)).result).toBe("differs");
  expect(await client.saveDeploy.status({ requestId: save.requestId })).toEqual(receipt);
  expect([...disk.values()]).toEqual(before);
  expect(calls.filter((name) => name === "acquire")).toHaveLength(1);
});
