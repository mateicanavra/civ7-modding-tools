import { cancel } from "./router/cancel.js";
import { diagnostics } from "./router/diagnostics.js";
import { start } from "./router/start.js";
import { status } from "./router/status.js";
export const router = { start, status, cancel, diagnostics };
