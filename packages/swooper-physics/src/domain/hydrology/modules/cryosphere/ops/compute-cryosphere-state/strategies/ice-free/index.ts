import { createStrategy } from "@civ7/mapgen-core/authoring";
import ComputeCryosphereStateContract from "../../contract.js";
import iceFreeDefinition from "./config.js";

/** A disabled cryosphere stays ice-free even at the coldest admitted temperature. */
const iceFreeStrategy = createStrategy(ComputeCryosphereStateContract, iceFreeDefinition, {
  run: ({ width, height }, { baseAlbedo }) => {
    const size = width * height;
    return {
      snowCover: new Uint8Array(size),
      seaIceCover: new Uint8Array(size),
      albedo: new Uint8Array(size).fill(baseAlbedo),
      freezeIndex: new Float32Array(size),
      groundIce01: new Float32Array(size),
      permafrost01: new Float32Array(size),
      meltPotential01: new Float32Array(size),
    };
  },
});

export default iceFreeStrategy;
