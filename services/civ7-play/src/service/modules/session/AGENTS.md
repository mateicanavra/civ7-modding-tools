# Session

Operations admits one action and binds the player and game. Require read
permission and the named action's own grant. Recheck the same target with
the action's dedicated Controller observation before one conditional send.

- Begin requires the participant to be waiting for manual readiness.
  A map summary or a prior Host or Restart cannot establish readiness.
- Restart checks eligibility on the selected game. Never follow it with Begin.
- Return to Menu requires the same participant and reviewed turn in an
  eligible single-player game. Never continue to another launch.

Preserve the request ID. A matched dispatch establishes only that the call
was sent. Leave a lost or unrelated reply unresolved for Operations to
reconcile. Never infer arrival or repeat a possible effect.
