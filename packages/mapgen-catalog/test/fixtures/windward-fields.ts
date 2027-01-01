import { clamp01 } from "@civ7/mapgen-core";
import {
  type ArtifactReadValueOf,
  grids,
  type Static,
  type StepFacets,
  step,
  Type,
} from "@civ7/mapgen-core/authoring";
import { PerlinNoise } from "@civ7/mapgen-core/lib/noise";
import { mapEffect } from "@civ7/mapgen-game";

const latitudeBounds = { topLatitude: 65, bottomLatitude: -65 } as const;

const grid = grids("windward");
export const ridge = step("uplift", {
  output: grid("ridge", { height: "f32" }),
  run({
    setup: {
      mapSeed,
      dimensions: { width, height },
    },
  }) {
    // Two ridges. Sample around a cylinder so X wraps. Sea level is zero.
    const noise = PerlinNoise.fromFullSeed(mapSeed);
    return {
      height: Float32Array.from({ length: width * height }, (_, i) => {
        const angle = 2 * Math.PI * ((i % width) / width);
        const y = Math.floor(i / width) / height;
        const shelf = 0.4 - 0.56 * Math.cos(2 * angle) - Math.abs(y - 0.5) * 1.9;
        return shelf + 0.32 * noise.noise3D(1.5 * Math.cos(angle), 1.5 * Math.sin(angle), y * 6);
      }),
    };
  },
});

export const windOrigin = Type.Union([Type.Literal("west"), Type.Literal("east")], {
  title: "Wind from",
  default: "west",
});

export const referenceRates = Object.freeze({ base: 0.09, lift: 0.74 });

/** Sweep each row from a real ocean cell, spending moisture as air crosses land. */
export function windRain(
  heights: ArrayLike<number>,
  width: number,
  wind: Static<typeof windOrigin>,
  rates: { base: number; lift: number } = referenceRates
) {
  if (!Number.isInteger(width) || width <= 0 || heights.length % width !== 0)
    throw new RangeError("Windward needs complete rows of positive width.");
  const water = new Uint8Array(heights.length);
  const direction = wind === "west" ? 1 : -1;
  for (let row = 0; row < heights.length; row += width) {
    let sea = 0;
    while (sea < width && heights[row + sea] > 0) sea++;
    if (sea === width) continue; // No ocean on this row, no moisture supply.
    let vapor = 1;
    for (let k = 1; k < width; k++) {
      const i = row + ((sea + width + direction * k) % width);
      const z = heights[i];
      if (z <= 0) {
        vapor = 1;
        continue;
      }
      const fall = vapor * clamp01(rates.base + rates.lift * z);
      vapor -= fall;
      water[i] = Math.round(200 * clamp01(2 * fall)); // Rain index, 0–200.
    }
  }
  return water;
}

export const fields = { ridge: ridge.contract.provides[0], rain: grid("rain", { water: "u8" }) };
type World = { [K in keyof typeof fields]: ArtifactReadValueOf<(typeof fields)[K]> };

export const rainLayer: NonNullable<StepFacets<unknown, World["rain"]>["viz"]> = ({
  observation,
  dimensions,
}) => [
  {
    kind: "grid",
    spaceId: "tile.hexOddR",
    dataTypeKey: "windward.rain",
    dims: dimensions,
    meta: { label: "Rain index" },
    field: {
      format: "u8",
      values: observation.water,
      valueSpec: { scale: "linear", domain: { kind: "explicit", min: 0, max: 200 } },
    },
  },
];

function terrain(height: number) {
  if (height <= 0) return height < -0.14 ? "Ocean" : "Coast";
  if (height > 0.85) return "Mountainous";
  return height > 0.55 ? "Rough" : "Flat";
}

/** The last step proposes the same rain values that the layer exposes. */
export const propose = mapEffect<World>(({ ridge, rain }, { dimensions: { width } }) => ({
  cell(i) {
    const z = ridge.height[i];
    const wet = rain.water[i];
    return {
      region: z <= 0 ? -1 : i % width < width / 2 ? 1 : 2,
      terrain: terrain(z),
      biome: z <= 0 ? "Ocean" : wet > 100 ? "Grassland" : wet > 30 ? "Plains" : "Desert",
      elevation: Math.max(0, Math.round(z * 450)),
      rain: wet,
    };
  },
}));

export const metadata = {
  id: "windward",
  name: "Windward",
  description: "Reverse the wind across two ridges.",
  authors: "MapGen",
  sortIndex: 514,
  latitudeBounds,
} as const;
