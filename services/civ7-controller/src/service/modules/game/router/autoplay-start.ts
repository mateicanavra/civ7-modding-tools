import { autoplayState, changeAutoplay, matches } from "../model/policy/index.js";
import { module } from "../module.js";

export const autoplayStart = module.autoplayStart.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "game" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const evidence = autoplayState(document);
  if (!evidence) throw errors.UNAVAILABLE();
  if (!matches(input.expected, evidence)) throw errors.CHANGED();
  if (evidence.isActive || evidence.playerId < 0) throw errors.BLOCKED();
  const receipt = changeAutoplay(context.current, document, evidence, input.options, true);
  if (!receipt) throw errors.UNAVAILABLE();
  return { boot, receipt };
});
