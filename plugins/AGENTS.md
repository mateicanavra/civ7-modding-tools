# Browser, API and CLI callers

Change the caller here. Shared decisions belong to [services](../services/AGENTS.md)
or [packages](../packages/AGENTS.md). Provider and process selection
belong to the [launching application](../apps/AGENTS.md).

| Request | Follow this path | First check |
| --- | --- | --- |
| A pin shows the right map but exports the wrong settings | Trace [the editable draft and the displayed run](../apps/mapgen-studio/README.md#compare-two-heartlands-previews) in [Studio](web/app/mapgen-studio/src/features/). Do not change the worker to change a view. | `nx run mapgen-studio:test` |
| Preview fields are wrong before rendering | Inspect [the accepted worker result](web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts) and the selected recipe. Keep native imports out of both browser bundles. | `nx run web-mapgen-studio:check:worker` checks types. Also [verify an actual run](../docs/system/studio/verification.md#preview-without-a-game). |
| Back returns to the wrong occurrence of a plate | Inspect [Atlas navigation](web/app/civ7-atlas/src/reader.ts). For an empty shelf, [check the book index](../apps/civ7-atlas/README.md#add-a-book) first. The reader build contains no books. | `nx run web-civ7-atlas:test` |
| A caller needs an existing service action | Follow the [Local API](server/internal/civ7-local/src/api.ts) through authentication to the bound client. The request cannot choose its actor or grant. | `nx run civ7-local-api:check` and [test the caller's grant](../.agents/skills/civ7-architecture-authority/references/service-callers.md#check-the-grant) |

For a command, choose [game](cli/topics/game/AGENTS.md),
[maps](cli/topics/mapgen/AGENTS.md), [data](cli/topics/data/AGENTS.md),
[docs](cli/topics/docs/AGENTS.md) or [Git and mods](cli/topics/git-mod/AGENTS.md).
Read **Add a command to a CLI topic** in the installed
`node_modules/@habitat-ai/cli/README.md`. Check the topic and built
[CLI](../apps/cli/AGENTS.md). Do not add a forwarding command to the shell.

For [React work](../.agents/skills/civ7-ui/SKILL.md#studio-implementation),
check the visible outcome as well as the state transition.
