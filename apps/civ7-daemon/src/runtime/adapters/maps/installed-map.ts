import { createHash } from "node:crypto";
import { isMapConfigId } from "@civ7/mapgen-config";
import { type Installation, readInstalledMod } from "@civ7/plugin-mods";
import { SaxesParser } from "saxes";
import type { selectInstallation } from "../target-ownership.js";

const emptyFile = createHash("sha256").digest("hex");

function xmlParser() {
  const parser = new SaxesParser();
  parser.on("doctype", () => {
    throw new Error("Unexpected document type in mod definition.");
  });
  return parser;
}

// Follow declared shell database and game import actions, never a guessed config path.
function manifest(xml: string) {
  const parser = xmlParser();
  const stack: string[] = [];
  const databases: string[] = [];
  const imports: string[] = [];
  let id = "";
  let scope = "";
  let items: string[] | undefined;
  let text = "";
  parser.on("opentag", ({ name, attributes }) => {
    if (items) throw new Error("Expected a plain item path.");
    stack.push(name);
    const path = stack.join("/");
    if (path === "Mod") id = attributes.id;
    if (path === "Mod/ActionGroups/ActionGroup") scope = attributes.scope;
    if (scope === "shell" && path === "Mod/ActionGroups/ActionGroup/Actions/UpdateDatabase/Item")
      items = databases;
    if (scope === "game" && path === "Mod/ActionGroups/ActionGroup/Actions/ImportFiles/Item")
      items = imports;
    text = "";
  });
  const content = (value: string) => {
    if (items) text += value;
  };
  parser.on("text", content);
  parser.on("cdata", content);
  parser.on("closetag", () => {
    if (items) items.push(text.trim());
    items = undefined;
    stack.pop();
  });
  parser.write(xml).close();
  if (!id) throw new Error("Missing mod identity.");
  return { id, databases, imports };
}

function registrations(bytes: Buffer) {
  const parser = xmlParser();
  const stack: string[] = [];
  const scripts: string[] = [];
  parser.on("opentag", ({ name, attributes }) => {
    if (stack.length === 0 && name !== "Database") throw new Error("Expected a database.");
    if (stack.join("/") === "Database/Maps") {
      if (name !== "Row" || !attributes.File) throw new Error("Unsupported map registration.");
      scripts.push(attributes.File);
    }
    stack.push(name);
  });
  parser.on("closetag", () => {
    stack.pop();
  });
  parser.write(new TextDecoder("utf-8", { fatal: true }).decode(bytes)).close();
  return scripts;
}

/** A local selection, independent of a published build. The Controller still checks eligibility. */
export async function readInstalledMap(
  mods: NonNullable<ReturnType<typeof selectInstallation>>,
  { modId, mapId }: { modId: string; mapId?: string },
  claim?: Installation
) {
  try {
    if (mapId !== undefined && !isMapConfigId(mapId)) return null;
    const installed = readInstalledMod(mods, modId, (xml) => manifest(xml).id, claim);
    if (!installed) return null;
    const { definitions, files } = installed;
    const owner = manifest(
      new TextDecoder("utf-8", { fatal: true }).decode(definitions.get(installed.manifest))
    );
    if (owner.id !== modId) return null;
    const scripts = owner.databases.flatMap((path) => {
      const xml = definitions.get(path);
      if (!xml || !path.endsWith(".xml")) throw new Error("Missing shell database.");
      return registrations(xml);
    });
    const prefix = `{${modId}}/`;
    // Match the declared File exactly. Only the installed row can supply a script.
    const choices =
      mapId === undefined
        ? scripts
        : scripts.filter((file) => file === prefix + "maps/" + mapId + ".js");
    const [mapScript] = choices;
    if (choices.length !== 1 || !mapScript.startsWith(prefix)) return null;
    const script = mapScript.slice(prefix.length);
    // All payload paths were checked by the installation provider. Require an exact local match.
    if (
      !script.endsWith(".js") ||
      /[{}:?#%]/.test(script) ||
      owner.imports.filter((path) => path === script).length !== 1 ||
      !files.some((file) => file.path === script && file.sha256 !== emptyFile)
    )
      return null;
    const inventoryDigest = createHash("sha256").update(JSON.stringify(files)).digest("hex");
    return { modId, mapScript, inventoryDigest };
  } catch {
    return null;
  }
}
