import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  link,
  mkdir,
  mkdtemp,
  readdir,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalClient } from "@civ7/local-api/client";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { startDaemon } from "../../server.js";
import { offlinePeer } from "./shared.js";

/** A fresh authenticated editor can find a saved source without any installation or receipts. */
export async function verifyMapConfigs() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "map-sources-")));
  const checkout = join(root, "checkout");
  const alias = join(root, "alias");
  const directory = join(checkout, "packages/swooper-physics/src/maps/configs");
  const token = randomUUID();
  const peer = await offlinePeer();
  try {
    await mkdir(checkout);
    await symlink(checkout, alias, "dir");
    const daemon = await startDaemon({
      repoRoot: alias,
      coordinationRoot: join(root, "state"),
      tunerPort: peer.port,
      token,
      port: 0,
    });
    try {
      const url = daemon.origin + "/rpc";
      const guest = createLocalClient({ url });
      const client = createLocalClient({ url, headers: { authorization: "Bearer " + token } });
      const read = () => client.authoring.mapConfigs({});
      const unavailable = { code: "SERVICE_UNAVAILABLE", message: "Local data unavailable." };
      await assert.rejects(guest.authoring.mapConfigs({}), { code: "UNAUTHORIZED" });
      await assert.rejects(client.authoring.mapConfigs({ ...{ path: "other" } }), {
        code: "BAD_REQUEST",
      });
      await assert.rejects(read(), unavailable);
      assert.deepEqual(await readdir(checkout), []);

      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, "other.json"), "ignored");
      assert.deepEqual(await read(), { configs: [], incomplete: false });
      const bundled = standardMapConfigs[0];
      const local = { ...bundled, name: "Same name", description: "Checkout version" };
      const earlier = { ...local, id: "a-river", description: "Earlier copy" };
      const save = (id: string, value: unknown) =>
        writeFile(join(directory, id + ".config.json"), JSON.stringify(value));
      await save(local.id, local);
      await save(earlier.id, earlier);
      const first = await read();
      assert.deepEqual(first, { configs: [earlier, local], incomplete: false });

      // A single invalid neighbor must set the flag even when its siblings remain valid.
      const changed = { ...earlier, name: "New name" };
      await save(changed.id, changed);
      await save("mismatch", local);
      assert.deepEqual(await read(), { configs: [changed, local], incomplete: true });
      assert.deepEqual(first.configs, [earlier, local]);
      await save("invalid", { ...local, id: "invalid", config: { unrelated: true } });
      await writeFile(join(directory, "malformed.config.json"), "{");
      await mkdir(join(directory, "folder.config.json"));
      const outside = join(root, "outside");
      await writeFile(outside, JSON.stringify({ ...local, id: "redirect" }));
      await symlink(outside, join(directory, "redirect.config.json"));
      const shared = join(root, "shared");
      await writeFile(shared, JSON.stringify({ ...local, id: "linked" }));
      await link(shared, join(directory, "linked.config.json"));
      assert.deepEqual(await read(), { configs: [changed, local], incomplete: true });
      for (const { id } of [local, earlier]) await rm(join(directory, id + ".config.json"));
      assert.deepEqual(await read(), { configs: [], incomplete: true });

      await rename(directory, directory + "-moved");
      await symlink(directory + "-moved", directory, "dir");
      await assert.rejects(read(), unavailable);
      assert.deepEqual((await client.operations.current({})).saveDeploy, {
        active: null,
        recent: [],
      });
    } finally {
      await daemon.stop();
    }
    assert.equal(peer.connections(), 0);
  } finally {
    peer.close();
    await rm(root, { recursive: true, force: true });
  }
}

if (import.meta.main) await verifyMapConfigs();
