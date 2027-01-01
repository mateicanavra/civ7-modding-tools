import { createMapCatalog, type MapCatalogEntry } from "./factory.js";
import { shipped } from "./shipped.js";

export {
  createMapCatalog,
  createMapHeadlessAdapter,
  type MapCatalog,
  type MapCatalogEntry,
  type MapHostSetup,
} from "./factory.js";

const load: Record<keyof typeof shipped, MapCatalogEntry["load"]> = {
  standard: async () => (await import("@swooper/swooper-physics/map")).default,
  heartlands: async () => (await import("@civ7/orison-heartlands/study")).default,
};

/** The ordered set of shipped recipes. Only a run needs the selected executable. */
export const mapCatalog = createMapCatalog(
  (Object.keys(shipped) as (keyof typeof shipped)[]).map((key) => ({
    ...shipped[key],
    load: load[key],
  }))
);
