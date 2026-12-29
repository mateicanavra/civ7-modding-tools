import { matches, turnState } from "../model/policy/index.js";
import { module } from "../module.js";

export const turnSend = module.turnSend.handler(({ context, input, errors }) => {
  const document = context.current();
  if (document?.realm !== "game" || !document.boot) throw errors.WRONG_DOCUMENT();
  const boot = document.boot;
  if (boot !== input.expectedBoot) throw errors.REPLACED({ data: { actualBoot: boot } });
  const evidence = turnState(document);
  if (!evidence) throw errors.UNAVAILABLE();
  if (!matches(input.expected, evidence)) throw errors.CHANGED();
  if (
    evidence.playerId < 0 ||
    evidence.hasSentTurnComplete ||
    !evidence.canEndTurn ||
    evidence.canUnreadyTurn ||
    evidence.autoplayActive ||
    evidence.endTurnDisabled
  )
    throw errors.BLOCKED();
  // The panel's private force path is not an ordinary end-turn operation.
  // No qualified public send has been established for this build.
  throw errors.UNAVAILABLE();
});
