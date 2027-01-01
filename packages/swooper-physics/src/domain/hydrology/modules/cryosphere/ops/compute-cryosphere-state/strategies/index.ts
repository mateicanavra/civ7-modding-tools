import iceFree from "./ice-free/index.js";
import temperatureThresholds from "./temperature-thresholds/index.js";

/** Standard selects one coherent state for all frozen-water products. */
export default [temperatureThresholds, iceFree] as const;
