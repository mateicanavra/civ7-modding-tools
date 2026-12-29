import type { TurnEvidence } from "@civ7/controller-wire";

export function available(before: TurnEvidence) {
  return (
    before.hasSentTurnComplete === false &&
    before.canEndTurn === true &&
    before.canUnreadyTurn === false &&
    before.autoplayActive === false &&
    before.endTurnDisabled === false
  );
}
