import { mapHosts } from "@civ7/map-realization";
import definition from "@civ7/orison-heartlands";

const hosts = mapHosts.filter(({ recipeId }) => recipeId === definition.recipe.id);
if (hosts.length !== 1) throw new Error(`Expected one release host for ${definition.recipe.id}.`);

export const project = hosts[0].project;
export const selection = { modId: project.modId, mode: "release" } as const;
