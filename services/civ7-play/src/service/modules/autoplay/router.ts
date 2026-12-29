import { checkSettings } from "./router/check-settings.js";
import { configure } from "./router/configure.js";
import { start } from "./router/start.js";
import { status } from "./router/status.js";
import { stop } from "./router/stop.js";

export const router = { status, checkSettings, configure, start, stop };
