---
name: bulletproof-react
description: Design, implement and review React features in Civ 7 MapGen Studio. Use for "did Re-roll use my edit?", "why is the preview stale?", "fix the worker", "trace a late Save", "add a Storybook story" or "verify Studio with Stagehand". For a lost Run in Game reply use civ7-operational-debugging.
license: MIT
---

# Bulletproof React for Civ 7

Start from one author action and trace it to the owner of the result. Read
the [Studio guide](../../../apps/mapgen-studio/README.md) and the relevant
guide below. The upstream example is not the Studio architecture.

| Question | Where to start |
| --- | --- |
| Which feature owns it? | [Structure](references/docs/project-structure.md), [standards](references/docs/project-standards.md) |
| Is it a reusable view or a feature? | [Components and styling](references/docs/components-and-styling.md) |
| Who owns a draft, result or pending operation? | [State](references/docs/state-management.md), [API](references/docs/api-layer.md) |
| What if a request is interrupted? | [Errors](references/docs/error-handling.md), [security](references/docs/security.md) |
| How should it run and how will we know? | [Performance](references/docs/performance.md), [testing](references/docs/testing.md), [deployment](references/docs/deployment.md) |
| What does the upstream example assume? | [Overview](references/docs/application-overview.md), [further reading](references/docs/additional-resources.md) |

## Which Run?

[Re-roll](../../../plugins/web/app/mapgen-studio/src/app/hooks/useBrowserRun.ts)
edits the draft’s map seed and requests a browser run. The game seed stays
fixed. Check for an invalid game seed or an active Save or Run in Game if
Re-roll is blocked. Exploration uses the draft directly. With Auto-run off,
a later edit can leave the old map visible. Match the finished run’s authoring revision
to the current draft in [StudioShell](../../../plugins/web/app/mapgen-studio/src/app/StudioShell.tsx).
If the inputs are stale, use the footer **Run** to refresh them. Matching
seeds alone cannot establish that an edit was included.

The Game bar’s [Run in Game](../../../plugins/web/app/mapgen-studio/src/app/hooks/useRunInGameLaunch.ts)
takes its own draft snapshot. For a lost reply, follow the
[original request](../civ7-operational-debugging/references/debugging-workflow.md#save-or-run-in-game-is-unclear).

## Trace the implementation

- Start at `plugins/web/app/mapgen-studio/src/App.tsx`. Paths below are
  relative to the web plugin. Put workflow state beside its feature in
  `src/app` or `src/features`. The host in `apps/mapgen-studio` selects
  and serves the plugin. Keep reusable props, rendering and stories in
  `packages/mapgen-studio-ui`. Never import app state into that package.
- Distinguish an unsaved edit from a server snapshot. A late Save receipt
  updates the saved baseline for its own request, not a newer draft.
  Subscribe to events without implicitly requesting a live connection.
- Use the existing typed client in `src/lib/orpc.ts` for host work. Keep
  host runtime imports, filesystem access, game sockets and operation
  authority out of the browser. Do not invent a second REST API or registry.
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
