---
name: bulletproof-react
description: Design and review React behavior in Civ 7 Atlas and MapGen Studio. Use for "Back opens the wrong photo", "fix Atlas chapter navigation", "did Re-roll use my edit?", "why is the preview stale?", "compare pinned previews", "trace a late Save", "add a Storybook story" or "verify Studio with Stagehand". For book content use civ7-recipe-book. For a lost Studio Play reply use civ7-operational-debugging.
license: MIT
---

# Bulletproof React for Civ 7

Start with the action that changed.

- **Atlas content.** For Markdown, photos or a link to a trusted browser study, use [recipe books](../civ7-recipe-book/references/atlas.md). The linked study owns its worker.
- **Atlas reader.** Follow the [Atlas guide](../../../apps/civ7-atlas/README.md), [document and URL handling](../../../plugins/web/app/civ7-atlas/src/reader.ts) and [React view](../../../plugins/web/app/civ7-atlas/src/Atlas.tsx). Check navigation with a small book. Open the same photo in two chapters and verify Back returns to the occurrence you opened.
- **Studio.** Follow the [Studio guide](../../../apps/mapgen-studio/README.md) and the Studio sections below for draft state, preview and host requests.

| Question | Where to start |
| --- | --- |
| Which feature owns it? | [Structure](references/docs/project-structure.md), [standards](references/docs/project-standards.md) |
| Is it a reusable view or a feature? | [Components and styling](references/docs/components-and-styling.md) |
| Who owns a draft, result or pending operation? | [State](references/docs/state-management.md), [API](references/docs/api-layer.md) |
| What if a request is interrupted? | [Errors](references/docs/error-handling.md), [security](references/docs/security.md) |
| How should it run and how will we know? | [Performance](references/docs/performance.md), [testing](references/docs/testing.md), [deployment](references/docs/deployment.md) |
| What does the upstream example assume? | [Overview](references/docs/application-overview.md), [further reading](references/docs/additional-resources.md) |

## Studio · Which Run?

[Re-roll](../../../plugins/web/app/mapgen-studio/src/app/hooks/useBrowserRun.ts)
edits the draft’s map seed and requests a browser run. The game seed stays
fixed. Check for an invalid game seed or an active Save or Play request if
Re-roll is blocked. Exploration uses the draft directly. With Auto-run off,
a later edit can leave the old map visible. Match the finished run’s authoring revision
to the current draft in [StudioShell](../../../plugins/web/app/mapgen-studio/src/app/StudioShell.tsx).
If the inputs are stale, use the footer **Run** to refresh them. Matching
seeds alone cannot establish that an edit was included.

The Game bar’s [Play](../../../plugins/web/app/mapgen-studio/src/app/hooks/useRunInGameLaunch.ts)
takes its own draft snapshot. For a lost reply, follow the
[original request](../civ7-operational-debugging/references/debugging-workflow.md#save-or-play-is-unclear).

## Compare previews

In Heartlands, choose **Pin preview** on the finished draft. Hover over
the map name to see its seed. With several pins, use **Pinned preview**
to choose by seed and run number. Switch to **Pinned** to **Unpin**
that reference. Up to four pins stay in memory
until you replace the draft or reload. Selecting a pin leaves the draft unchanged.
To keep continents while raising the sea, [hold the original datum in Config](../civ7-mapgen-recipe/SKILL.md#raise-the-sea-in-heartlands).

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
  updates the saved baseline for its own request, not a newer draft.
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
- Check behavior at the smallest useful level. Test state transitions in
  Vitest, view states in the package Storybook, and browser interactions
  with the Studio Stagehand target. An offline browser run proves neither
  daemon delivery nor native game execution.

## Reference provenance

The [MIT license](references/LICENSE) and complete upstream docs and assets
are the unmodified [Bulletproof React snapshot](https://github.com/alan2207/bulletproof-react/tree/9506629ed003a561c6627735480cce4994244bb4/docs)
also used by OPA. Resolve links to upstream example apps against that commit.
Keep local decisions here, outside the snapshot. When Habitat distributes
these guides, verify availability before retiring the duplicate reference.
