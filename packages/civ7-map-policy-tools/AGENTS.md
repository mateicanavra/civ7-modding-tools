# Map policy generation

This private Nx project owns extraction from the pinned Civ 7 data and
currentness checks. Keep filesystem, SQL and XML access here. Product code
imports [the policy library](../civ7-map-policy/AGENTS.md), never this tool.

Use `nx run civ7-map-policy:generated:check` before changing tracked outputs.
Only `nx run civ7-map-policy:generate` writes them. Neither command may require
a prior library build. Verify the tool with `nx run civ7-map-policy-tools:check`.
