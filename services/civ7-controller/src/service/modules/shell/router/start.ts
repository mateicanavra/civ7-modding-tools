import { applySetup, hostGame, inspect } from "../model/policy/index.js";
import { module } from "../module.js";

export const setupInspect = module.setupInspect.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const evidence = inspect(document, context.current, input.setup);
  if (!evidence) throw errors.UNAVAILABLE();
  return { boot, evidence };
});

export const setupApply = module.setupApply.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const receipt = applySetup(document, context.current, input);
  if (!receipt) throw errors.UNAVAILABLE();
  return { boot, receipt };
});

export const hostStart = module.hostStart.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const receipt = hostGame(document, context.current, input);
  if (!receipt) throw errors.UNAVAILABLE();
  return { boot, receipt };
});
export const namedInspect = module.namedInspect.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const evidence = inspect(document, context.current, input.setup);
  if (typeof evidence === "string") throw errors.UNAVAILABLE({ data: { check: evidence } });
  return { boot, evidence };
});

export const namedApply = module.namedApply.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const receipt = applySetup(document, context.current, input);
  if (!receipt) throw errors.UNAVAILABLE();
  return { boot, receipt };
});

export const namedHost = module.namedHost.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const receipt = hostGame(document, context.current, input);
  if (!receipt) throw errors.UNAVAILABLE();
  return { boot, receipt };
});
