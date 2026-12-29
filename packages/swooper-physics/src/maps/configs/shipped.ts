import type { MAP_CONFIG_CATALOG_IDS } from "../catalog/membership.js";
import sunderedArchipelago from "./sundered-archipelago.config.json" with { type: "json" };
import desertMountains from "./swooper-desert-mountains.config.json" with { type: "json" };
import earthlike from "./swooper-earthlike.config.json" with { type: "json" };

/** Static build inputs shared by studies and authoring. Membership alone determines order. */
export const shippedConfigSources = {
  "swooper-earthlike": earthlike,
  "swooper-desert-mountains": desertMountains,
  "sundered-archipelago": sunderedArchipelago,
} satisfies Record<(typeof MAP_CONFIG_CATALOG_IDS)[number], unknown>;
