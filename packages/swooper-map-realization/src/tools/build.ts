import { createHash } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { mapProgramOptions } from "./compiler.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const dist = resolve(root, "dist");
const standard = await realpath(
  fileURLToPath(import.meta.resolve("@swooper/swooper-physics/standard"))
);
if (!standard.endsWith("/dist/recipes/standard.js")) {
  throw new Error("The map program requires the emitted Standard recipe.");
}

function sha256(bytes: Uint8Array | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

// Bind the receipt to the exact Standard bytes consumed by this compile.
const standardBytes = await readFile(standard);
const options = mapProgramOptions(root);
const program = await build({
  ...options,
  entryPoints: ["src/map-script/program.ts"],
  metafile: true,
  plugins: [
    ...options.plugins,
    {
      name: "verified-standard",
      setup(builder) {
        builder.onLoad({ filter: /[/\\]dist[/\\]recipes[/\\]standard\.js$/ }, ({ path }) =>
          path === standard ? { contents: standardBytes, loader: "js" } : undefined
        );
      },
    },
  ],
});
const [body] = program.outputFiles;
const [module] = Object.values(program.metafile.outputs);
if (
  !body?.contents.length ||
  program.outputFiles.length !== 1 ||
  !module ||
  !Object.entries(module.inputs).some(
    ([path, input]) => resolve(root, path) === standard && input.bytesInOutput > 0
  ) ||
  !module.imports.length ||
  module.imports.some(
    ({ kind, path }) => kind !== "import-statement" || !path.startsWith("/base-standard/")
  )
) {
  throw new Error("Expected one map module using emitted Standard and static Civ7 imports.");
}

// Keep the game program opaque to host loaders. Only the generated map evaluates it.
const renderer = await build({
  absWorkingDir: root,
  entryPoints: ["src/index.ts"],
  bundle: true,
  packages: "external",
  metafile: true,
  platform: "neutral",
  format: "esm",
  write: false,
  banner: { js: `const __swooperMapProgram = ${JSON.stringify(body.text)};` },
});
const [entry] = renderer.outputFiles;
if (
  !entry?.contents.length ||
  renderer.outputFiles.length !== 1 ||
  Object.keys(renderer.metafile.inputs).length !== 1
) {
  throw new Error("Expected one host module containing the entire private map program.");
}
const receipt = {
  standardSha256: sha256(standardBytes),
  programSha256: sha256(body.contents),
  rendererSha256: sha256(entry.contents),
};
await mkdir(dist, { recursive: true });
await writeFile(resolve(dist, "index.js"), entry.contents);
await writeFile(resolve(dist, "program.json"), `${JSON.stringify(receipt, null, 2)}\n`);
