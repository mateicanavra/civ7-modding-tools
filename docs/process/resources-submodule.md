# Use the pinned Civ VII resources

This repository records a specific commit of the
[official resources snapshot](https://github.com/mateicanavra/civ7-official-resources)
at `.civ7/outputs/resources`. Builds and tests use that commit. You can
[look up a game call](../../packages/civ7-game-api/README.md) in the
generated files before fetching the snapshot.

## One-time setup (per checkout)

Follow [installation and setup](../../README.md#installation-and-setup)
from the repository root. The `bun run resources:init` step fetches the
pinned submodule if needed. It works without an installed game. If you
already followed the quick start, you're ready.

## Daily usage

After switching branches or pulling changes, compare the committed pin
with your checkout.

```sh
git rev-parse HEAD:.civ7/outputs/resources
bun run resources:status
```

The first command prints the expected commit. The
[status script](../../scripts/civ7-resources/status.sh) prints the
submodule revision and checks for local changes. Look for the same commit
with a leading space and `resources-submodule: clean`. A clean checkout
can still be on the wrong commit.

| What you see | What to do |
| --- | --- |
| `-` before the revision or “not initialized” | Run `bun run resources:init` in this checkout. |
| `+` before the revision | The submodule differs from the parent index. Check for local commits or a staged pin update. If there is no work to preserve, run `bun run resources:init`. |
| `dirty` or a conflict | Inspect `git -C .civ7/outputs/resources status` and `git -C .civ7/outputs/resources diff`. Preserve local work before updating. |

Once the revisions match and the checkout is clean,
[check the generated API offline](../../packages/civ7-game-api/README.md#check-the-generated-api-offline).
For an intentional generator change, `bunx --no-install nx run civ7-api-materializer:api:generate`
rewrites `packages/civ7-game-api/src` from the checkout. Review the diff
and rerun the offline checks. Never edit generated declarations by hand.

For a separate dataset, see [CLI resource configuration](../system/cli/configuration.md).
Keep `civ7 data zip` and `civ7 data unzip` away from the submodule. Generic
extraction defaults to `.civ7/outputs/extracted` and cannot verify the pin.

## Compare or refresh an installed build

Skip this section for normal setup and builds. To compare a game patch,
start with a clean checkout and keep the installed game files unchanged
during the comparison.

| Goal | Run from the repository root | Effect |
| --- | --- | --- |
| Compare an installation with the checkout | `bunx --no-install nx run civ7-api-materializer:materialized:check` | Stages a temporary comparison and reports stale resources or generated files. Leaves both trees intact. |
| Adopt a new snapshot locally | `bun run refresh:data` | Initializes the submodule, then replaces the snapshot and generated Game API together after validation. |

The [materializer](../../apps/civ7-api-materializer/src/materialize.ts)
identifies the application and Steam build, selects `Base` and `DLC` files
under the extraction profile and records the snapshot digest and source map counts.
A match covers that profile. It cannot establish which native methods
are available in a running game.

If a terminated process leaves `.civ7/outputs/.resources.materializer.lock`,
verify that no materializer is running before removing that one lock.
The materializer never takes over the lock automatically.

## Publishing Resources

Publish only when explicitly authorized. Check distribution rights,
the resources remote and the entire submodule diff, including untracked
files. Review the generated Game API changes separately. Snapshot updates
can be large. If the submodule is on a branch other than `main`, resolve
the branch choice before publishing. The script targets `main` for the push.

`bun run resources:publish` runs the
[publishing script](../../scripts/civ7-resources/publish-submodule.sh).
It commits pending resource changes, pushes the resources repository's
`main` to `origin` and stages the submodule pointer in the parent repository.
It can push even when the resource working tree is clean.

Review `git diff --cached --submodule=short -- .civ7/outputs/resources`
and include the corresponding generated API changes in the parent
[Graphite change](GRAPHITE.md#check-and-commit). The parent repository's
[pre-push hook](../../.husky/pre-push) runs `bun run check`. It never
publishes the snapshot.
