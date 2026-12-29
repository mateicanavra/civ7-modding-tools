import { createHeadlessAdapter, type HeadlessAdapter } from "@civ7/adapter";
import { createLabelRng } from "@swooper/mapgen-core";
import type { StandardInitialSetup } from "./initial-setup.js";

/** Replays and studies share a fresh adapter stream, independent of the Core map context. */
export function createStandardHeadlessAdapter(setup: StandardInitialSetup): HeadlessAdapter {
  const { selection, mapSeed } = setup.map;
  return createHeadlessAdapter({
    dimensions: selection.dimensions,
    mapInfo: selection.mapInfo,
    mapSizeId: selection.id,
    aliveMajorPlayerIds: setup.aliveMajorPlayerIds,
    rng: createLabelRng(mapSeed),
  });
}
