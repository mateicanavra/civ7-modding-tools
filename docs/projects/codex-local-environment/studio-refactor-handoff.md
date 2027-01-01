# Studio Refactor Handoff

## Intent

The Codex local environment exposes MapGen Studio through its canonical Nx
development graph. It does not own a second process manager, lifecycle protocol,
or set of Studio defaults.

## Composition Contract

**Start MapGen Studio** runs `nx run mapgen-studio:dev --outputStyle=stream`.
Streaming makes the URL visible while the host runs. Nx builds dependencies
first. The daemon serves a private build of the editor, its worker and
`/rpc` on one loopback listener. Vite hot reload is a separate
`mapgen-studio:hmr` target for frontend development.

Use the [same checkout and settings](../../../apps/mapgen-studio/README.md#where-the-editor-is-served)
to reopen. The first terminal owns shutdown. The CLI joins that authority
without a second daemon. The action does not launch Civ or install a mod.

## Composition Proof

1. Inspect `nx run mapgen-studio:dev --graph=stdout`. Check for
   `civ7-daemon:build`, not a continuously running server prerequisite.
2. Start the action. At the printed URL, run a preview and open **Pipeline**.
3. Repeat the action. Expect the same URL and a successful exit from the
   second terminal. Check [shared operation state and recovery](../civ7-capability-realization/workspace-qualification.md#integrated-local-authoring).
4. After pending operations finish, interrupt the first terminal. Confirm
   the listener is released.

[Worktree setup](../../../CODEX-LOCAL-ENVIRONMENT-REFERENCE.md) remains
separate from the action. It never copies an active editor session.
