---
name: civ7-play-game
description: |
  Use in a running Civ7 game for "can I end this turn?", "what is blocking my turn?", "inspect my city", "preview this unit’s path", "what can I see?" or "play through turn N". The CLI supports observations and readiness checks. Stop at an unsupported action. For lost session action or autoplay replies use civ7-operational-debugging.
---

# Civ7 Play Game

## Purpose

Inspect an already-running game and check the next decision through Play.
The `game play` commands support observations, movement previews and turn readiness.
It refuses `game play end-turn --send` before connecting. No gameplay read
authorizes a write. Stop when a step lacks a public command and report the
[missing capability](../../../docs/system/cli/OPERATIONS.md#legacy-game-commands).

The ownership chain matters:

```text
terminal actor
  -> game-play CLI projection
  -> public play client
  -> actor-facing observation/check/request/reconciliation policy
  -> public controller client
  -> exact native fact or operation
  -> play-owned outcome and next action
  -> CLI projection
```

The CLI is self-describing. Candidate reads provide the exact component ids,
types, coordinates, and action descriptors needed by checks and requests. Echo
those values; never invent them.

## Use This For

- Reviewing a live turn, notifications, a ready unit or a ready city.
- Asking what to do next from the play-owned priority and planning views.
- Reconciling an uncertain action without repeating it.

## Non-Goals

- Launching Civ7, preparing setup, deploying mods, inspecting logs, or probing
  raw Tuner state. Use `civ7-operational-debugging` for those tasks.
- For map generation, use `civ7-mapgen-workstream`. To launch a draft,
  follow [Studio Play setup](../civ7-operational-debugging/references/debugging-workflow.md#studio-play-is-unavailable).
  [Civ 7 Operations](../../../services/civ7-operations/AGENTS.md) owns the request and recovery.
- For a lost [session action reply](../civ7-operational-debugging/references/debugging-workflow.md#a-session-action-lost-its-reply), recover the Operations receipt.
- For a [service or caller grant](../civ7-architecture-authority/references/service-callers.md#check-the-grant), inspect the managed view.
- Bypassing a missing actor-facing command with raw execution.

## Establish The Current Command Surface

From a [built checkout](../../../docs/system/cli/OPERATIONS.md#build-and-discovery), run at the repo root:

```bash
bun apps/cli/bin/run.js game --help
bun apps/cli/bin/run.js game play --help
```

Then ask the selected leaf for `--help`. The source-of-truth command tree is
`plugins/cli/topics/game/src/commands/game`. The app supplies bound public
clients; commands do not select providers or construct live state.

Use the globally linked `civ7` executable only after the current `civ7-cli` Nx
project confirms and runs its link target.

## Inspect a turn

1. Check the active game and player through the [game commands](../../../docs/system/cli/OPERATIONS.md#game-commands).
   An advertised Tuner state alone cannot establish either.
2. Use the installed play shortcuts to find the relevant observation.
   Inspect a blocker, ready unit or city only while the target is current.
3. For a movement preview, use the observed unit ID and an explicit
   destination. A visible path cannot establish legality or arrival.
4. For “Can I end this turn?”, check the leaf help. With an authorized
   read, use `bun apps/cli/bin/run.js game play end-turn --json`.
   Report readiness, any observed blocker or why readiness is unknown.
   If Play reports `turn-complete-sent`, reconcile the existing action.
   For “End it if ready”, leave the action to the player. Do not try
   `--send` or substitute autoplay.

See `references/turn-loop.md` for the evidence a full turn would require.

## Mutation Discipline

- Read -> choose -> check -> request -> reconcile.
- One mutation at a time.
- Preserve any operation or no-repeat key returned by play.
- Treat `refused`, `uncertain`, stale, partial, and unavailable as real outcomes.
- If dispatch may have occurred, follow the returned reconciliation/next-action
  guidance. Never repeat the mutation merely because confirmation is missing.
- Stop when the public actor-facing surface does not expose the required
  operation. Report the gap instead of reaching into the controller or
  the Tuner resource.

## Reference Map

| Reference | Open when |
| --- | --- |
| `references/turn-loop.md` | Identifying missing evidence or actions in a turn |
| `references/command-reference.md` | Discovering command families and applying read-to-action value flow |
| `references/setup-and-recovery.md` | The session is unavailable, not playable, not your turn, blocked, or uncertain |
| `references/strategy.md` | Choosing among lawful options without hard-coding patch-sensitive numbers |

## Invariants

<invariants>
<invariant name="play-owns-actor-meaning">Gameplay observation, checks, requests, reconciliation, no-repeat policy, and next-action meaning belong to Play, not the controller or CLI.</invariant>
<invariant name="play-consumes-public-controller">Play consumes only the public controller client. It never receives Tuner, window capture, provider state, transport, arbitrary JavaScript, or private controller source.</invariant>
<invariant name="discover-command-before-use">Confirm every command and flag from the current game topic and leaf help before use.</invariant>
<invariant name="never-invent-values">Echo ids, types, coordinates, actions, and operation keys from current reads. Never guess or hand-compute them.</invariant>
<invariant name="check-before-request">Validate a mutation before sending it unless the current procedure explicitly defines a single atomic request flow.</invariant>
<invariant name="reconcile-before-repeat">Uncertain dispatch is reconciled through fresh Play/controller facts before any retry.</invariant>
<invariant name="no-raw-bypass">A missing named play action is reported as a capability gap; raw execution is not a gameplay fallback.</invariant>
<invariant name="human-boundaries-hold">Stop at the requested turn, a requested consultation point, a twice-refused action, or an unresolved high-impact decision.</invariant>
</invariants>
