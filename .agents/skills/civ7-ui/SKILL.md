---
name: civ7-ui
description: Use for Civ 7 Atlas and MapGen Studio requests such as "what will I save while looking at Pinned?", "keep continents when raising sea level", "Back opens the wrong photo", "fix Atlas chapter navigation", "did Re-roll use my edit?", "why is the preview stale?", "compare pinned previews", "trace a late Save", "add a Storybook story" or "verify Studio with Stagehand". For book content use civ7-recipe-book. For a lost Studio Play reply use civ7-operational-debugging.
---

# Trace a change in Studio or Atlas

Start with the action that changed.

- **Atlas content.** For Markdown, photos or a link to a trusted browser study, use [recipe books](../civ7-recipe-book/references/atlas.md). The linked study owns its worker.
- **Atlas reader.** Follow the [Atlas guide](../../../apps/civ7-atlas/README.md), [document and URL handling](../../../plugins/web/app/civ7-atlas/src/reader.ts) and [React view](../../../plugins/web/app/civ7-atlas/src/Atlas.tsx). Check navigation with a small book. Open the same photo in two chapters and verify Back returns to the occurrence you opened.
- **Studio.** Follow the [Studio guide](../../../apps/mapgen-studio/README.md) and the Studio sections below for draft state, preview and host requests.

## Studio · Which Run?

[Re-roll](../../../plugins/web/app/mapgen-studio/src/app/hooks/useBrowserRun.ts)
edits the draft’s map seed and requests a browser run. The game seed stays
fixed. Check for an invalid game seed or an active Save or Play request if
Re-roll is blocked. Exploration uses the draft directly. With Auto-run off,
a later edit can leave the old map visible. Match the finished run’s
authoring revision to the current draft in [StudioShell](../../../plugins/web/app/mapgen-studio/src/app/StudioShell.tsx).
If the inputs are stale, use the footer **Run** to refresh them. Matching
seeds alone cannot establish that an edit was included.

The Game bar’s [Play](../../../plugins/web/app/mapgen-studio/src/app/hooks/useRunInGameLaunch.ts)
takes its own draft snapshot. For a lost reply, follow the
[original request](../civ7-operational-debugging/references/debugging-workflow.md#save-or-play-is-unclear).

## Compare previews

For a higher sea on the same Heartlands continent, [hold the original
datum and compare two runs](../../../apps/mapgen-studio/README.md#compare-two-heartlands-previews).
**Keep continents** sets how the recipe ranks candidates. **Pin preview**
keeps a finished run in memory. Selecting **Pinned** changes only the view.

**Export**, **Save & Deploy As** and **Play** use the draft. If the pin
shows 0.38 and the draft has 0.60, all three use 0.60. To keep the earlier
version, first [export the current config](../../../apps/mapgen-studio/README.md#keep-a-portable-copy)
and record the setup and seeds separately. Restore the earlier inputs
and run again before saving. Finish comparing before switching documents.

If **Show changes** is missing, check the [two runs](../../../plugins/web/app/mapgen-studio/src/features/browserRunner/previewImpact.ts).
An edit hides comparisons until the next successful run. After **Re-roll**,
matching grids allow **Pinned** and **Draft** for visual comparison only.
To measure changes again, copy the selected pin’s map seed back into
**World → Seed** and **Run**. The game seed and setup must also match.
Without a pin, Explore shows the current map and Config can still compare
with the previous run.

## Studio implementation

- Start at `plugins/web/app/mapgen-studio/src/App.tsx`. Paths below are
  relative to the web plugin. Put workflow state beside its feature in
  `src/app` or `src/features`. The host in `apps/mapgen-studio` selects
  and serves the plugin. Keep reusable props, rendering and stories in
  `packages/mapgen-studio-ui`. Never import app state into that package.
- Distinguish an unsaved edit from a server snapshot. A late Save receipt
  updates only the saved baseline for its own request.
  Subscribe to events without implicitly requesting a live connection.
- Use the existing typed client in `src/lib/orpc.ts` for same-origin
  `/rpc` calls. Keep credentials, host runtime imports, filesystem access,
  game sockets and operation authority out of the browser. Do not invent
  a second REST API or registry.
- For missing controls, [check which editor is open](../civ7-operational-debugging/references/debugging-workflow.md#find-the-local-studio-session).
  A connection failure in local Studio must leave recovery controls available.
- For preview, trace `src/features/browserRunner/workerClient.ts` through
  `src/browser-runner/pipeline.worker.ts`. Check termination, stale results
  and the shipped worker artifact independently of React rendering.
- [Choose the check for the change](../../../docs/system/studio/verification.md#check-a-react-change).
  [Browser checks](../../../docs/system/studio/verification.md#verify-the-browser-experience)
  distinguish an offline preview, shared Save recovery and a lost Play
  reply. None establishes which world Civ VII loaded.

## Optional React guidance

For general feature boundaries, consult `dev:bulletproof-react` when
available or [Alan Alickovic’s Bulletproof React guides](https://github.com/alan2207/bulletproof-react/tree/9506629ed003a561c6627735480cce4994244bb4/docs)
([MIT](https://github.com/alan2207/bulletproof-react/blob/9506629ed003a561c6627735480cce4994244bb4/LICENSE)).
The local [import rules](../../../docs/system/TESTING.md#project-import-boundaries)
and the caller and tests above suffice without a plugin.
