import { autoplayConfigure } from "./autoplay-configure.js";
import { autoplayObserve } from "./autoplay-observe.js";
import { autoplayStart } from "./autoplay-start.js";
import { autoplayStop } from "./autoplay-stop.js";
import { cityReady } from "./city-ready.js";
import { mapGrid } from "./map-grid.js";
import { mapSummary } from "./map-summary.js";
import { mapVisibility } from "./map-visibility.js";
import { notificationsObserve } from "./notifications-observe.js";
import { turnObserve } from "./turn-observe.js";
import { turnSend } from "./turn-send.js";
import { unitPath } from "./unit-path.js";
import { unitReady } from "./unit-ready.js";

export const contract = {
  turnObserve,
  unitPath,
  unitReady,
  cityReady,
  mapGrid,
  mapSummary,
  mapVisibility,
  notificationsObserve,

  turnSend,
  autoplayObserve,
  autoplayConfigure,
  autoplayStart,
  autoplayStop,
};
