import { observeSession } from "../model/policy/index.js";
import { module } from "../module.js";

export const sessionObserve = module.sessionObserve.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const evidence = observeSession(document, context.current);
  if (!evidence) throw errors.UNAVAILABLE();
  return { boot, evidence };
});
