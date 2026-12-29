import { autoplayState } from "../model/policy/index.js";
import { module } from "../module.js";

export const autoplayObserve = module.autoplayObserve.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "game" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const evidence = autoplayState(document);
  if (!evidence) throw errors.UNAVAILABLE();
  return { boot, evidence };
});
