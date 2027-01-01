# Manage a Civ VII session

Use the [built CLI](overview.md#run-your-first-command). Choose one action
for the current state. These steps can change the game.

| Starting point | Action |
| --- | --- |
| Civ VII is stopped on macOS | [Ask Steam to launch it](#launch-civ-vii-on-macos) |
| Main menu, installed map | [Prepare Start and review the setup](#start-an-installed-single-player-map) |
| Main menu, unsaved Studio draft | [Use Play in Studio](../../../apps/mapgen-studio/README.md#local-draft-session) |
| Loaded game waiting for the player | [Check manual Begin](#confirm-begin-game-separately) |
| In a match | [Leave for the menu](#leave-a-single-player-game-for-the-main-menu) or [restart the current map](#request-one-single-player-restart) |
| Main menu, ready to close Civ VII | [Request Exit once](#exit-civ-vii-from-the-main-menu) |
| Missing autoplay reply | [Review the original start](#review-an-autoplay-start) |

Except for Launch, these operations use the [shared Local API](OPERATIONS.md#check-shared-activity).
[Check the session](game-observations.md#inspect-the-current-session) before
choosing a new action. The examples use a POSIX shell, `mktemp` and `jq`.
Run one block at a time. Keep the preparation file with the complete
`result.request` and the shell variables between steps.

**Lost a reply to Start, Begin, Return to Menu, Restart or Exit?** Skip
preparation. In that action's section, look up the original request with
`--receipt`. Without it, leave the outcome unknown. Never resend as a test.
Autoplay uses a [separate request ID](#review-an-autoplay-start).
For a Studio submission, [recover the original attempt](OPERATIONS.md#check-shared-activity).

## Launch Civ VII on macOS

`civ7 game launch` asks Steam to open Civ VII once if the application is
stopped. It requires neither Studio nor a Tuner connection. Use
`civ7 game launch --json` for automation.

| `result.status` | Exit code | What the operator knows |
| --- | --- | --- |
| `requested` | 0 | macOS accepted the Steam handoff. Check the main menu separately. |
| `already-running` | 1 | Civ VII was already running. The CLI skipped the launch. |
| `unsupported` | 1 | The current host does not support this launcher. |
| `failed` | 1 | The CLI could not establish that Civ VII was stopped or the handoff failed. |
| `unknown` | 1 | The handoff may have occurred. Inspect Steam and Civ VII before deciding what to do. |

Only `requested` sets `ok` to true. Never retry automatically. Launching
the application selects no map and sends no Begin notification.
[Inspect the current session](game-observations.md#inspect-the-current-session) separately.

## Start an installed single-player map

Use the [authenticated Local API](OPERATIONS.md#check-shared-activity)
with Civ VII at the **main menu**.
Stay there while preparing and confirming Start. Leave single-player setup
and leader selection closed.

For a Studio draft, use **Play** in Studio. `game start` accepts an
independently installed named map. It rejects the Controller ID even
when you pass `--map-id studio-run`.

Use the installed mod's manifest ID. If it registers one map, the mod ID
alone selects it. For a catalog, also pass the exact map configuration ID
with `--map-id`. For example, `--mod-id swooper-maps --map-id sundered-archipelago`
selects the registration `{swooper-maps}/maps/sundered-archipelago.js`.
For the [optional map pack](OPERATIONS.md#map-releases), use
`--mod-id civ7-map-pack --map-id orison-heartlands` to select
`{civ7-map-pack}/maps/orison-heartlands.js` from the pack. An ambiguous
mod ID stops preparation. Paths, script names and localized labels are
not accepted.

Prepare the selection without changing setup. Both seeds are required signed
32-bit integers, including zero. Use the native size identifier. The game
determines the roster for the size.

```sh
start_record=$(mktemp) &&
  printf 'Keep %s for receipt checks\n' "$start_record" &&
  civ7 game start --mod-id orison-heartlands --size MAPSIZE_LARGE \
    --map-seed=-1486618096 --game-seed 0 --json > "$start_record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$start_record"
```

Stop if preparation fails. A verified shell refusal exits 1 with
`result.status` set to `unavailable` and no request to send. Report the
check code in `result.reason`, for example `size-defaults`. The code
`shell-unavailable` means the shell did not identify the failed check.

On success, review the mod ID, optional map ID, size, signed
seeds, `expectedTarget.mapScript` and shell target in the saved request.
The inventory digest covers the whole installed mod, including sibling maps.
Changing any file requires fresh preparation before a new launch. The digest
does not establish that the installation matches a published release.

To apply the settings and request Host once, use the complete request.

```sh
request=$(jq -ec '.result.request' "$start_record") &&
  civ7 game start --send "$request" --json
```

**Setup may change even when Host fails.** If you lose the reply, keep the
original file. Look up the request under the same Local API identity without
preparing or sending again.

```sh
request=$(jq -ec '.result.request' "$start_record") &&
  civ7 game start --receipt "$request" --json
```

Read the following fields together under `result` on send or receipt.

| Field | Meaning |
| --- | --- |
| `setupWrites` | `none`, `possible` or `observed` reports what is known about changes to setup. |
| `host` | `withheld` means the daemon stopped before Host. `returned-false` and `returned-true` report the native return value. `unknown` leaves dispatch unresolved. |
| `mapScript` | When available, the registered script selected by the daemon. |
| `reason` | The outcome or the reason the command stopped. |

Only `returned-true` exits 0 for send or receipt. It cannot confirm that
the new game loaded. All other outcomes exit 1. A missing or mismatched
response leaves the effects unknown. Invalid flags or request JSON exit 2
before contacting the daemon. On exit 2 read stderr and skip JSON parsing.

If Host remains `unknown`, do not repeat Start. Once the local player can
be verified, run [`civ7 game map summary --json`](game-observations.md#recover-the-current-map-and-game-seeds).
Compare the configured script and both signed seeds with the saved Start
request. The summary shows the current game. It cannot attribute that
game to this request. Start never presses Begin.

## Confirm Begin Game separately

Use `game begin` only when a loaded single-player game is waiting for
manual confirmation. A successful Host call, a loading log entry or a
waiting state in a map summary cannot authorize this action. Start and
Restart never send Begin.

Ask the shared Local API for a fresh game target. This read checks the
local participant and manual readiness independently of the turn controls.

```sh
begin_record=$(mktemp) &&
  printf 'Keep %s for receipt checks\n' "$begin_record" &&
  civ7 game begin --json > "$begin_record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$begin_record"
```

Stop if no request is available. Verify the game document and daemon
before you confirm. A saved Start or Restart request cannot be used here.

```sh
request=$(jq -ec '.result.request' "$begin_record") &&
  civ7 game begin --send "$request" --json
```

If the reply is lost, check the same request without sending again.

```sh
request=$(jq -ec '.result.request' "$begin_record") &&
  civ7 game begin --receipt "$request" --json
```

For send or receipt, `result.dispatch` equal to `sent` (exit 0) confirms
only the readiness notification. Stop on `not-dispatched` or `indeterminate`
(exit 1). A missing receipt leaves the original send unresolved. Invalid
requests exit 2 before connecting.

To check whether play started, run [`civ7 game map summary --json`](game-observations.md#recover-the-current-map-and-game-seeds).
Require a confirmed read with `result.value.target` matching the saved Begin
request’s `expectedTarget.target` and `result.value.loadingState` equal to
`GameStarted`. This can confirm play even when dispatch remains indeterminate.
Do not resend Begin if the game is waiting or the target differs.

## Leave a single-player game for the main menu

**Leaving discards unsaved progress.** Save first if needed. To play an
edited draft, return to the menu separately before requesting Play in
Studio. Restart can reuse the earlier draft. Returning to the menu does
not quit Civ VII or start another game.

Prepare through the authenticated Local API. This only reads the target.

```sh
menu_record=$(mktemp) &&
  printf 'Keep %s for receipt checks\n' "$menu_record" &&
  civ7 game return-to-menu --json > "$menu_record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$menu_record"
```

Stop if preparation fails. Check the daemon, game boot and epoch, player
and turn in `expectedTarget`. The turn cannot identify changes within it.
If the game has changed or you are unsure, stop. To leave now, pass the
complete request and explicitly accept losing unsaved progress.

```sh
request=$(jq -ec '.result.request' "$menu_record") &&
  civ7 game return-to-menu --send "$request" --discard-unsaved-progress --json
```

If the reply is lost, look up the same request without sending again.

```sh
request=$(jq -ec '.result.request' "$menu_record") &&
  civ7 game return-to-menu --receipt "$request" --json
```

On send or receipt, `result.dispatch` of `sent` (exit 0) confirms dispatch
only. `not-dispatched` and `indeterminate` exit 1. A missing receipt leaves
the outcome unknown. Do not retry. Verify the main menu directly before
choosing another action. Invalid requests or missing confirmation exit 2
before a call to the daemon.

## Request one single-player Restart

**Restart can discard progress.** Save the game first if you need to keep it.
Use the [authenticated Local API](OPERATIONS.md#check-shared-activity).
Preparing a request only reads the target. The daemon checks eligibility and competing operations when you send.

Save the preparation output before sending. This example uses `jq` and
keeps a separate file for each decision.

```sh
record=$(mktemp) &&
  printf 'Keep %s for receipt checks\n' "$record" &&
  civ7 game restart --json > "$record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$record"
```

Stop on any failure. Keep the file and its path. Review the daemon
(`expectedTarget.serverInstanceId`) and the game document
(`expectedTarget.target`, including boot and epoch). Only if you intend
to discard progress in that game, pass the entire saved request once.

```sh
request=$(jq -ec '.result.request' "$record") &&
  civ7 game restart --send "$request" --json
```

If the process stops or the reply is missing, **do not send again or
prepare a replacement**. Use the original file and the same Local API
identity to check the receipt. This lookup never requests a Restart.

```sh
request=$(jq -ec '.result.request' "$record") &&
  civ7 game restart --receipt "$request" --json
```

| `result.dispatch` for send or receipt | Meaning and next step |
| --- | --- |
| `sent` (exit 0) | The game received the Restart call. Check the game separately for a new world. |
| `not-dispatched` (exit 1) | The CLI or daemon refused this request. Review `result.reason` and the current target. |
| `indeterminate` (exit 1) | The effect is unknown. A missing or unrelated receipt cannot rule out a send. Keep the request and reconcile with the game. |

Preparation exits 0 with `result.status` equal to `prepared`, or exits 1
without a usable target. An invalid request or conflicting flags exit 2
before connecting. Inspect stderr on usage errors.

Restart does not launch the application, set seeds, press Begin or wait
for loading. A fresh [map summary](game-observations.md#recover-the-current-map-and-game-seeds)
can show the current configuration once the player is verified. It cannot
attribute that state to a particular request.

## Exit Civ VII from the main menu

At the main menu, use `civ7 game exit --now` to request Exit to Desktop
once through the [shared Local API](OPERATIONS.md#check-shared-activity). The command prepares
a request for the current shell and submits it through the same client.
The Controller checks the menu and native Exit capability at execution.
The command cannot leave a loaded game, dismiss a dialog or force quit.

For automation, keep the request before sending. This preserves the
receipt key even if the CLI stops before it prints a reply.

```sh
exit_record=$(mktemp) &&
  printf 'Keep %s for receipt checks\n' "$exit_record" &&
  civ7 game exit --json > "$exit_record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$exit_record"
```

Preparation identifies a shell. Verify the intended main menu before
using the saved request. Stop if preparation fails or the shell changes.

```sh
request=$(jq -ec '.result.request' "$exit_record") &&
  civ7 game exit --send "$request" --json
```

After a lost reply, use `civ7 game exit --receipt "$request" --json`
with the same complete request. With `--now --json`, keep `result.request`
from the response. If the whole CLI output is lost and you have no request,
check the application independently. Never repeat the send to recover it.

| `result.dispatch` | Exit code | Evidence |
| --- | --- | --- |
| `sent` | 0 | The native Exit request was issued. Check process closure separately. |
| `not-dispatched` | 1 | The request was refused or could not be sent. Inspect `result.reason`. |
| `indeterminate` | 1 | Dispatch remains uncertain. A missing receipt cannot rule out a prior send. |

A failed preparation returns `result.status: "unavailable"` and exits 1.
Invalid combinations of `--now`, `--send` and `--receipt` exit 2 before
connecting.

**If Civ stays open, stop.** Do not resend or click Exit again. On macOS
with Civ VII 1.5.1, the same menu remained interactive for over three minutes
after `sent`, with no quit dialog. In a separate test, clicking Exit once
reached the native call and left Civ VII open.

[Inspect the session](game-observations.md#inspect-the-current-session) on the same host with
`civ7 game status --session --json`. If `session.controller` reports a
matched shell, compare its `target.boot` with the saved request's
`expectedTarget.target.boot`. The same boot with
`evidence.interactiveMainMenu: true` shows that the original menu was
still interactive at the check. Report that observation with the request.
A different boot, missing evidence or a disconnect cannot establish how
the original process ended.

Before relaunching or changing settings or databases, verify independently
that the original process exited and no replacement is running. Session
status can exit 0 on Tuner discovery alone. The macOS process count gives
no process IDs.

Even a confirmed quit can crash during shutdown. Check the game's shutdown
log and the matching Steam exit code and macOS crash report before calling
it a clean exit.

## Review an autoplay start

If a start loses its reply or receives a reply for another request, keep
the original `result.requestId`. The CLI exits 1 with
`uncertain` and `noRepeat: true`. Never retry automatically. Read the recorded
outcome and check what is happening in the game.

```sh
civ7 game autoplay --action start-receipt --request-id "$request_id" --json
civ7 game autoplay --json
```

Omit `--request-id` to find the latest start that may have taken effect for
the authenticated actor and endpoint. The daemon can read its records even
when the game is offline. Exit 0 and `ok: true` mean the lookup succeeded.
Read `result.receipt.status` for the recorded outcome. Even a confirmed
receipt cannot establish whether autoplay is still active.
A null receipt means no matching record was found in scope. It cannot prove
that the game received nothing. A failed lookup exits 1. The CLI rejects
a receipt for a different requested ID or a review that names a different
start. It never substitutes the latest receipt for a failed exact lookup.

If you need to regain control, use `civ7 game autoplay --action stop --json`.
Leave player flags unset to let Play choose the trusted return player.
Check status again if the result is uncertain. Status and stop remain
available without reviewing a start, even if autoplay changed the observed
player in the same game session. After a restart, verify the current player
and game before acting. Changing players or restarting does not clear the
review requirement.

A start that needs review exits 1 with `guarded` and `not-dispatched` for
the new request. Inspect `result.priorStart` and any `result.refusedSuccessor`
separately. If you decide to start again, copy the complete, current
`result.decisionAfter` object into `decision_after` and choose the settings
for the new start.

```sh
civ7 game autoplay --action start --turns 1 --new-decision-after "$decision_after" --json
```

Each start gets a fresh ID. The service consumes the reviewed pair of
`requestId` and `revision` when it records admission, even if the start
is subsequently refused before dispatch. A rejection before admission
leaves the pair unchanged. If the pair is stale or missing, read the current
receipt again and review it before making another decision. A historical
lookup with `decisionAfter: null` cannot authorize a new start.
