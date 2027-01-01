import { exitToDesktop } from "./exit-to-desktop.js";
import { mapEligibility, mapSelection } from "./map-selection.js";
import { moduleStatus } from "./module-status.js";
import { sessionObserve } from "./session-observe.js";

import {
  hostStart,
  namedApply,
  namedHost,
  namedInspect,
  setupApply,
  setupInspect,
} from "./start.js";

export const contract = {
  sessionObserve,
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
