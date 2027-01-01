import { defineStrategy, Type } from "@civ7/mapgen-core/authoring/contracts";

/** Disabling frozen products preserves the authored bare-surface albedo. */
export default defineStrategy({
  id: "ice-free",
  config: Type.Object(
    {
      baseAlbedo: Type.Integer({
        default: 30,
        minimum: 0,
        maximum: 255,
        description: "Baseline albedo proxy when no snow or ice is present.",
      }),
    },
    { additionalProperties: false }
  ),
});
