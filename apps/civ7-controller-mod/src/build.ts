import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderModInfo } from "@civ7/mod-format";
import { build, type Plugin } from "esbuild";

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

// App UI rejects Unicode property escapes while parsing the module, even in unused code.
const appUiTypeBox: Plugin = {
  name: "controller-app-ui-typebox",
  setup(build) {
    build.onLoad(
      { filter: /[/\\]typebox[/\\]build[/\\]guard[/\\]emit\.mjs$/ },
      async ({ path }) => {
        const source = await readFile(path, "utf8");
        const identifier = String.raw`/^[\p{ID_Start}_$][\p{ID_Continue}_$\u200C\u200D]*$/u`;
        if (source.split(identifier).length !== 2)
          throw new Error("Unexpected TypeBox identifier guard");
        // TypeBox emits bracket access for every other key, preserving Unicode property names.
        return { contents: source.replace(identifier, "/^[$A-Z_][0-9A-Z_$]*$/i") };
      }
    );
    // No Controller schema uses these formats. Keep their registry entries fail-closed
    // instead of silently accepting values when a future schema requests one.
    build.onLoad(
      { filter: /[/\\]typebox[/\\]build[/\\]format[/\\](hostname|idn_hostname|idn_email)\.mjs$/ },
      () => ({
        contents: `
          function unsupported() { throw new Error("IDN validation unavailable in Civ App UI"); }
          export { unsupported as IsHostname, unsupported as IsIdnHostname, unsupported as IsIdnEmail };
        `,
      })
    );
  },
};

/** Bundle each App UI document independently. Only the game reads ContextManager. */
async function bundle(realm: (typeof realms)[number]) {
  const external = realm === "game" ? [contextManager] : [];
  const product = await build({
    absWorkingDir: root,
    entryPoints: [`src/${realm}.ts`],
    // TypeBox initializes its hasher before bootstrap. Keep the binding local to this module.
    inject: [join(root, "src", "typebox-encoder.ts")],
    plugins: [appUiTypeBox],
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
