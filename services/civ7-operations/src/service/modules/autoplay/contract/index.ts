import { configure } from "./configure.js";
import { start } from "./start.js";
import { startReceipt } from "./start-receipt.js";
import { status } from "./status.js";
import { stop } from "./stop.js";
export const contract = { status, configure, start, startReceipt, stop };
