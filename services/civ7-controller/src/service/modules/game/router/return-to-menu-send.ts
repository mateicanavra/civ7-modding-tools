import { sendReturnToMenu } from "../model/policy/index.js";
import { module } from "../module.js";

export const returnToMenuSend = module.returnToMenuSend.handler(
  async ({ context, input, errors }) => {
    const document = context.current();
    if (document?.realm !== "game" || !document.boot) throw errors.WRONG_DOCUMENT();
    const boot = document.boot;
    if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
    const receipt = await sendReturnToMenu(
      document,
      input.requestId,
      input.expected,
      context.current
    );
    if (!receipt) throw errors.UNAVAILABLE();
    if (receipt === "changed") throw errors.CHANGED();
    if (receipt === "blocked") throw errors.BLOCKED();
    return { boot, receipt };
  }
);
