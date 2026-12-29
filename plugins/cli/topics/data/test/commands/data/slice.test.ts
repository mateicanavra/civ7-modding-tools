import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { expect, test } from "vitest";
import Crawl from "../../../src/commands/data/crawl";
import Slice from "../../../src/commands/data/slice";
import { run } from "../../run";

test("a single-file graph can be sliced with the same root and preserves the original bytes", async () => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), "civ7 slice-"));
  const file = path.join(dir, "one file.XML");
  const graph = path.join(dir, "graph");
  const xml = '<Database><Leaders><Row LeaderType="LEADER_TEST"/></Leaders></Database>';
  try {
    await fs.writeFile(file, xml);
    await run(Crawl, ["LEADER_TEST", graph, "--root", file]);
    await run(Slice, [path.join(graph, "manifest.txt"), "--root", file]);
    expect(await fs.readFile(path.join(graph, "slice", "one file.XML"), "utf8")).toBe(xml);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("a mismatched root or missing input cannot yield a successful slice", async () => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), "civ7 mismatch-"));
  const root = path.join(dir, "xml");
  const manifest = path.join(dir, "manifest.txt");
  const args = [manifest, "--root", root];
  try {
    await fs.mkdir(root);
    await fs.mkdir(root + "-other");
    const wrong = path.join(root + "-other", "other.xml");
    await fs.writeFile(wrong, "<Database/>");
    await fs.writeFile(manifest, wrong);
    await expect(run(Slice, args)).rejects.toThrow(/outside the selected XML root/);
    await expect(fs.stat(path.join(dir, "slice"))).rejects.toMatchObject({ code: "ENOENT" });
    await fs.writeFile(manifest, path.join(root, "missing.xml"));
    await expect(run(Slice, args)).rejects.toMatchObject({
      code: "ENOENT",
      message: expect.stringMatching(/missing\.xml/),
    });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
