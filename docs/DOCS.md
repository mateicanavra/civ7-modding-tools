# Write and preview a guide

Start with a question a reader would ask. **“Can I try a draft without
saving it?”** belongs on the [product page](PRODUCT.md#try-an-unsaved-revision-in-civ-vii).
The [Studio guide](../apps/mapgen-studio/README.md#configure-a-draft-for-play)
owns the controls. [The system guide](SYSTEM.md) explains which component
can act. Link to the procedure instead of copying it into all three.

## Preview the guides

After [checkout setup](process/CONTRIBUTING.md#getting-started), choose the
reader for the file you changed. Neither preview publishes the content.

| I changed… | Preview or check |
| --- | --- |
| A guide under `docs/` | Run `bun run docs:project` at the repository root. Open [the local manual](http://127.0.0.1:7979/). Refresh after edits. Stop with Ctrl+C. |
| The game and community reference under `apps/docs/` | Follow [Mintlify preview and checks](../apps/docs/TESTING.md). The authoring preview can rewrite code fences. |
| A component README or skill | Open the file in the Git checkout. Follow its links and test the example from the directory it names. |
| An illustrated study | Follow [Atlas](../apps/civ7-atlas/README.md). A reader build does not contain the books. |

The [manual sidebar](_sidebar.md) and search cover the starting points.
For a term in a deeper guide, try `git grep -in 'your phrase' -- docs/system`.
Check the edited page from a parent link and from a direct URL. Verify a
nested link, any changed heading and the way back. In the local reader,
links outside `docs/` can take you to the public repository. Check
unmerged changes in your checkout. See [CLI preview options](system/cli/OPERATIONS.md#documentation-preview)
for the direct command. The reader loads Docsify and diagram support from a CDN.
If you need to read offline, open the Markdown files directly.

`bunx --no-install nx run civ7-docs:check` checks the reference site inputs and the local
reader's link handling. It doesn't follow every link in the manual.

## Choose a home

| Reader's question | Maintained destination |
| --- | --- |
| What can I try first? | [README](../README.md) for first use, [Product](PRODUCT.md) for choices and consequences |
| Which component decides this? | [System](SYSTEM.md), then `system/` or the owning project |
| How can I work on the tools? | [Process](PROCESS.md) and `process/` runbooks |
| What's the direction? | [Roadmap](ROADMAP.md), not a status log |
| What should an agent inspect first? | The nearest [AGENTS.md](AGENTS.md) for ownership, [local skills](../.agents/skills/README.md) for a recurring Civ-specific request |

Use **ALL-CAPS** for the authoritative entry at a directory's scope and
**lowercase** for supporting pages. Keep existing paths and fragments
when practical. Give a procedure its own page when it has separate
prerequisites or a different way to verify success. Keep warnings beside
the action they qualify. For a component, show one caller, what it supplies,
what it receives and how to tell whether the call worked.

Use relative links from the source file, including the `.md` suffix.
A manual link beginning with `/system/` can work in a site and fail in
Git. MDX under `apps/docs/` uses its own site root. Keep official and
community sources attributed. Label older examples before their commands
and link to the [workspace SDK](system/sdk/overview.md) where it differs.

## Project records

Keep time-bound work in `projects/<slug>/`. Keep [Linear](process/LINEAR.md)
for tracking and [project memory](../AGENTS.md#project-memory-fluree)
for decisions and constraints. Historical [ADRs](system/ADR.md) remain
citable. Promote current behavior into the guide that owns it, then retire
superseded material to `_archive/` with filenames intact. Repair incoming
links and remove obsolete navigation.

### Project templates

Copy a template to the project, leaving the original intact:

- [Project](_templates/project.md) for an outcome spanning several changes.
- [Milestone](_templates/milestone.md) for acceptance and
  [branch order](process/GRAPHITE.md#stacks-and-milestones).
- [Issue](_templates/issue.md) when a local draft helps. Follow the
  [ID and linking workflow](process/LINEAR.md#id-assignment-and-linking-workflow).

## Public content boundary

This is a public repository. Use repository-relative paths, explicit
output directories and generic examples. Keep machine identities, personal
absolute paths, private addresses, credentials, deployment state and
receipts in private storage. The archive in this repository is public too.

Start commands from a named directory in the checkout. Use the workspace
tool or explain how to run it without a global install. If behavior differs
by platform, show how to locate the right input and verify the result.
Keep host aliases, drive layouts and local preferences out of guides,
`AGENTS.md` and skills.

In historical notes, `[workspace-root]` represents the parent of the
recorded checkouts. It is not a directory to create or a command to run.
Use a commit link for historical code that no longer exists on the branch.

Historical logs in the current tree have personal paths and private
addresses removed. Their scientific results and original receipt digests
remain, but the edited text is not a byte-exact capture. Preserve original
evidence privately when needed. A cleanup does not erase earlier Git
revisions or hosted pull requests.

## Check a change

Try the instructions with the prerequisites stated on the page. Test a
nearby task that should take a different path. For example, a pack install
should not lead to Controller setup. Check [the owning project](system/TESTING.md)
and update incoming links, the relevant [router](AGENTS.md) and skills
if the destination changed. For a MapGen guide, verify the named sources
and run `bunx --no-install nx run civ7-workspace:verify:mapgen-docs`.
