import { requestExit } from "../model/policy/index.js";
import { module } from "../module.js";

export const exitToDesktop = module.exitToDesktop.handler(async ({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "shell" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const receipt = await requestExit(document, input.requestId, context.current);
  if (!receipt) throw errors.UNAVAILABLE();
  return { boot, receipt };
});
