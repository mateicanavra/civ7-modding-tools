import { admitMapSetup, type MapSetupInput } from "@civ7/mapgen-core";
import { Type } from "@civ7/mapgen-core/authoring";
import { validateStrict } from "@civ7/mapgen-core/compiler/normalize";
import type { Static } from "typebox";
import { winner } from "./model/plates.mjs";
import { controls } from "./settings.js";

/** Sea datum also enters candidate ranking during automatic selection. */
export const sea = Type.Number(controls.sea);
/** Scales relief at collision zones and its effect on ice-age erosion. */
export const compression = Type.Number(controls.compression);
/** Scales tropical moisture during erosion and drainage. */
export const tropicalVapor = Type.Number(controls.tropicalVapor);
/** Controls canopy recovery and the subsequent plant succession. */
export const recovery = Type.Number(controls.recovery);

// A persisted choice, not a slider. Bound to the physical grid and the candidate algorithm.
export const candidateIndex = Type.Integer({ minimum: 0, maximum: 7 });
const identity = Type.Object(
  {
    model: Type.Literal("orison-drift-1"),
    seed: Type.Integer(),
    width: Type.Integer(),
    height: Type.Integer(),
    top: Type.Number(),
    bottom: Type.Number(),
    candidate: candidateIndex,
  },
  { additionalProperties: false }
);
export const portableAnchor = Type.Literal("auto", {
  default: "auto",
  title: "Continental selection",
});
/** Automatic selection for games, or a setup-bound candidate for comparisons. */
export const anchor = Type.Union([portableAnchor, identity], {
  default: "auto",
  title: "Continental selection",
});
function address({ mapSeed, dimensions, latitudeBounds }: MapSetupInput) {
  return {
    model: "orison-drift-1" as const,
    seed: mapSeed,
    ...dimensions,
    top: latitudeBounds.topLatitude,
    bottom: latitudeBounds.bottomLatitude,
  };
}
/** Capture the winning crust candidate for a study that holds the continents fixed. */
export function pin(
  input: MapSetupInput,
  settings: { sea: number; anchor?: Static<typeof anchor> }
) {
  const setup = admitMapSetup(input),
    saved = settings.anchor ?? "auto";
  if (
    validateStrict(sea, settings.sea, "/sea").errors.length ||
    validateStrict(anchor, saved, "/anchor").errors.length
  )
    throw Error("Invalid continental selection");
  const candidate = checkAnchor(setup, saved) ?? winner(setup, settings.sea);
  return Object.freeze({ ...address(setup), candidate });
}
/** Reject a saved candidate from a different seed, grid, latitude range or model. */
export function checkAnchor(input: MapSetupInput, saved: Static<typeof anchor>) {
  if (saved === "auto") return undefined;
  const current = address(input);
  for (const key of Object.keys(current) as (keyof typeof current)[])
    if (current[key] !== saved[key])
      throw Error("This continental anchor belongs to a different world: " + key);
  return saved.candidate;
}
