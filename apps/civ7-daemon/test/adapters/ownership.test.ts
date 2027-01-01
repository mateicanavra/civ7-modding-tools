import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import { afterEach, expect, it } from "vitest";
import { createMapRealization } from "../../src/runtime/adapters/map-realization.js";
import {
  assertNoPriorOperations,
  createOperationRecords,
} from "../../src/runtime/adapters/operation-records.js";
import {
  createTargetOwnership,
  selectInstallation,
} from "../../src/runtime/adapters/target-ownership.js";
import { daemonConfig, studioConfig } from "../../src/runtime/config.js";

const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "map-io-"));
  roots.push(root);
  return {
    root,
    records: join(root, "records"),
    mods: join(root, "Mods"),
  };
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { force: true, recursive: true });
});
const key = { kind: "save-deploy", requestId: "opaque:../a" } as const;
const target = (installation: string) => ({ game: "game-a", installation, source: "source-a" });

it("keeps receipts private and refuses stale updates, deletes, and ABA after recreation", async () => {
  const { records } = fixture();
  const first = createOperationRecords(records),
    second = createOperationRecords(records);
  expect(existsSync(records)).toBe(false);
  expect(await first.read(key)).toBeNull();
  const original = { key, revision: "one", content: "{}" };
  const next = { ...original, revision: "two" };
  expect(await first.write(original, null)).toBe(true);
  expect(await second.write(next, null)).toBe(false);
  expect(await second.write(next, "one")).toBe(true);
  expect(await first.write({ ...original, revision: "late" }, "one")).toBe(false);
  expect(await first.remove(key, "one")).toBe(false);
  expect(await first.read(key)).toEqual(next);
  expect(await second.remove(key, "two")).toBe(true);
  const restored = { ...original, revision: "three" };
  expect(await first.write(restored, null)).toBe(true);
  expect(await second.remove(key, "two")).toBe(false);
  expect(await second.read({ ...key, kind: "run-in-game" })).toBeNull();
  expect(await second.list()).toEqual([restored]);
  expect(statSync(records).mode & 0o077).toBe(0);
  for (const name of readdirSync(records))
    expect(statSync(join(records, name)).mode & 0o077).toBe(0);
});

it("distinguishes unreadable prior evidence and corrupt content from absence", async () => {
  const { root, records } = fixture();
  const legacy = join(root, "legacy", "_runtime");
  mkdirSync(legacy, { recursive: true });
  writeFileSync(join(legacy, "runtime-ownership-lease.json"), "{}");
  await expect(assertNoPriorOperations(join(root, "legacy"))).rejects.toThrow("reconciliation");
  const store = createOperationRecords(records);
  await store.write({ key, revision: "one", content: "{}" }, null);
  const db = new DatabaseSync(join(records, "operations.sqlite"));
  try {
    db.exec("UPDATE operations SET content='{'");
  } finally {
    db.close();
  }
  await expect(store.read(key)).rejects.toThrow();
  await expect(store.list()).rejects.toThrow();
  writeFileSync(join(records, "operations.sqlite"), "not SQLite");
  await expect(store.read(key)).rejects.toThrow();
});

const gameKey = { kind: "autoplay", requestId: "stop" } as const;

function owner(root: string, directory?: string) {
  const mods = selectInstallation(directory);
  const adapter = createTargetOwnership(root, mods, (installation) =>
    createMapRealization({
      repoRoot: root,
      workspaceRoot: join(root, "workspace"),
      installation,
    })
  );
  const selected = mods ? target(mods.path) : { game: "game-a" };
  return {
    game: () => adapter.tryAcquire(selected, gameKey),
    map: async (operation: "save-deploy" | "run-in-game" = "save-deploy") => {
      const lease = await adapter.tryAcquire(selected, { ...key, kind: operation });
      if (!lease.acquired || !lease.tryBindInstallation) throw new Error("Missing map writer");
      return { bind: lease.tryBindInstallation, release: lease.release };
    },
  };
}

it("selects profile defaults and a fresh credential only for local Studio", () => {
  const { root, mods } = fixture();
  const env = { CIV7_LOCAL_API_TOKEN: "unrelated", CIV7_STUDIO_API_PORT: "38421" };
  const profile = join(root, "Library", "Application Support", "Civilization VII");
  const first = studioConfig(root, env, root);
  expect(first).toMatchObject({
    port: 38421,
    modsDirectory: join(profile, "Mods"),
    savedConfigsRoot: join(profile, "Saves", "Single"),
  });
  expect(first.token).not.toBe(env.CIV7_LOCAL_API_TOKEN);
  expect(selectInstallation(first.modsDirectory)).toBeUndefined();
  expect(existsSync(profile)).toBe(false);
  const second = studioConfig(
    root,
    {
      ...env,
      CIV7_MODS_DIR: mods,
      CIV7_SAVED_CONFIGS_DIR: root,
      CIV7_APP_RESOURCES_DIR: root,
    },
    root
  );
  expect(second.token).not.toBe(first.token);
  expect(second).toMatchObject({
    modsDirectory: mods,
    savedConfigsRoot: root,
    appResourcesRoot: root,
  });
  expect(daemonConfig(root, env)).toMatchObject({ port: 5174, token: env.CIV7_LOCAL_API_TOKEN });
  expect(() => studioConfig(root, { ...env, CIV7_TUNER_PORT: "38421" }, root)).toThrow("separate");
  expect(() =>
    studioConfig(root, { ...env, CIV7_LOCAL_API_URL: "https://example.org/rpc" }, root)
  ).toThrow("listener");
  expect(() => studioConfig(root, { ...env, CIV7_MODS_DIR: "" }, root)).toThrow("absolute");
  expect(() => studioConfig(root, { CIV7_STUDIO_API_PORT: "0" }, root)).toThrow("port");
});

it("admits game-only hosts without creating, guessing or accepting invalid Mods locations", async () => {
  const { root, mods } = fixture();
  const env = { CIV7_LOCAL_API_TOKEN: "test" };
  expect(daemonConfig(root, env)).not.toHaveProperty("modsDirectory");
  for (const invalid of ["", "relative"]) {
    expect(() => daemonConfig(root, { ...env, CIV7_MODS_DIR: invalid })).toThrow("absolute");
  }
  const file = join(root, "file");
  writeFileSync(file, "");
  for (const directory of [undefined, mods, file]) {
    const adapter = owner(root, directory);
    const game = await adapter.game();
    if (!game.acquired) throw new Error("Missing game writer");
    expect(game.tryBindInstallation).toBeNull();
    await game.release();
    const map = await adapter.map();
    expect(map.bind).toThrow("unavailable");
    await map.release();
  }
  expect(existsSync(mods)).toBe(false);
});

it("never recreates or adopts a Mods directory lost after host selection", async () => {
  const { root, mods } = fixture();
  mkdirSync(mods);
  const adapter = owner(root, mods);
  renameSync(mods, join(root, "original"));
  const missing = await adapter.map();
  expect(missing.bind).toThrow();
  await missing.release();
  expect(existsSync(mods)).toBe(false);
  mkdirSync(mods);
  const changed = await adapter.map();
  expect(changed.bind).toThrow("changed before acquisition");
  await changed.release();
  expect(readdirSync(mods)).toEqual([]);
});

it("rejects a different target before claiming and releases on binding failure", async () => {
  const { root, mods } = fixture();
  mkdirSync(mods);
  const selected = selectInstallation(mods);
  if (!selected) throw new Error("Missing installation");
  const adapter = createTargetOwnership(root, selected, () => {
    expect(tryAcquireInstallation(mods)).toBeUndefined();
    throw new Error("Cannot bind realization");
  });
  await expect(adapter.tryAcquire(target(join(root, "other")), key)).rejects.toThrow(
    "does not match"
  );
  expect(existsSync(join(root, "writer"))).toBe(false);
  const held = await adapter.tryAcquire(target(selected.path), key);
  if (!held.acquired || !held.tryBindInstallation) throw new Error("Missing map writer");
  expect(held.tryBindInstallation).toThrow("Cannot bind realization");
  const next = tryAcquireInstallation(mods);
  expect(next).toBeDefined();
  next?.release();
  await held.release();
});

it("allows game control under a standalone installer and binds file work only after recheck", async () => {
  const { root, mods } = fixture();
  mkdirSync(mods);
  const adapter = owner(root, mods);
  for (const operation of ["save-deploy", "run-in-game"] as const) {
    const writer = await adapter.map(operation);
    const cli = tryAcquireInstallation(mods);
    if (!cli) throw new Error("Installation acquired too early");
    expect(writer.bind()).toBeNull();
    await writer.release();
    const game = await adapter.game();
    if (!game.acquired) throw new Error("Standalone installer blocked game control");
    expect(game.tryBindInstallation).toBeNull();
    expect(tryAcquireInstallation(mods)).toBeUndefined();
    await game.release();
    cli.release();
    expect(writer.bind).toThrow();
  }
});

it("holds account exclusion through failed physical cleanup while receipts stay readable", async () => {
  const { root, mods } = fixture();
  const other = join(root, "other");
  mkdirSync(mods);
  mkdirSync(other);
  const a = owner(root, mods);
  const b = owner(root, other);
  const records = join(root, "operations");
  const receipt = { key: gameKey, revision: "prior", content: "{}" };
  await createOperationRecords(records).write(receipt, null);
  const writer = await a.map();
  expect(await b.game()).toEqual({ acquired: false });
  const physical = writer.bind();
  if (!physical) throw new Error("Expected installation");
  expect(tryAcquireInstallation(mods)).toBeUndefined();
  const lock = readdirSync(root).find((name) => name.endsWith(".lock"));
  if (!lock) throw new Error("Missing lock");
  renameSync(join(root, lock), join(root, "displaced"));
  await expect(physical.release()).rejects.toThrow("ownership changed");
  expect(await b.game()).toEqual({ acquired: false });
  expect(await createOperationRecords(records).read(gameKey)).toEqual(receipt);
  await writer.release();
  const successor = await b.game();
  if (!successor.acquired) throw new Error("Account writer leaked");
  await writer.release();
  expect(await a.game()).toEqual({ acquired: false });
  await successor.release();
});

it("excludes physical aliases across account writers and permits an independent installation", async () => {
  const { root, mods } = fixture();
  const other = join(root, "other");
  const alias = join(root, "alias");
  mkdirSync(mods);
  mkdirSync(other);
  symlinkSync(mods, alias, "dir");
  const a = await owner(root, mods).map();
  const held = a.bind();
  if (!held) throw new Error("Missing installation");
  const b = await owner(join(root, "second"), alias).map();
  expect(b.bind()).toBeNull();
  await b.release();
  const c = await owner(join(root, "second"), other).map();
  const independent = c.bind();
  if (!independent) throw new Error("Independent installation blocked");
  await independent.release();
  await c.release();
  expect(tryAcquireInstallation(alias)).toBeUndefined();
  await held.release();
  const successor = tryAcquireInstallation(alias);
  expect(successor).toBeDefined();
  await held.release();
  expect(tryAcquireInstallation(mods)).toBeUndefined();
  successor?.release();
  await a.release();
});
