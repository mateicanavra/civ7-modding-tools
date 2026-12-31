import { mapEligibility as inspect, mapSelection as read } from "../model/policy/index.js";
import { module } from "../module.js";

export const mapSelection = module.mapSelection.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const evidence = read(document, context.current);
  if (!evidence) throw errors.UNAVAILABLE();
  return { boot, evidence };
});

export const mapEligibility = module.mapEligibility.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const evidence = inspect(document, context.current, input.query.desiredScript);
  if (!evidence) throw errors.UNAVAILABLE();
  return { boot, evidence };
});
