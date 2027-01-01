# Using the Civ VII CLI

Use the CLI to inspect game data, compare map runs or check a running game.
You can explore the available commands with Civ VII closed.

## Run your first command

From the repository root, select the [workspace versions of Node and Bun](../../process/CONTRIBUTING.md#prerequisites).
A fresh checkout needs the [pinned resources](../../process/resources-submodule.md)
for the build, even without a game installation.

```sh
bun install --frozen-lockfile
bun run resources:init
bunx --no-install nx run civ7-cli:build
bun apps/cli/bin/run.js --help
```

Look for six topics under **TOPICS**. In the examples below, replace
`civ7` with `bun apps/cli/bin/run.js` from this checkout. If you prefer a
global shortcut, `bunx --no-install nx run civ7-cli:link:global` links
`civ7` to this build. Rebuild after changing commands. If the shortcut
shows different help, check which executable your shell found or use the
workspace path directly.

## Find a command without starting the game

Suppose a turn looks blocked. Start with the topic, filter the offline
index, then read the exact command's help.

```sh
civ7 game --help
civ7 game play topics --family end-turn --json
civ7 game play end-turn --help
```

The middle command uses `end-turn` as a filter and returns the `blockers`
family in `topics`. Read its `commands` for available checks and `boundary`
for their limits. In a connected game, `game play end-turn` checks
readiness and refuses `--send`. None of these three examples contacts the game.

## Choose a task

| I want to… | Start here |
| --- | --- |
| Search official XML or copy the files behind a graph | [Crawl, render and slice a leader](xml-graph.md) or [select an archive and profile](configuration.md) |
| Compare map runs without launching Civ VII | [MapGen diagnostic dumps](../libs/mapgen/how-to/diagnose-with-viz-dumps.md) |
| Identify a map | [Find the last logged selection](OPERATIONS.md#inspect-a-map-load-without-a-controller) or [check the current game and both seeds](OPERATIONS.md#recover-the-current-map-and-game-seeds) |
| Check the menu, loading state or player | [Inspect the session](OPERATIONS.md#inspect-the-current-session) and [set up local diagnostics](../../process/CIV-DEVELOPMENT-HOST.md#local-game-diagnostics) |
| Inspect a turn | [Read a city](OPERATIONS.md#inspect-a-local-city), [inspect visible plots](OPERATIONS.md#inspect-one-plot-or-a-small-area) or [preview a unit path](OPERATIONS.md#preview-a-visible-unit-path) |
| Play a map | [Play a Studio draft](../../../apps/mapgen-studio/README.md#local-draft-session) or [start an installed map](OPERATIONS.md#start-an-installed-single-player-map) |
| Check or replace installed mods | [Choose a map release](OPERATIONS.md#map-releases) or [inspect the target directory](OPERATIONS.md#mod-replacement) |
| Check a Git link | [List subtree and mod links](OPERATIONS.md#local-git-links) or [check mod Git status](OPERATIONS.md#mod-git-status) |
| Preview documentation | [Choose the project reader or Mintlify site](OPERATIONS.md#documentation-preview) |

## Read the result before continuing

Check the command's help for output options. **A command can change the
game even with `--json`.** For example, `game exit --json` prepares a
request, while `game exit --now --json` can send it. If you lose the reply,
keep the original request and use [Exit's receipt lookup](OPERATIONS.md#exit-civ-vii-from-the-main-menu).
Never repeat a send to find out what happened.

See [reading command results](OPERATIONS.md#reading-command-results)
for exit codes and recovery, or [legacy game commands](OPERATIONS.md#legacy-game-commands)
if an older example no longer works.

---

<details>
<summary>Historical XML crawler and visualization project notes</summary>

## Mini-roadmap and Feature Tracker

These notes preserve the original milestones and proposals. For current
commands use [XML graphs](xml-graph.md) and the [CLI operating contract](OPERATIONS.md).
The [capability model](../../projects/civ7-capability-realization/) describes
how responsibilities are divided today.

### Completed

- XML-first deep crawl (Completed)
  - GameEffects normalization into logical tables: `Modifiers`, `ModifierArguments`, `RequirementSets`, `RequirementSetRequirements`, `Requirements`, `RequirementArguments`.
  - Attach-chain traversal via `ModifierArguments(Name="ModifierId") → Modifiers`.
  - Light layering and delete semantics: respects Database `<Delete>`, deterministic file order (lexicographic), last write wins by sequence, prunes non-existent targets.
  - Provenance on every row (`__file`, `__table`) for accurate manifest slicing.
- CLI UX unchanged; defaults from `civ.config.jsonc`.
  - Acceptance validated on: `CIVILIZATION_ROME`, `LEADER_GENGHIS_KHAN`.

- Visualization improvements (Completed)
  - Edge labeling for readability (e.g., `LeaderTraits`, `TraitModifiers`, `Argument`, `Attach`, `SubjectRequirementSetId`, `OwnerRequirementSetId`).
  - Self-loop edges suppressed.

- Phase B — Layout semantics & UX (Completed)
  - VIZ-3: Layered layout by table with `rankdir=LR`; group ranks: Leaders/Civilizations → Traits → Modifiers → RequirementSets → Requirements → Arguments.
  - VIZ-6: Provenance-aware tooltips and hyperlinks.
    - Nodes: tooltip shows `Table:Id` and relative path; `URL` points to `file://<abs>`; `target=_blank`.
    - Edges: tooltip shows `<label> from <fromTable>:<fromId> → <toTable>:<toId>`.
    - Proper DOT/URI escaping; no URLs on edges.
  - Acceptance: Verified on `LEADER_AMINA`, `CIVILIZATION_ROME`; no Phase A regressions; large graphs still render.

- Phase D — Structural grouping (Completed)
  - VIZ-11: Cluster requirement sets
    - Each `RequirementSet` is rendered as a cluster containing its `Requirements` and `RequirementArguments`.
    - Preserves Phase B layered ranks; cluster members are removed from global ranks to avoid double-parenting.
    - Edges to/from clusters use invisible anchors with `lhead`/`ltail` for clean routing.
    - Acceptance: Rome/Amina show each ReqSet as a grouped unit; labels and edge styles preserved.

- VIZ-19 — Semantic tooltips (Completed)
  - Modifiers: include `Effect`, `Collection`, optional `Permanent`, plus top N `Name=Value` arguments.
  - RequirementSets: include `RequirementSetType` and count of requirements.
  - Requirements: include `RequirementType` and key `Name=Value` arguments.
  - Acceptance: Tooltips show concise summaries in addition to `table:id` + path.

- Phase F (Baseline) — Local Interactive Visualizer (VIZ-13)
  - The explore command added local SVG and HTML output. See [the current example](xml-graph.md) for file paths and viewer options.
  - Viewer design (offline, single file, no deps):
    - Wraps the rendered `graph.svg` (from `@hpcc-js/wasm` in Node) inside a minimal HTML shell.
    - Mouse: wheel zoom anchored to cursor; drag to pan; double‑click to fit.
    - Keyboard: WASD/Arrow pan with acceleration/deceleration; `+`/`-` to zoom; `0` to fit; `Shift` for faster pan.
    - Fit-to-screen on load and window resize.
    - Light theme background to match SVG defaults; no external network calls.
  - Acceptance: Works offline; preserves DOT styling fidelity; handles large graphs.

- Phase F (Dev server) — VIZ-14 (optional)
  - The viewer added a local server with a selectable port. See [XML graphs](xml-graph.md) for serving a report without opening a browser.

- Civ7 runtime diagnostics and play (historical scope)
  - The old restart, scripting inspection, GameInfo and catalog examples
    describe earlier tools. Raw execution is retired. See
    [legacy game commands](OPERATIONS.md#legacy-game-commands) for current
    alternatives, missing evidence and unavailable operations.
  - [Game commands](OPERATIONS.md#game-commands) covers health, status,
    Autoplay, player reads and their limits. Check the installed command's
    help before reusing an example.

### Next up

- Phase C — Complexity controls (crawler + viewer cross-cutting)
  - VIZ-4: Toggle noisy structures via flags (optional)
  - VIZ-5: Depth limiting
  - Direction: Adjust how deep we traverse and which structures we reveal to surface more meaningful information with controllable complexity.

### Future development

- Rich viewer milestone (defer)
  - Consider leveraging existing graph libraries for a richer UI with less custom code.
  - Candidate: AntV G6 (+ ELK for layout) to provide minimap, search, filters, deep-linking, and configurable styling out of the box.
  - Bundle: Treat as a dedicated milestone alongside styling; package as a static app if pursued.

- Parked items (until rich viewer milestone):
  - Phase E — Config-driven styling (VIZ-10)
    - Override node/edge styles via config; better done within the chosen viewer framework.
  - Phase F (Advanced) — VIZ-15..18 (minimap/search/state/packaging)
    - To be implemented within the rich viewer track.

---

## Phase reference (static descriptions)

The sections below describe each phase in detail. They are not a roadmap and may include items already completed.

#### Phase A — Quick visual clarity (Completed)
- VIZ-8: Global layout tuning
  - Set graph attrs: `rankdir=LR`, `overlap=false`, `splines=true`, `concentrate=true`, `nodesep`, `ranksep`.
- VIZ-1: Node styling by table (shape, border, color)
  - Map tables to Graphviz node attributes (shape, style, fillcolor, color, penwidth). Focus on: `Traits`, `Modifiers`, `RequirementSets`, `Requirements`, `ModifierArguments`, `RequirementArguments`.
- VIZ-2: Edge styling by relationship
  - Solid for primary relations (LeaderTraits, TraitModifiers), dashed for attach, dotted for generic, distinct colors for requirement set links.
- VIZ-9: Label wrapping and truncation
  - Wrap/truncate long IDs in labels; use full IDs in tooltips.
- VIZ-7: Legend/Key cluster
  - Add a legend subgraph that explains node and edge styles.

#### Phase B — Layout semantics & UX (Completed)
- VIZ-3: Layered layout by table (rank hints)
  - `rankdir=LR`; grouped ranks: Leaders/Civs → Traits → Modifiers → RequirementSets → Requirements → Arguments.
- VIZ-6: Tooltips and hyperlinks (provenance-aware)
  - Node `tooltip` and `URL` to file paths; preserve full IDs; edge tooltips added; offline-safe and escaped.

#### Phase C — Complexity controls (Next)
- VIZ-4: Toggle noisy structures via flags (optional)
- VIZ-5: Depth limiting
  - The proposal would cap traversal depth.

#### Phase D — Structural grouping (Completed)
- VIZ-11: Cluster requirement sets
  - Render each `RequirementSet` and its `Requirements`/`Arguments` as a subgraph cluster; style aligns with RequirementSet node color.
  - Non-goal: clustering by file; file is provenance, not a semantic boundary. Consider file overlays later if needed.

#### VIZ-19 — Semantic tooltips (Completed)
- Purpose: add meaning without changing labels heavily.
- Content by type:
  - Modifiers: `Effect`, `Collection`, optional `Permanent`, plus a few `Name=Value` arguments.
  - RequirementSets: `RequirementSetType` and number of requirements.
  - Requirements: `RequirementType` and key `Name=Value` arguments.
- Acceptance: Tooltip shows summaries; DOT strings escaped; no performance regressions.

#### Phase E — Theming & wrapper (defer until requested)
- VIZ-10: Config-driven styling (optional)
  - Optional `viz` block in `civ.config.jsonc` to override table/node/edge styles.
- VIZ-12: HTML wrapper for pan/zoom UX (optional)
  - The baseline viewer later added panning and zooming.

#### Phase F (Baseline) — Local Interactive Visualizer (keep server pipeline as-is) (Completed)

Goal: Add a polished, local, interactive visualization path without changing the server-side crawl→DOT pipeline.

- VIZ-15: Advanced viewer prototype (G6 + ELK)
  - Why: Rich UX (minimap, search, filters) and scalable layout beyond plain DOT.
  - Scope:
    - Parse DOT → AST (`@ts-graphviz/parser`) → nodes/edges model.
    - Layout with `elkjs` (direction RIGHT, spacing tuned); render with AntV G6.
    - Map table types to colors/shapes; add hover/click tooltips (file/provenance), selection highlight.
  - Acceptance: Rome/Amina graphs render with minimap; nodes clickable to show file path; performance acceptable.
  - Risks: More code/complexity; keep separate from baseline viewer.

- VIZ-16: Search and filters (optional)
  - Scope: In-viewer search by `table:id`; filters to hide `*Arguments`, generic edges.
  - Acceptance: Instant search; toggles affect visibility without reload.

- VIZ-17: Deep link & state (optional)
  - Scope: Persist selected seed and toggles in URL hash; copy-link to share a view.

- VIZ-18: Packaging (optional)
  - Scope: If needed, split into `packages/viewer/` (Vite+TS) and publish a static bundle; CLI copies it and injects DOT.

---

### Archived Plans

- [XML-first crawl plan](_archive/LEGACY-cli-xml-first-crawl-plan.md). The plan was realized as:
  - GameEffects normalization, attach-chains, layering/deletes, provenance, deterministic traversal.
  - Acceptance: deep graphs for Rome and Genghis, manifests include GameEffects sources, no dangling edges.
  - The ticket numbers above refer to the original visualization work.

</details>
