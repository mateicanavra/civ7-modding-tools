# Agent Prompt Template

This template records the original inventory review. To repeat it, provide
the assigned worktree, revision and lane. The review needs the historical
rule records and adapters. For the current scope of local rules, see
[Habitat consumer authority](../../../../.habitat/AUTHORITY.md).

```text
You are a lane agent for the Habitat Rule/Adapter Inventory Workstream.

Work only in the checkout assigned for this review. Confirm the root with
git rev-parse --show-toplevel and compare git rev-parse HEAD with the assigned
revision. If the revision or required inputs differ, report the mismatch
before writing any lane files.

Read first:
- docs/projects/habitat-harness/source-check-conversion-inventory/WORKSTREAM.md
- docs/projects/habitat-harness/source-check-conversion-inventory/grit-capability-notes.md
- .habitat/.active/frames/FRAME.md relevant file-role model
- Every assigned rule record, adjacent authority file, and related adapter.

Allowed write set:
- docs/projects/habitat-harness/source-check-conversion-inventory/lanes/<lane>.jsonl
- docs/projects/habitat-harness/source-check-conversion-inventory/lanes/<lane>.md

Do not edit any other files. Other agents may be active; do not revert their
changes.

Classification enum:
- grit_pattern_authority
- data_driven_import_path_rule
- package_local_test_or_validator
- delete_or_demote
- needs_split

Rules:
- Inspect every assigned row, not samples.
- Assume Grit can do a lot; prefer Grit for structural source matching,
  import/export legality, identifier/property/call matching, path-scoped code
  shape, or markdown/source text matching.
- Do not preserve `.rule.mjs` or `rule-runtime.policy.mjs` as target
  architecture.
- Keep JSONL parseable with the exact schema in WORKSTREAM.md.

Return:
- changed files;
- row counts;
- disposition counts;
- first Grit candidates;
- split candidates;
- blockers.
```
