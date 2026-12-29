import { checkSettings } from "./check-settings.js";
import { configure } from "./configure.js";
import { start } from "./start.js";
import { status } from "./status.js";
import { stop } from "./stop.js";

export const contract = { status, checkSettings, configure, start, stop };
