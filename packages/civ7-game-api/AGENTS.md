# Generated Civ7 Game API

Start with [Look up a Civ VII game call](../../docs/system/game-api.md) to choose a script
context, trace a declaration and run the offline checks. For a changed
pin, follow the [resource guide](../../docs/process/resources-submodule.md#daily-usage).

## Role

- `@civ7/game-api` provides generated official script declarations, a catalog and provenance
  for map scripts, shell UI and game UI. It does not establish runtime availability.
- `apps/civ7-api-materializer` is the only writer of `src/`.
- Public realm entries remain separate. Importing one realm must not activate another.
- Diagnostics, unresolved edges, and source-authored `any` are evidence. Do not hide or
  rewrite them with handwritten shims.

## Boundary

- The project is entirely admissible in Civ7's embedded V8 and carries `runtime:civ7-v8`.
- It owns no host acquisition, filesystem access, Tuner session, app lifecycle, controller policy, or product behavior.
- Update generated source through the materializer; never edit it by hand.
