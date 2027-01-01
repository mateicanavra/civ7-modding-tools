# Diagnose a Tuner or Controller read

Use the [game command guide](../../../../docs/system/cli/OPERATIONS.md#game-commands)
for endpoint configuration, flags and current limits. Use the built CLI
on the authorized game host. Select only the read the question requires.

| Question | Read | Limit |
| --- | --- | --- |
| Is Civ running, loading or at the menu? | [`civ7 game status --session --json`](../../../../docs/system/cli/OPERATIONS.md#inspect-the-current-session) | A successful read can mean zero processes. Check the process, Tuner and Controller facts separately. |
| Is a scripting state advertised? | `civ7 game health --json` | Discovery can succeed in the menu. |
| Can the active game document report a turn? | `civ7 game status --json` | A verified turn can have an unassigned local player. |
| What does the shared daemon report? | `civ7 game operations current --json` | Requires the authenticated Local API. Check the daemon instance and observation time. |

## Discovery succeeds but the read fails

1. Check the [socket provider](../../../../resources/civ7-tuner/providers/local-socket/AGENTS.md)
   for connection, interruption and release evidence. After reconnect,
   discard previous session observations. After a game transition,
   rediscover the target even if the connection survived.
2. Match the Controller realm, boot, operation and request to the response.
   A Tuner connection epoch and a UI document boot identify different
   lifetimes. A ticket or a ready response can still contain an invalid
   reply. Check the [Controller completion path](../../../../docs/projects/civ7-capability-realization/native-execution.md#controller-discriminate-three-boundaries).
3. If the target changed, discard stale evidence. If an action may have
   run, leave it uncertain and reconcile through the original owner.
   Never resend it as a connectivity test.
4. If Controller succeeded, inspect the applicable Play or Operations
   decision. A valid observation does not grant permission to act.

If a binding appears to be missing, compare the pinned source, realm
and [generated declaration coverage](../../../../docs/projects/civ7-capability-realization/native-execution.md#what-the-generator-knows).
The [emitted module tests](../../../../apps/civ7-controller-mod/test/runtime/realm.test.ts)
can isolate a fixture failure. Only a matching game observation can
establish native availability. Use the host's public clients. Do not
open a second socket or send diagnostic expressions into the game.
