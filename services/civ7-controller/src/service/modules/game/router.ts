import { autoplayConfigure } from "./router/autoplay-configure.js";
import { autoplayObserve } from "./router/autoplay-observe.js";
import { autoplayStart } from "./router/autoplay-start.js";
import { autoplayStop } from "./router/autoplay-stop.js";
import { beginObserve } from "./router/begin-observe.js";
import { beginSend } from "./router/begin-send.js";
import { cityReady } from "./router/city-ready.js";
import { mapGrid } from "./router/map-grid.js";
import { mapSummary } from "./router/map-summary.js";
import { mapVisibility } from "./router/map-visibility.js";
import { notificationsObserve } from "./router/notifications-observe.js";
import { restartObserve } from "./router/restart-observe.js";
import { restartSend } from "./router/restart-send.js";
import { returnToMenuObserve } from "./router/return-to-menu-observe.js";
import { returnToMenuSend } from "./router/return-to-menu-send.js";
import { sessionObserve } from "./router/session-observe.js";
import { turnObserve } from "./router/turn-observe.js";
import { turnSend } from "./router/turn-send.js";
import { unitPath } from "./router/unit-path.js";
import { unitReady } from "./router/unit-ready.js";

export const router = {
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
