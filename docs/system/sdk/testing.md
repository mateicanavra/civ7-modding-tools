# Testing the SDK

The [mod authoring SDK](overview.md) uses [Vitest](https://vitest.dev/) in Node.

## Running tests

```bash
bunx --no-install nx run civ7-sdk:test
```

Nx builds the SDK before Vitest runs. The same suite is required by
`civ7-sdk:check` and `civ7-sdk:publish:npm`. Use the test target for
local release checks; it does not publish or require credentials.

## Distribution

The distribution test packs the built SDK with Bun and uses `tar` to
extract it in a temporary directory. It copies only the declared production
dependencies from the frozen install. These packages have no transitive
dependencies. No registry access or install is needed during the test.

TypeScript checks all README examples and two consumers with strict
NodeNext resolution and library checking enabled. Node runs the controlled
consumers, one using import and one using require. Each must produce a
fresh manifest, shell and game imports and the original asset bytes.
Only generated action-group IDs may differ between the two manifests.
The README snippets are compiled, not executed.

## Other tests

- `Mod` initializes with default values.
- `BaseBuilder.fill` updates known properties and triggers migration.
- `BaseFile.modInfoPath` resolves modinfo-relative paths.
- `Mod` adds builders and files and invokes their `build`/`write` methods.
- `Mod.build` outputs a modinfo referencing generated files.
- Two abilities on one unit retain both bindings. The test reads the actual XML
  files, then checks their game scope, activation criteria and database or text
  registrations against the authored inputs.
- Two unit IDs with the same words but different separators retain distinct
  unit definitions and ability bindings in the generated files.
- `CivilizationBuilder` migrates trait types and produces core XML files.

## Suggested future tests

- Additional builder coverage and XML validation.
- Constant exports match game data.
