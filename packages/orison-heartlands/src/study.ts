import { defineHeartlands } from "./definition.js";
import { inspectHeartlands } from "./inspection.js";

/** Only the offline catalog loads the forecast and inspection lenses. */
const definition: ReturnType<typeof defineHeartlands> = defineHeartlands(inspectHeartlands);

export default definition;
