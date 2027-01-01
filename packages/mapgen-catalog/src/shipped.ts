import { mapCatalogEntry as heartlands } from "@civ7/orison-heartlands/catalog";
import { mapCatalogEntry as standard } from "@swooper/swooper-physics/catalog";
import type { MapMetadata } from "./catalog.js";

/** Display order and membership for all consumers. The editor never imports a loader. */
export const shipped = { standard, heartlands } satisfies Record<string, MapMetadata>;
