import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import { sha256Hex, stableStringify } from "@civ7/mapgen-core";

/** Identifies the entire admitted map, including its recipe, metadata and latitude bounds. */
export function canonicalMapConfigDigest(config: MapConfigEnvelope): string {
  return sha256Hex(stableStringify(config));
}
