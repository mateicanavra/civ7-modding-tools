import { mapHosts } from "@civ7/map-realization";
import definition from "@civ7/orison-heartlands";

/** Read the recipe ID from the definition, independently of the installation folder. */
export const recipe = definition.recipe.id;
const hosts = mapHosts.filter(({ recipeId }) => recipeId === recipe);
if (hosts.length !== 1) throw new Error(`Expected one release host for ${definition.recipe.id}.`);

/** The recipe host owns the shipped members and their project directory. */
export const project = hosts[0].project;
/** Use the original module ID for a standalone installation, even when a pack includes this map. */
export const selection = { modId: project.modId, mode: "release" } as const;
