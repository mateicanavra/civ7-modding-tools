import { mapEligibility, mapSelection } from "./map-selection.js";
import { moduleStatus } from "./module-status.js";

import {
  hostStart,
  namedApply,
  namedHost,
  namedInspect,
  setupApply,
  setupInspect,
} from "./start.js";

export const contract = {
  mapSelection,
  mapEligibility,
  moduleStatus,
  setupInspect,
  setupApply,
  namedApply,
  namedInspect,
  namedHost,
  hostStart,
};
