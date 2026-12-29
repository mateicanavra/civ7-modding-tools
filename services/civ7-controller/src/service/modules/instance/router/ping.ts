import { module } from "../module.js";

/** Recheck after the oRPC handoff and sample activity without another asynchronous boundary. */
export const ping = module.ping.handler(({ context, input, errors }) => {
  const document = context.instance();
  if (!document || document.realm !== input.realm || !document.boot) throw errors.WRONG_DOCUMENT();
  const { realm, boot } = document;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  if (realm === "shell") return { realm, boot };
  let gameActive: unknown;
  try {
    gameActive = document.manager?.isGameActive();
  } catch {
    throw errors.ACTIVITY_UNAVAILABLE({ data: { observedBoot: boot } });
  }
  if (typeof gameActive !== "boolean") {
    throw errors.ACTIVITY_UNAVAILABLE({ data: { observedBoot: boot } });
  }
  return { realm, boot, gameActive };
});
