# Source Map

Use this map to select the right authority lane. There is no single source order
for product meaning, generic structure, vendor mechanics, and implementation
evidence.

For current owner names and paths, start with
`docs/projects/civ7-capability-realization/habitat-architecture.md` and
`habitat-migration-design.md` in that directory. The earlier Studio host
and MapGen-runs proposals describe responsibilities now split between
Civ 7 Operations, the daemon and the Local API. Do not build both.

## Find the installed guidance

From the workspace root, run `bun habitat resolve --json`. Match the
application to the owner's `habitat.toml`. Check the installed CLI and the
owner's SDK versions against their manifests and `bun.lock` before using an
example. In this workspace the SDK is under the consuming project, so start
at `services/civ7-play/node_modules/@habitat-ai/sdk/` for Play.

For projects without a direct SDK dependency, use that Play path after
checking it matches the workspace CLI's SDK. Read `blueprint` and
`blueprintVersion` in the project's `habitat.toml`. Under the installed
SDK, start at `dist/blueprints/<blueprint>/`. For version 1, open
`skill.md` there. For a later version, open `versions/<version>/skill.md`.
If the selected version has no guide, read its `blueprint.toml` and
`structure.toml` and follow their rule references. Don't substitute the
unversioned guide. For example, Swooper Physics selects package version 2.

For the 0.44.1 release, open these paths relative to that SDK.

| Question | Installed source |
| --- | --- |
| Which caller gets which methods? | `README.md` → **Choose who calls the service** and **Give managed callers different operations**. Compare the full router with selected leaves. |
| Can sibling procedures share a module? | `dist/blueprints/service/versions/11/components/funnel/router.md` → **Canonical** groups count, read and save. The unversioned service `skill.md` describes version 1. |
| What does a projection own? | `dist/blueprints/plugin/versions/2/skill.md` for the [Local API selection](../../../../plugins/server/internal/civ7-local/habitat.toml). See **Call a managed service over internal HTTP** in the SDK README. |

For the rationale see Habitat's [design philosophy](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.44.1/docs/system/HABITAT_DESIGN_PHILOSOPHY.md),
[architecture](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.44.1/docs/system/HABITAT_ARCHITECTURE.md)
and [plugin caller guide](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.44.1/docs/system/plugin-invocation.md#internal-rpc)
at the matching tag. These are upstream documents. The installed blueprint
files are available to read directly even when the host lists no authoring skill.

## Sealed Civ7 Authority

Use the [Civ 7 product and system sources](../../civ7-product-authority/references/source-map.md#sealed-product-packet)
for accepted capabilities, outcomes, placement and migration constraints.
The [evidence table](../../civ7-product-authority/references/source-map.md#evidence-classes)
separates what the design allows from what a current caller actually did.

## Authority Lanes

The installed Habitat release determines the selected blueprint’s structure.
Civ 7 decides what a service means and which methods a caller receives.
Trace the selected client and a denied call. For version-sensitive behavior,
check the installed declarations and a distinguishing fixture before applying
an example from another release.
