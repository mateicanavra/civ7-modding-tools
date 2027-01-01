import { defineOp, Type, TypedArraySchemas } from "@civ7/mapgen-core/authoring/contracts";
import iceFreeDefinition from "./strategies/ice-free/config.js";
import temperatureThresholdsDefinition from "./strategies/temperature-thresholds/config.js";

/** Derives snow, sea-ice, albedo, freeze, permafrost, and melt state from admitted climate fields. */
const ComputeCryosphereStateContract = defineOp({
  kind: "compute",
  id: "hydrology/compute-cryosphere-state",
  /**
   * Computes cryosphere state (snow/sea-ice/albedo proxies) and a freeze persistence index.
   *
   * This op is deterministic and bounded. It exists to provide gameplay-facing “coldness” and ice masks that downstream
   * domains can consume without embedding cryosphere heuristics elsewhere.
   */
  input: Type.Object(
    {
      /** Tile grid width. */
      width: Type.Integer({ minimum: 1, description: "Tile grid width (columns)." }),
      /** Tile grid height. */
      height: Type.Integer({ minimum: 1, description: "Tile grid height (rows)." }),
      /** Land mask per tile (1=land, 0=water). */
      landMask: TypedArraySchemas.u8({ description: "Land mask per tile (1=land, 0=water)." }),
      /** Surface temperature proxy (C). */
      surfaceTemperatureC: TypedArraySchemas.f32({ description: "Surface temperature proxy (C)." }),
      /** Unclipped precipitation; only its empirical snow response is bounded at P/200. */
      precipitation: TypedArraySchemas.f32({ description: "Finite nonnegative atmospheric precipitation in rainfall-index units." }),
    },
    {
      additionalProperties: false,
      description:
        "Adjusted surface temperature, precipitation, and land identity observed together so frozen-water products share one causal sample.",
    }
  ),
  /**
   * Cryosphere outputs (snow/ice cover, albedo, freeze index).
   */
  output: Type.Object(
    {
      /** Snow cover fraction (0..255) per tile. */
      snowCover: TypedArraySchemas.u8({ description: "Snow cover fraction (0..255) per tile." }),
      /** Sea ice cover fraction (0..255) per tile. */
      seaIceCover: TypedArraySchemas.u8({
        description: "Sea ice cover fraction (0..255) per tile.",
      }),
      /** Albedo proxy (0..255) per tile. */
      albedo: TypedArraySchemas.u8({ description: "Albedo proxy (0..255) per tile." }),
      /** Freeze persistence index (0..1) per tile (advisory). */
      freezeIndex: TypedArraySchemas.f32({
        description: "Freeze persistence index (0..1) per tile (advisory).",
      }),
      /** Ground ice persistence proxy (0..1) per tile; land-only. */
      groundIce01: TypedArraySchemas.f32({
        description: "Ground ice persistence proxy (0..1) per tile; land-only.",
      }),
      /** Permafrost proxy (0..1) per tile; land-only. */
      permafrost01: TypedArraySchemas.f32({
        description: "Permafrost proxy (0..1) per tile; land-only.",
      }),
      /** Melt potential proxy (0..1) per tile; land-only and snow-weighted. */
      meltPotential01: TypedArraySchemas.f32({
        description: "Melt potential proxy (0..1) per tile; land-only and snow-weighted.",
      }),
    },
    {
      additionalProperties: false,
      description:
        "Mutually exclusive land-snow and sea-ice fields plus derived albedo, freeze, ground-ice, permafrost, and melt evidence.",
    }
  ),
  defaultStrategy: "temperature-thresholds",
  strategies: [temperatureThresholdsDefinition, iceFreeDefinition],
});

export default ComputeCryosphereStateContract;
