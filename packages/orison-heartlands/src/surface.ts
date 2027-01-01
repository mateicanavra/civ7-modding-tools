import type { World } from "./recipe.js";

type Surface = World["chart"] &
  World["rivers"] &
  World["forestCover"] &
  World["plants"] &
  World["districts"];

/** Expose the final plot fields by reference for proposals and forecasts. */
export function surface({ chart, rivers, forestCover, plants, districts }: World): Surface {
  return { ...chart, ...forestCover, ...rivers, ...plants, ...districts };
}
