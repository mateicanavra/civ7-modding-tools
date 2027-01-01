import { beginReceipt } from "./begin-receipt.js";
import { prepareBegin } from "./prepare-begin.js";
import { prepareReturnToMenu } from "./prepare-return-to-menu.js";
import { restartReceipt } from "./restart-receipt.js";
import { restartTarget } from "./restart-target.js";
import { returnToMenuReceipt } from "./return-to-menu-receipt.js";
import { sendBegin } from "./send-begin.js";
import { sendRestart } from "./send-restart.js";
import { sendReturnToMenu } from "./send-return-to-menu.js";

export const contract = {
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
