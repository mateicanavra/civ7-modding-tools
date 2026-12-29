import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { expect, test } from "vitest";

const sdk = fileURLToPath(new URL("../../", import.meta.url));
const resolve = createRequire(import.meta.url).resolve;
const packageName = "@mateicanavra/civ7-sdk";

function unpackForConsumer(root: string) {
  const archive = join(root, "sdk.tgz");
  const modules = join(root, "node_modules");
  const installed = join(modules, packageName);
  mkdirSync(installed, { recursive: true });
  execFileSync("bun", ["pm", "pack", "--ignore-scripts", "--filename", archive], { cwd: sdk });
  execFileSync("tar", ["-xf", archive, "--strip-components=1", "-C", installed]);

  // The SDK's production dependencies have no dependencies of their own.
  // Copy only what the tarball declares; a workspace symlink could mask missing types.
  const manifest = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
  expect(manifest.name).toBe(packageName);
  for (const name of Object.keys(manifest.dependencies)) {
    cpSync(dirname(resolve(`${name}/package.json`)), join(modules, name), { recursive: true });
  }
  return readFileSync(join(installed, "README.md"), "utf8");
}

test("the packed SDK builds the same mod via import and require", () => {
  const root = mkdtempSync(join(tmpdir(), "civ7-sdk-"));
  try {
    const readme = unpackForConsumer(root);
    const examples = [...readme.matchAll(/^```typescript\r?\n([\s\S]*?)^```/gm)];
    expect(examples.length).toBeGreaterThan(0);
    for (const [i, match] of examples.entries()) {
      writeFileSync(join(root, `example-${i}.mts`), match[1]);
    }

    const asset = Buffer.from([0, 1, 255, 32]);
    writeFileSync(join(root, "input.dds"), asset);
    const build = `
      const file = new ImportFileBuilder({
        content: "./input.dds",
        name: "icon.dds",
        actionGroupBundle: ACTION_GROUP_BUNDLE.AGE_ANTIQUITY
      });
      new Mod({ id: "example" }).add(file).build("./mod");
    `;
    const names = "{ Mod, ImportFileBuilder, ACTION_GROUP_BUNDLE }";
    writeFileSync(join(root, "author.mts"), `import ${names} from "${packageName}";${build}`);
    writeFileSync(
      join(root, "author.cts"),
      `import sdk = require("${packageName}"); const ${names} = sdk;${build}`
    );
    writeFileSync(
      join(root, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          module: "NodeNext",
          target: "ES2022",
          strict: true,
          skipLibCheck: false,
          types: [],
        },
        include: ["*.mts", "*.cts"],
      })
    );

    const options = { cwd: root, env: { ...process.env, NODE_PATH: "" } };
    execFileSync(
      process.execPath,
      [resolve("typescript/bin/tsc"), "-p", ".", "--pretty", "false"],
      { ...options, stdio: "inherit" }
    );
    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });
    const [esm, cjs] = ["author.mjs", "author.cjs"].map((entry) => {
      execFileSync(process.execPath, [entry], options);
      const xml = readFileSync(join(root, "mod/example.modinfo"), "utf8");
      expect(XMLValidator.validate(xml)).toBe(true);
      const manifest = parser.parse(xml);
      expect(manifest.Mod.id).toBe("example");
      const groups = manifest.Mod.ActionGroups.ActionGroup;
      expect(groups).toHaveLength(2);
      for (const scope of ["shell", "game"]) {
        expect(groups).toContainEqual(
          expect.objectContaining({
            scope,
            criteria: "always",
            Actions: { ImportFiles: { Item: "imports/icon.dds" } },
          })
        );
      }
      expect(readFileSync(join(root, "mod/imports/icon.dds"))).toEqual(asset);
      rmSync(join(root, "mod"), { recursive: true });

      // Only action-group IDs are generated per process in this example.
      expect(new Set(groups.map(({ id }: { id: string }) => id)).size).toBe(groups.length);
      for (const group of groups) {
        expect(group.id).toMatch(/\S/);
        group.id = group.scope;
      }
      return manifest;
    });
    expect(cjs).toEqual(esm);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
