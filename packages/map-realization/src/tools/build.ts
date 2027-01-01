import { createHash } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMapProgram } from "@civ7/mapgen-game/compiler";
import { build } from "esbuild";
import { declarations, type HostDeclaration } from "../declarations.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const dist = resolve(root, "dist");

function sha256(bytes: Uint8Array | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function resolved(specifier: string) {
  return realpath(fileURLToPath(import.meta.resolve(specifier)));
}

/** Compile the same entry against one definition. Pin the emitted input actually consumed. */
async function compile(binding: HostDeclaration["program"]) {
  const definition = await resolved(binding.definition);
  const emitted = binding.input ? await resolved(binding.input) : definition;
  if (!emitted.endsWith(binding.emittedSuffix)) {
    throw new Error(
      `Map program requires the emitted input ${binding.emittedSuffix}, got ${emitted}.`
    );
  }
  const bytes = await readFile(emitted);
  const program = await buildMapProgram({
    root,
    entryPoint: "src/map-script/program.ts",
    minify: binding.minify,
    plugins: [
      {
        name: "map-definition",
        setup(builder) {
          builder.initialOptions.define = {
            ...builder.initialOptions.define,
            __mapLogPrefix: JSON.stringify(binding.logPrefix) ?? "undefined",
          };
          builder.onResolve({ filter: /^\.\/definition\.js$/ }, ({ importer }) =>
            importer === resolve(root, "src/map-script/program.ts")
              ? { path: definition }
              : undefined
          );
          builder.onLoad({ filter: /\.js$/ }, ({ path }) =>
            path === emitted ? { contents: bytes, loader: "js" } : undefined
          );
        },
      },
    ],
  });
  if (
    !Object.entries(program.inputs).some(
      ([path, input]) => resolve(root, path) === emitted && input.bytesInOutput > 0
    )
  ) {
    throw new Error(`Map program did not include the emitted input: ${emitted}`);
  }
  return { text: program.text, inputSha256: sha256(bytes), sha256: sha256(program.contents) };
}

const programs = new Map<string, string>();
const receipt: Record<string, string> = {};
for (const { definition, program } of declarations) {
  const id = definition.recipe.id;
  if (programs.has(id)) throw new Error(`Duplicate map program for ${id}.`);
  const result = await compile(program);
  programs.set(id, result.text);
  recordDigest(program.inputDigest, result.inputSha256);
  recordDigest(program.programDigest, result.sha256);
}

function recordDigest(key: string, hash: string) {
  if (key in receipt) throw new Error(`Duplicate receipt key: ${key}`);
  receipt[key] = hash;
}

// Host imports get inert strings. Only the selected script evaluates the game program.
const renderer = await build({
  absWorkingDir: root,
  entryPoints: ["src/index.ts"],
  bundle: true,
  packages: "external",
  metafile: true,
  platform: "neutral",
  format: "esm",
  write: false,
  banner: {
    js: `const __mapPrograms = new Map(${JSON.stringify([...programs])});`,
  },
});
const [entry] = renderer.outputFiles;
const inputs = Object.keys(renderer.metafile.inputs);
if (
  !entry?.contents.length ||
  renderer.outputFiles.length !== 1 ||
  !programs.size ||
  !inputs.includes("src/index.ts") ||
  !inputs.includes("src/declarations.ts") ||
  inputs.some((path) => !/^src\/(?:products\/)?[^/]+\.ts$/.test(path))
) {
  throw new Error("Expected one host module containing the declared map programs.");
}
recordDigest("rendererSha256", sha256(entry.contents));
await mkdir(dist, { recursive: true });
await writeFile(resolve(dist, "index.js"), entry.contents);
await writeFile(resolve(dist, "program.json"), `${JSON.stringify(receipt, null, 2)}\n`);
