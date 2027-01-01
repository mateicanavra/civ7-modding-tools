---
name: civ7-operational-debugging
description: |
  Use in Civ7 Modding Tools for "check the deployed mod", "missing map in a pack", "inspect Civ7 logs",
  "did Civ7 load this", "is the Tuner healthy", "capture the Civ7 window",
  "why does Studio say Standalone preview", "the CLI can’t find Studio",
  "which add-on does Studio Play need", "why is Play unavailable",
  "recover a Save", "I lost the reply to Studio Play", "launch Civ on macOS", "restart this map", "quit to desktop",
  "did Civ exit cleanly", "compare generated and deployed files", "recover an unresponsive session",
  "did autoplay start", "I lost a Return to Menu reply", or "what does this receipt prove".
  For choosing a gameplay action, use civ7-play-game.
---

# Diagnose a Civ VII operation

First identify the claim. **Which files are installed?** and **Which map did
this game load?** need different evidence. Start with the existing receipt
or failure. Avoid repeating the action to get a clearer answer.

1. Find the [owner](references/operational-paths.md) and read its nearest
   `AGENTS.md`. Follow the [workflow for the symptom](references/debugging-workflow.md).
2. Check the [CLI operating contract](../../../docs/system/cli/OPERATIONS.md#build-and-discovery)
   and the selected build's help. Use `civ7 --help` or, from a built checkout,
   `bun apps/cli/bin/run.js --help`. Check the exact leaf's help before use.
   For project targets, inspect `nx show project <project-name> --json`.
3. Prefer an offline check. Before any authorized live observation, confirm
   the intended host, target and evidence window. Keep private paths, tokens,
   logs and captures on that host. A missing command does not authorize
   arbitrary code execution, a private transport or an extra game action.
   Only make a change when the task authorizes it and the public operation
   admits it.
4. Compare the owner's result with what the caller displayed. If a write
   might have reached its target, check the original request before any
   retry. Preserve uncertainty when that check cannot settle the outcome.
5. Report the [proof and its limits](references/proof-boundaries.md).
   Correct the owning source. Leave generated files, deployed trees,
   official resources and logs intact.

| Symptom | Next check |
| --- | --- |
| A mod looks stale or a map is missing from a pack | [Inspect the installed files](references/debugging-workflow.md#a-mod-looks-stale) before rebuilding. |
| Studio only previews maps or the CLI cannot find Studio | [Identify the local session](references/debugging-workflow.md#find-the-local-studio-session) |
| Play is unavailable in local Studio | [Check the Controller add-on](references/debugging-workflow.md#studio-play-is-unavailable) |
| Studio lost a Save or Play reply | [Check the original attempt](references/debugging-workflow.md#save-or-play-is-unclear) |
| Autoplay Start lost its reply | [Check that request before acting](references/debugging-workflow.md#autoplay-start-lost-its-reply) |
| Did the latest map finish generating after Restart? | [Inspect the saved logs offline](references/operational-paths.md#files-and-logs). |
| A player session action lost its reply | [Recover the original request](references/debugging-workflow.md#a-session-action-lost-its-reply) |
| Tuner responds but a game read fails | [State, target and Controller reply](references/firetuner-runtime.md) |
| Open Civ, start or restart a match, leave for the menu or quit to desktop | [Choose the game action](references/graceful-exit.md) |
| A screenshot is missing or obscured | [Capture limits](references/operational-paths.md#window-capture) |
