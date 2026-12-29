import { notificationsObserve as read } from "../model/policy/index.js";
import { module } from "../module.js";

export const notificationsObserve = module.notificationsObserve.handler(
  ({ context, input, errors }) => {
    const document = context.current();
    if (document?.realm !== "game" || !document.boot) throw errors.WRONG_DOCUMENT();
    const boot = document.boot;
    if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
    const evidence = read(document, input.query, context.current);
    if (!evidence) throw errors.UNAVAILABLE();
    return { boot, evidence };
  }
);
