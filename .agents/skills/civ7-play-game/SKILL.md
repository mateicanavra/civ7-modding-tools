---
name: civ7-play-game
description: |
  Use in a running Civ7 game for "can I end this turn?", "did it already send my end turn?", "what is blocking my turn?", "inspect my city", "preview this unit’s path", "what can I see?" or "play through turn N". The CLI supports observations and readiness checks. Stop at an unsupported action. For lost session action or autoplay replies use civ7-operational-debugging.
---

# Inspect a player decision

Start with an already running game and an authorized read. The CLI offers
observations, movement previews and a turn readiness check. **Play** in
Studio [starts a draft](../civ7-operational-debugging/references/debugging-workflow.md#studio-play-is-unavailable).
For a lost session or autoplay reply, [recover the Operations request](../civ7-operational-debugging/SKILL.md).

## Inspect a turn

1. [Build or locate the current CLI](../../../docs/system/cli/OPERATIONS.md#build-and-discovery).
   Check `bun apps/cli/bin/run.js game play --help` and the exact leaf’s
   help. Use only commands and flags offered by that build.
2. Confirm the intended game, player and turn with the [game commands](../../../docs/system/cli/OPERATIONS.md#game-commands).
   If access, realm, boot or player changed, [recheck the target](references/setup-and-recovery.md).
   A responsive Tuner alone cannot establish readiness.
3. Use priorities and notifications to choose a relevant inspection.
   Preserve partial coverage and unknowns. For a path preview, use the
   observed unit ID and an explicit destination. A drawn path cannot
   prove movement is legal or the unit arrived. Never invent missing IDs
   or coordinates.
4. For “Can I end this turn?”, [interpret the readiness check](../../../docs/system/cli/OPERATIONS.md#check-end-turn-readiness).
   Read status and reason together. `not-dispatched` describes this read.
   For `guarded` with `turn-complete-sent`, check the same player and target
   for advancement without repeating the action. Even when ready, leave the
   action to the player. Never substitute autoplay or try `--send`.

## When the player asks for more

For a recommendation, [weigh the observed choices](references/strategy.md)
against the player’s goals. Stop for high-impact decisions that need
consultation. For “play through turn N”, stop at the first missing action
or the requested limit. Report the situation, evidence, missing capability
and [available alternatives](../../../docs/system/cli/OPERATIONS.md#legacy-game-commands).

Play owns decisions and reconciliation. The Controller supplies native
facts. Do not substitute raw Tuner calls or private operations for a missing
command. A [client grant](../civ7-architecture-authority/references/service-callers.md#check-the-grant)
does not authorize an action on the player’s behalf.
