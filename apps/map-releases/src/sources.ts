import { lstat, readFile, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { mapHosts } from "@civ7/map-realization";
import { isMapConfigId } from "@civ7/mapgen-config";
import type { Pack } from "./products/releases.js";

/** Resolve by recipe, never by the first matching filename in the workspace. */
export async function readProjectMembers(repoRoot: string, members: Pack["members"]) {
  return Promise.all(
    members.map(async ({ recipe, configId }): Promise<unknown> => {
      const matches = mapHosts.filter((host) => host.recipeId === recipe);
      if (matches.length !== 1 || !isMapConfigId(configId))
        throw new Error(`Invalid release member ${recipe}/${configId}.`);
      const directory = resolve(repoRoot, matches[0].project.directory);
      const file = join(directory, configId + ".config.json");
      const info = await lstat(file);
      if (!info.isFile() || info.nlink !== 1 || (await realpath(directory)) !== directory)
        throw new Error(`Expected a regular project file for ${recipe}/${configId}.`);
      return JSON.parse(await readFile(file, "utf8"));
    })
  );
}
