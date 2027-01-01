import { beginReceipt } from "./router/begin-receipt.js";
import { prepareBegin } from "./router/prepare-begin.js";
import { prepareReturnToMenu } from "./router/prepare-return-to-menu.js";
import { restartReceipt } from "./router/restart-receipt.js";
import { restartTarget } from "./router/restart-target.js";
import { returnToMenuReceipt } from "./router/return-to-menu-receipt.js";
import { sendBegin } from "./router/send-begin.js";
import { sendRestart } from "./router/send-restart.js";
import { sendReturnToMenu } from "./router/send-return-to-menu.js";

export const router = {
  prepareBegin,
  sendBegin,
  beginReceipt,
  restartTarget,
  sendRestart,
  restartReceipt,
  prepareReturnToMenu,
  sendReturnToMenu,
  returnToMenuReceipt,
};
