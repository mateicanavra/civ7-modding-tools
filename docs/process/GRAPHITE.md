# Contributing with Graphite

Use one branch per reviewable change. A first fix usually needs one branch
off `main` and one pull request against `origin`. If someone else will
integrate your work, [hand over the local commit](#check-and-commit)
before submitting anything.

## First pull request

Select the [workspace runtimes](CONTRIBUTING.md#prerequisites) in the shell
that runs Git and its hooks. Install the [Graphite CLI](https://graphite.com/docs)
and use `gt auth` for GitHub access when submitting. In a fresh clone,
initialize Graphite once with `gt init --trunk main`. Linked worktrees share
Graphite configuration.

```sh
git status --short --branch
git worktree list --porcelain
gt trunk
gt log short
```

Confirm the intended base commit and who owns each affected checkout.
Choose **one** way to start. Replace the example branch name with your own.

- **Your own clean clone on current main.** Run `gt create fix-pack-inventory`.
  Graphite creates and checks out a branch above the current branch.
- **Shared checkout.** Keep the primary checkout on `main`. Choose an
  unused directory outside the repository for each independent line of
  work. From the primary checkout, for example:

  ```sh
  git worktree add -b fix-pack-inventory ../fix-pack-inventory main
  cd ../fix-pack-inventory
  gt track --parent main
  ```

  `git worktree add -b` already created the branch. If the host has a
  worktree location configured, use it instead of the example path.

Run `gt info` in the working checkout and check its parent. Follow
[Contributing](CONTRIBUTING.md) to install dependencies and initialize
the pinned resources in that checkout.

<a name="stacks--milestones"></a>

## Stacks and milestones

If a change needs an unmerged parent, start from that parent. For example,
a map pack inventory fix can land alone. A CLI diagnostic that reads a new
field from that fix goes above it. From the clean parent branch, run
`gt create explain-pack-mismatch`. For a separate worktree, use the parent
branch in both the worktree command and `gt track --parent`.

An independent Studio fix starts its own stack from `main`. Keep small
follow-ups on the branch they belong to. For milestone work, list the
branches in merge order and identify independent stacks in the
[milestone plan](../_templates/milestone.md). Mirror the plan in
[Linear](LINEAR.md) when used.

## Check and commit

Run the [focused checks](../system/TESTING.md) for the changed behavior.
For example, from the checkout root, this checks the map release project
including its tests. Substitute the paths you actually changed.

```sh
bunx --no-install nx run map-releases:check
git add -- apps/map-releases/src/install.ts apps/map-releases/test/deployment/pack.test.ts
git diff --cached
git diff --cached --check
gt modify --commit -m "fix(map-releases): check the pack inventory before installation"
git status --short --branch
```

Before modifying a parent, coordinate with anyone working above it.
`gt modify` can restack descendants. Recheck their diffs and affected tests.

**Local handoff.** Give the integrator the branch, agreed base and tip
SHAs, what changed, checks run and remaining limits. For the first PR
example, `git merge-base main HEAD` identifies the common base and
`git rev-parse HEAD` gives the tip. Leave the branch available and agree
who will release the checkout. The integrator handles the following steps.

## Submit for review

Check the expected branches, the primary checkout and the current remote
base before submitting. Even a submission preview can advance local
`main`. Coordinate shared trunk updates first.

At the first clean, checked commit, preview the range and open a draft
if authorized to submit. `--no-stack` excludes descendants. Ancestors
are still included. Stop if the preview lists someone else's work.

```sh
gt submit --no-stack --draft --dry-run
gt submit --no-stack --draft
```

Give each PR a title that describes the outcome. Explain the reason,
verification and limits in the body, link the issue when applicable and
share the draft for review. Use `gt submit --no-stack --update-only --no-edit`
for code updates that preserve the existing PR text. Read the submitted
title and body. With the user’s approval to publish the range, run
`gt submit --no-stack --publish`. Merge requires separate authority.

### Push check input boundary

The [pre-push hook](../../.husky/pre-push) runs `bun run check` across the
workspace. It clears Git's local environment and closes stdin so CLI
manifest generation cannot mistake a ref update for a package path.
Run the same check locally to investigate a failure. Keep the hook enabled.
The [privacy check](../../scripts/check-privacy.sh) requires Gitleaks.

When enabled, [GitHub CI](../../.github/workflows/ci.yml) runs `bun run ci`
for pull requests targeting `main`. An upper PR targeting another branch
may have no such run. After retargeting, verify the checks for that head
and base. Report local and hosted results separately.

## Merging and cleanup

1. Start on the lowest open branch. Confirm its base is `main`, the remote
   head matches the reviewed commit, and required checks and approvals
   cover that revision. Inspect the merge method and run `gt merge --dry-run`.
   Graphite includes ancestors. If only the intended ready PR appears,
   the authorized integrator can run `gt merge --confirm`.
2. Verify the resulting commit and message on remote `main`. Before refreshing
   shared branches, check ownership and automatic cleanup settings. For a
   surviving published branch, `gt get <branch> --downstack --no-restack --no-checkout`
   limits the refresh to that branch and its ancestors. Check the updated
   tips against the remote before restacking. Avoid broad `gt sync` in a shared clone.
3. From the lowest affected remaining branch, confirm its new parent.
   Run `gt restack --upstack` only when all descendants are in scope.
   Inspect the resulting diffs, rerun affected checks and resubmit changed
   PRs. Repeat the head, base, review and CI checks before the next merge.
4. Once the work has landed and evidence is preserved, release only a
   finished checkout you own or have permission to remove. From the primary
   checkout, match its registered path and branch in `git worktree list --porcelain`.
   Check for active users and processes, then inspect
   `git -C "<path>" status --short --ignored` for edits and private files.
   Keep a dirty, offline or uncertain checkout intact. For a clean,
   disposable checkout, run `git worktree remove "<path>"` and verify the
   list again. If Git refuses because of a submodule, inspect its revision,
   local branches, stashes, ignored files and working tree separately.
   Stop if anything unique remains. Never force removal of an unverified
   checkout or prune disconnected worktrees.
5. Check `gt log short` for surviving children. Remove merged local branches
   you own with `gt delete <branch>`, leaves first, only when no child or
   checkout needs them. Remote deletion is a separate operation.

For other commands, see `gt <command> --help` or the
[Graphite command reference](https://graphite.com/docs/command-reference).
