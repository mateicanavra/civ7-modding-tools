import { exitToDesktop } from "./router/exit-to-desktop.js";
import { mapEligibility, mapSelection } from "./router/map-selection.js";
import { moduleStatus } from "./router/module-status.js";

import {
  hostStart,
  namedApply,
  namedHost,
  namedInspect,
  setupApply,
  setupInspect,
} from "./router/start.js";

export const router = {
  exitToDesktop,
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
