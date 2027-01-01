import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { stageMod } from "@civ7/plugin-mods";
import { mapFiles } from "./files.js";
import { project, selection } from "./product.js";

const root = resolve(import.meta.dirname, "..");
const outputRoot = resolve(root, "dist/mod");
const configs = await Promise.all(
  project.memberIds.map(async (id) => {
    const path = resolve(root, "../..", project.directory, `${id}.config.json`);
    return JSON.parse(await readFile(path, "utf8"));
  })
);
await stageMod(outputRoot, mapFiles(configs), selection);
console.log(`Built ${selection.modId} in ${outputRoot}.`);
