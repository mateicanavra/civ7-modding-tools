import { configure } from "./router/configure.js";
import { start } from "./router/start.js";
import { startReceipt } from "./router/start-receipt.js";
import { status } from "./router/status.js";
import { stop } from "./router/stop.js";
export const router = { status, configure, start, startReceipt, stop };
