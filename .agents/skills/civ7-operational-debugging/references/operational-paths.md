# Find the owner of a result

Use the [system architecture](../../../../docs/system/ARCHITECTURE.md)
to separate code that makes a decision from code that presents it.

| Question | Start here |
| --- | --- |
| Which official scripts and declarations were inspected? | [Game API](../../../../packages/civ7-game-api/AGENTS.md) and its [source receipt](../../../../packages/civ7-game-api/src/provenance.ts) |
| Which recipe and inputs ran offline? | `@civ7/mapgen-catalog` and the [Studio preview comparison](../../../../apps/mapgen-studio/README.md#compare-a-preview-with-a-diagnostic-dump) |
| Which files were produced or installed? | [Map realization](../../../../packages/map-realization/README.md), [map releases](../../../../apps/map-releases/AGENTS.md) and [installation checks](../../../../docs/system/cli/OPERATIONS.md#mod-replacement) |
| Did the game answer? | [Tuner resource](../../../../resources/civ7-tuner/AGENTS.md), [socket provider](../../../../resources/civ7-tuner/providers/local-socket/AGENTS.md), [host link](../../../../packages/civ7-controller-link/src/index.ts) and [wire](../../../../packages/civ7-controller-wire/AGENTS.md) |
| What could this UI document observe or do? | [Controller](../../../../services/civ7-controller/AGENTS.md) in the [Controller mod](../../../../apps/civ7-controller-mod/AGENTS.md) |
| What does the result mean for the local player? | [Play](../../../../services/civ7-play/src/client.ts) |
| Who admitted a shared request and recorded the outcome? | [Civ 7 Operations](../../../../services/civ7-operations/src/client.ts) behind the [Local API](../../../../plugins/server/internal/civ7-local/src/api.ts). The [daemon](../../../../apps/civ7-daemon/src/runtime/composition.ts) binds the host adapters. |
| Where did the presentation change? | [CLI shell](../../../../apps/cli/AGENTS.md), [game](../../../../plugins/cli/topics/game/AGENTS.md) or [mapgen](../../../../plugins/cli/topics/mapgen/AGENTS.md) topic, or [Studio web plugin](../../../../plugins/web/app/mapgen-studio/src/) |

## Files and logs

For a saved copy, set `copy` to the directory containing `Logs/` and run
[offline map inspection](../../../../docs/system/cli/OPERATIONS.md#inspect-a-map-load-without-a-controller).

```sh
civ7 game local-data inspect --map-generation --app-support-dir "${copy:?Set copy to the saved directory}" --json
```

`ok` means the inspection ran. If `generation` is null, the selection is
unknown. Otherwise match `generation.selectedAt` and `generation.script`
to the restart. Check `summary`, `scriptError` and `missingStarts` in that
window. A null `summary` leaves MapGen completion unconfirmed, even if
the same script finished earlier.

Logs cannot identify the current game. With an authorized live Controller,
[check the current map](../../../../docs/system/cli/OPERATIONS.md#recover-the-current-map-and-game-seeds)
using `civ7 game map summary --json`. Match the intended target and player.
Even a `confirmed` read can report a waiting game. Only `GameStarted` in
`result.value.loadingState` reports a started game. That does not prove
which restart ran.

Use the selected host configuration and install receipt to locate the
destination. Do not guess a profile from the checkout. Compare the mod ID,
relative paths and digests with the exact source revision that produced it.

For authorized log review, record the file identity and starting offset or
time before the action. Check for rotation or truncation. Use `Modding.log`
for discovery, `Database.log` for data imports, `Scripting.log` for map
generation and `UI.log` for UI failures. Report only matching events in the
bounded interval. A missing interval leaves that part of the claim open.

## Window capture

The [capture resource](../../../../resources/window-capture/AGENTS.md) and
[macOS provider](../../../../resources/window-capture/providers/macos-screencapturekit/AGENTS.md)
cover window selection and image evidence. The [product boundary](../../../../docs/system/ARCHITECTURE.md#durable-boundaries)
keeps camera control and capture deferred. For an existing authorized
capture, verify the selected window and time. Report an obscured frame
as such. Do not dismiss screens or move the camera to improve it.
