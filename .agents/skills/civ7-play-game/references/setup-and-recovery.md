# Check the current player and recover an uncertain outcome

## Readiness

Use the [game commands](../../../../docs/system/cli/OPERATIONS.md#game-commands)
to match the game, player and turn. Read access can support a recommendation.
It cannot grant permission to send an action. If the realm, boot or connection
epoch changed, reestablish the target before interpreting a fresh observation.

## Connection Failure

For a missing game or an unavailable connection, [check the app and Tuner](../../civ7-operational-debugging/references/firetuner-runtime.md).
If connected, distinguish Controller observations from Play’s classification.
A shell or loading screen cannot establish whose turn it is.

## Blocked Turn Completion

Follow [Check end-turn readiness](../../../../docs/system/cli/OPERATIONS.md#check-end-turn-readiness).
A refusal may give no list of blockers. Inspect only what priorities
and notifications expose. If you cannot identify the original target,
leave the outcome unknown even when the turn number has changed.

## Uncertain Action

For a shared [session action](../../civ7-operational-debugging/references/debugging-workflow.md#a-session-action-lost-its-reply),
recover the Operations receipt first. A new observation cannot replace it.
Keep the original operation ID and any no-repeat key. Report what was
dispatched, what was confirmed and what remains unresolved. Never repeat a
possibly dispatched action to check its status.

## When to stop

Stop at the requested turn or consultation point, an unresolved high-impact
decision, a second refusal, or an action the CLI cannot perform. Report the
goal, observed situation and missing operation. Only for a separate request
to launch or leave a game, [choose the supported game action](../../civ7-operational-debugging/references/graceful-exit.md).
