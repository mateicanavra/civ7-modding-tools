import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { expect, test } from "vitest";
import { run } from "../../run";
import { Crawl, Slice } from "../../xml";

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

test("a file alias works in either direction and the selected root names the copy", async ({
  onTestFinished,
}) => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), "civ7 alias-"));
  onTestFinished(() => fs.rm(dir, { recursive: true, force: true }));
  const source = path.join(dir, "Z #.XML");
  const alias = path.join(dir, "Custom #1.XML");
  await fs.writeFile(
    source,
    '<Database><Leaders><Row LeaderType="LEADER_TEST"/></Leaders></Database>'
  );
  await fs.symlink(source, alias, "file");
  for (const [producer, consumer] of [
    [source, alias],
    [alias, source],
  ] as const) {
    const out = path.join(dir, path.basename(producer) + "-report");
    await run(Crawl, ["LEADER_TEST", out, "--root", producer]);
    const manifest = path.join(out, "manifest.txt");
    expect(await fs.readFile(manifest, "utf8")).toBe(producer);
    await run(Slice, [manifest, "--root", consumer]);
    const slice = path.join(out, "slice");
    expect(await fs.readdir(slice)).toEqual([path.basename(consumer)]);
    expect(await fs.readFile(path.join(slice, path.basename(consumer)))).toEqual(
      await fs.readFile(source)
    );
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
    const first = path.join(root, "other.xml");
    const link = path.join(root, "escape.xml");
    await fs.copyFile(wrong, first);
    await fs.symlink(wrong, link, "file");
    for (const outside of [wrong, link, "other.xml"]) {
      await fs.writeFile(manifest, [first, outside].join("\r\n"));
      await expect(run(Slice, args)).rejects.toThrow(/outside the selected XML root/);
    }
    await expect(fs.stat(path.join(dir, "slice"))).rejects.toMatchObject({ code: "ENOENT" });
    await fs.writeFile(manifest, [first, path.join(root, "missing.xml")].join("\n"));
    await expect(run(Slice, args)).rejects.toMatchObject({
      code: "ENOENT",
      message: expect.stringMatching(/missing\.xml/),
    });
    await expect(fs.stat(path.join(dir, "slice"))).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
