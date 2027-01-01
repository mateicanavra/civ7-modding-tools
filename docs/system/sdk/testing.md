# Testing the SDK

To check that a mod ships a required file, follow the
[Scout icon walkthrough](overview.md#check-a-scout-icon-before-installing).
Use the tests here when changing the SDK, its exports or its package examples.

## Running tests

From a [prepared repository root](../../process/CONTRIBUTING.md#getting-started),
run `nx run civ7-sdk:test`. Nx builds the SDK and runs its Vitest suite in Node,
including the distribution test. For SDK changes, `nx run civ7-sdk:check` also
checks the types of the tests and build tools. Both commands stay local.
See the [release instructions](../../process/CONTRIBUTING.md#publish-the-sdk)
for the separate publication workflow.

## Distribution

The [distribution test](../../../packages/sdk/test/semantics/distribution.test.ts)
packs the built SDK with Bun and extracts it with `tar` in a temporary
directory. It copies only the declared production dependencies from the
frozen install. This keeps workspace links from hiding missing dependencies
and requires no registry access during the test.

| Check | What a pass establishes |
| --- | --- |
| [Package README](../../../packages/sdk/README.md) | Each TypeScript block compiles independently against the packed package root with strict NodeNext resolution and library checking. The suite does not execute these snippets. |
| Node consumers | An ES module using `import` and a CommonJS module using `require` each build a fresh mod. Both register `imports/icon.dds` in shell and game with `ImportFiles` and `always`. Both preserve the source bytes. |
| Manifest comparison | After normalizing generated action-group IDs, the two parsed manifests match. |

If a README example fails, check its own imports and the
[package exports](../../../packages/sdk/package.json) first. If only one
consumer fails, check the corresponding `import` or `require` entry point.
These checks run without Civ VII. They cannot verify in-game rendering.

## Other tests

| Symptom | Start with |
| --- | --- |
| A builder ignores a setting or loses a trait | [Property migration](../../../packages/sdk/test/semantics/base-builder.test.ts) and [civilization files](../../../packages/sdk/test/semantics/civilization-builder.test.ts) |
| A selected file is missing or has the wrong manifest path | [Builder and file selection](../../../packages/sdk/test/semantics/mod.test.ts), [relative paths](../../../packages/sdk/test/semantics/base-file.test.ts) and [generated manifest](../../../packages/sdk/test/semantics/mod-build.test.ts) |
| One ability overwrites another or binds to the wrong unit | [Ability binding tests](../../../packages/sdk/test/semantics/ability-builder.test.ts) check the XML and loader actions for shared units and IDs that differ only by separators. |
