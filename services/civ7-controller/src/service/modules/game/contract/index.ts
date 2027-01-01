import { autoplayConfigure } from "./autoplay-configure.js";
import { autoplayObserve } from "./autoplay-observe.js";
import { autoplayStart } from "./autoplay-start.js";
import { autoplayStop } from "./autoplay-stop.js";
import { beginObserve } from "./begin-observe.js";
import { beginSend } from "./begin-send.js";
import { cityReady } from "./city-ready.js";
import { mapGrid } from "./map-grid.js";
import { mapSummary } from "./map-summary.js";
import { mapVisibility } from "./map-visibility.js";
import { notificationsObserve } from "./notifications-observe.js";
import { restartObserve } from "./restart-observe.js";
import { restartSend } from "./restart-send.js";
import { returnToMenuObserve } from "./return-to-menu-observe.js";
import { returnToMenuSend } from "./return-to-menu-send.js";
import { sessionObserve } from "./session-observe.js";
import { turnObserve } from "./turn-observe.js";
import { turnSend } from "./turn-send.js";
import { unitPath } from "./unit-path.js";
import { unitReady } from "./unit-ready.js";

export const contract = {
  sessionObserve,
  turnObserve,
  unitPath,
  unitReady,
  cityReady,
  mapGrid,
  mapSummary,
  mapVisibility,
  notificationsObserve,
  beginObserve,
  returnToMenuObserve,
  restartObserve,
  beginSend,
  returnToMenuSend,
  restartSend,

  turnSend,
  autoplayObserve,
  autoplayConfigure,
  autoplayStart,
  autoplayStop,
};
