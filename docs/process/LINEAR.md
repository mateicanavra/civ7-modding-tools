# Track a change in Linear

Start with the outcome and what would demonstrate it. Search for an
existing issue before creating one. A small correction usually needs
only an issue. Use a [project or milestone](../DOCS.md#project-templates)
when multiple changes need a shared design, sequence or acceptance test.

## Write a useful issue

- **Title:** state the capability or correction. “Show which map a
  lost Play reply belongs to” is more useful than “Update API”.
- **Description:** include the reader or caller, scope, deliverables,
  acceptance criteria and verification. Link the relevant guide, source
  or design. Keep status and daily progress out of the description.
- **Fields:** use the project's actual team, milestone, priority and
  workflow. Choose one work-type label and only relevant aspects. If a
  parent and its children represent one estimate, estimate the parent.
- **Dependencies:** set the actual parent, blocked-by, blocking and
  related links. Explain what the dependency supplies. A URL alone
  does not establish a relationship.

For example, after a lost reply for request A, request B can succeed.
The check for A should still show A's receipt or an explicit unknown,
without submitting it again. “The latest request succeeded” would pass
even if recovery were broken.

<a name="id-assignment--linking-workflow"></a>

## ID assignment and linking workflow

If a repository draft is useful, copy the [issue template](../_templates/issue.md)
to `docs/projects/<slug>/issues/LOCAL-TBD.md`. Use the template's front
matter, including empty relationship lists. Keep the scope, acceptance
criteria and verification in `SYNC`. Leave local implementation notes in
`NOSYNC`. Both sections are public when committed.

1. Create the Linear issue and use the ID Linear assigns. Never reserve
   an ID by guessing the next number.
2. Rename the file with the assigned ID, update `id` and repair every
   reference to that draft. Add readable issue links under **Dependencies / Notes**
   as well as the structured relations.
3. Link to the maintained project record and guides. For multiple branches,
   mirror the [Graphite merge order](GRAPHITE.md#stacks-and-milestones) and
   note which stacks can progress independently.

## Report and close

Change status in Linear. Put verification, relevant commits and open
limits in comments. Check the audience and synchronization settings
before linking work to another system. Keep [private evidence](../DOCS.md#public-content-boundary)
out of public comments, Git and issue drafts.

Use a closing PR link only when merging proves the outcome. A merge
can close an issue automatically. If acceptance still needs a game
observation, use a non-closing reference and record that result separately.
Check the actual issue state and remaining dependencies after integration.
Promote lasting instructions into the [owning guide](../DOCS.md#choose-a-home).
