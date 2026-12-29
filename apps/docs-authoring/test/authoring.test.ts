import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, onTestFinished, test } from "vitest";

function authoringSite() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "docs authoring-")));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const app = join(root, "apps/docs-authoring");
  const site = join(root, "apps/docs");
  const cwd = join(root, "elsewhere");
  for (const dir of [site, cwd]) {
    mkdirSync(join(dir, "community"), { recursive: true });
    mkdirSync(join(dir, "official"));
    writeFileSync(join(dir, "docs.json"), "{}");
  }
  cpSync(join(import.meta.dirname, "../src"), join(app, "src"), { recursive: true });

  function run(entry: string, env: NodeJS.ProcessEnv = {}) {
    const result = spawnSync("bun", ["--no-install", join(app, "src", entry)], {
      cwd,
      env: { ...process.env, DOCS_ENABLE_RESOURCES: "0", ...env },
      timeout: 5000,
      encoding: "utf8",
    });
    if (result.error) throw result.error;
    return result;
  }
  return { root, app, site, cwd, run };
}

test("preview normalizes the site and releases its watchers when the child exits", () => {
  const { site, app, cwd, run } = authoringSite();
  const file = "community/page.mdx";
  const example = "```ts\nconst seed = 42;\n```\n";
  for (const dir of [site, cwd]) writeFileSync(join(dir, file), example);
  const mint = join(app, "node_modules/mintlify");
  mkdirSync(mint, { recursive: true });
  writeFileSync(
    join(mint, "index.js"),
    `
    console.log(JSON.stringify([process.cwd(), ...process.argv.slice(2)]));
    process.exitCode = Number(process.env.PREVIEW_EXIT);
  `
  );
  for (const code of [0, 7]) {
    const result = run("dev-staged.ts", { PREVIEW_EXIT: String(code) });
    expect(result.status, result.stderr).toBe(code);
    expect(result.stdout).toContain(JSON.stringify([site, "dev", "-p", "4000", "--no-open"]));
    expect(readFileSync(join(site, file), "utf8")).toContain("typescript");
    expect(readFileSync(join(cwd, file), "utf8")).toBe(example);
  }
});

test("resource sync is opt-in and only stages the site's local resources", () => {
  const { root, site, app, cwd, run } = authoringSite();
  const modules = join(app, "node_modules/@civ7");
  mkdirSync(modules, { recursive: true });
  const manifest = createRequire(import.meta.url).resolve("@civ7/plugin-files/package.json");
  symlinkSync(dirname(manifest), join(modules, "plugin-files"), "junction");
  const target = join(site, "public/civ7-official/resources/sample.xml");
  const enabled = { DOCS_ENABLE_RESOURCES: "1" };
  const missing = run("sync-resources.ts", enabled);
  expect(missing.status).toBe(1);
  expect(missing.stderr).toContain("requires a local archive");
  const source = join(root, ".civ7/outputs/resources");
  mkdirSync(source, { recursive: true });
  writeFileSync(join(source, "sample.xml"), "offline");
  expect(run("sync-resources.ts").status).toBe(0);
  expect(existsSync(target)).toBe(false);
  const result = run("sync-resources.ts", enabled);
  expect(result.status, result.stderr).toBe(0);
  expect(readFileSync(target, "utf8")).toBe("offline");
  expect(existsSync(join(cwd, "public"))).toBe(false);
});
