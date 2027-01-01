import type { InspectionView } from "@civ7/mapgen-cartography";
import type { MapSetup, MapSetupInput } from "@civ7/mapgen-core";
import { type MapDefinition, map } from "@civ7/mapgen-game";
import { portableAnchor } from "./controls.js";
import { heartlands, type World } from "./recipe.js";
import { latitudeBounds } from "./settings.js";

/** The declaration selects portable presets. Anchors remain available to setup-bound studies. */
export function defineHeartlands(
  inspection?: (setup: MapSetup, world: World) => InspectionView
): MapDefinition<typeof heartlands.defaults, MapSetupInput, World, InspectionView> {
  return map({
    id: heartlands.id,
    name: "Orison: Heartlands",
    authors: "Orison Atlas",
    sortIndex: 513,
    description:
      "Winding rivers, ancient ore belts and distinct homelands. Restart for a new world. Best on Large.",
    latitudeBounds,
    recipe: heartlands,
    checkRelease(settings) {
      if (settings.anchor !== portableAnchor.const)
        throw Error(
          "A continental pin belongs to one setup. Clear it before shipping a rerollable map."
        );
    },
    inspection,
  });
}
