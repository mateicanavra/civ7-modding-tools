# Open, restart or quit Civ VII

Leave Civ alone for offline previews and [installation checks](debugging-workflow.md#a-mod-looks-stale).
For a [lost session reply](debugging-workflow.md#a-session-action-lost-its-reply),
recover the original request. A missing turn is normal at the menu.
If Tuner drops, [check the connection and target](firetuner-runtime.md).
Never launch, restart or quit as a connectivity test.

## Choose one action

Save progress and preserve evidence before leaving or restarting a match.
If you are already at the menu with a new Studio draft, go straight to
[Studio Play](debugging-workflow.md#studio-play-is-unavailable). Restart can reuse the old draft.

| Request | First action |
| --- | --- |
| Check whether the CLI offers launch | `civ7 game launch --help` shows availability and arguments. It cannot verify Steam or game readiness. |
| Open the stopped application on macOS | [`civ7 game launch`](../../../../docs/system/cli/OPERATIONS.md#launch-civ-vii-on-macos) requests a Steam launch immediately, even with `--json`. Check the session before acting. |
| Check whether the menu is ready | [`civ7 game status --session`](../../../../docs/system/cli/OPERATIONS.md#inspect-the-current-session) reports foreground and interactive state separately. It cannot skip an intro or authorize Exit. |
| Start an installed single-player map from the menu | [`civ7 game start`](../../../../docs/system/cli/OPERATIONS.md#start-an-installed-single-player-map) needs the installed selection, size and both seeds. Check the prepared request before sending. |
| Confirm a loaded game waiting for the player | [`civ7 game begin`](../../../../docs/system/cli/OPERATIONS.md#confirm-begin-game-separately) checks manual readiness. Start and Restart never press Begin. |
| Generate another world with the current script | [`civ7 game restart`](../../../../docs/system/cli/OPERATIONS.md#request-one-single-player-restart) prepares an in-game Restart. [Seeds can change](../../../../docs/projects/civ7-capability-realization/workspace-qualification.md#same-map-different-starts). |
| Leave a single-player match or try an edited Studio draft | [`civ7 game return-to-menu`](../../../../docs/system/cli/OPERATIONS.md#leave-a-single-player-game-for-the-main-menu) prepares a return. Confirming discards unsaved progress but keeps Civ open. Verify the menu before **Play**. |
| Close the application | [Request exit from the main menu](#quit-to-desktop). |

## Quit to desktop

Check the intended host and process identity. With permission to quit,
use the [authenticated Local API](../../../../docs/system/cli/OPERATIONS.md#exit-civ-vii-from-the-main-menu)
and a matching Controller with the main menu in front. Leave setup and
submenus closed. Exit cannot leave a match or dismiss a dialog. Choose one path.

- **Operator.** `civ7 game exit --now` prepares and sends once.
- **Automation.** `civ7 game exit --json` only prepares. Save the full
  `result.request`. Preparation identifies the shell. Verify the menu
  and stop if the shell changed. The game checks eligibility when you
  confirm once with `--send` and that exact request.

**Lost the reply?** Use `civ7 game exit --receipt "$request" --json`
with the original request, including one returned by `--now`. If you lost
the request too, leave dispatch unresolved. Never prepare a replacement
to look up the earlier attempt or send another quit.

**Is Civ stopped?** A native quit request or a Tuner disconnect cannot
establish exit. Independently check that the original process exited
and no replacement is running before changing settings or databases.
On macOS, read `civ7 game status --session`. If the same boot is still
interactive after `sent`, report that Civ stayed open. Do not retry, send a
confirmation or automate a different quit path.

**Was shutdown clean?** Match the original process ID and time to Steam's
`gameprocess_log.txt`, the game's `Startup.log` and any macOS `.ips` report.
`GUIShutdown start` records the start of shutdown, not its completion.
A matching crash report outweighs a vanished process. Missing evidence
leaves the result unknown. Never force termination. After an authorized
relaunch, establish a fresh target.
