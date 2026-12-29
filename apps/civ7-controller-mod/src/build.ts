import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderModInfo } from "@civ7/mod-format";
import { build } from "esbuild";

const id = "civ7-controller";
const root = fileURLToPath(new URL("..", import.meta.url));
const contextManager = "/core/ui/context-manager/context-manager.js";
const realms = ["shell", "game"] as const;

function manifest() {
  return renderModInfo(
    {
      id,
      version: 1,
      properties: {
        name: "Civ VII Controller",
        description: "Native observations and guarded game operations.",
        authors: "Civ VII Modding Tools",
      },
      criteria: [{ id: "always", condition: "always" }],
      groups: realms.map((scope) => ({
        id: id + "-" + scope,
        scope,
        criteria: "always",
        actions: [{ kind: "UIScripts", items: ["ui/" + scope + ".js"] }],
      })),
    },
    realms.map((realm) => "ui/" + realm + ".js")
  );
}

/** Bundle each App UI document independently. Only the game reads ContextManager. */
async function bundle(realm: (typeof realms)[number]) {
  const external = realm === "game" ? [contextManager] : [];
  const product = await build({
    absWorkingDir: root,
    entryPoints: [`src/${realm}.ts`],
    format: "esm",
    platform: "browser",
    target: "es2022",
    bundle: true,
    write: false,
    metafile: true,
    minify: true,
    external,
  });
  const imports = Object.values(product.metafile.outputs).flatMap((output) => output.imports);
  if (
    imports.length !== external.length ||
    imports.some((item) => item.kind !== "import-statement" || !external.includes(item.path))
  ) {
    throw new Error(`Unexpected ${realm} dependency`);
  }
  return product.outputFiles[0].text;
}

export async function buildMod() {
  const destination = join(root, "dist", "mod");
  await mkdir(join(destination, "ui"), { recursive: true });
  for (const realm of realms)
    await writeFile(join(destination, "ui", realm + ".js"), await bundle(realm));
  await writeFile(join(destination, id + ".modinfo"), manifest());
}

if (import.meta.main) await buildMod();
