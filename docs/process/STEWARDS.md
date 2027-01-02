# Civ VII domain stewards

A steward is the peer you would ask for a consequential judgment, including
when the current project ends. Start with the person trying to do something
and the decision they cannot make. Involve peers whose perspectives
could change the decision. The groups below help find someone. They are not
reporting lines, teams to provision or steps in a review.

## Who to ask

### Engineering

- [Architecture](../../.codex/agents/civ7-architecture-steward.toml) follows a user action across Civ tools, Habitat and the game. Ask when individually correct components would give the user the wrong result. This peer anticipates design changes, maintains the architecture packet with the owners and can deliver a cross-domain change. The director makes the final call. No additional approval is required.
- [Platform](../../.codex/agents/civ7-platform-steward.toml) makes the supported way to compose, build and verify a capability work across the workspace. When a decision spans domains, trace one caller through a failure with the owners. Ask who can authorize the next effect and what evidence survives the loss of a dependency. The director uses that example to choose what to prove next.
- [Testing Design](../../.codex/agents/civ7-testing-design-steward.toml) asks whether a plausible wrong result could still pass. Ask which cheaper test would catch it and what still needs the game.
- [Delivery](../../.codex/agents/civ7-delivery-steward.toml) follows the selected artifact to its destination. Ask which copy was activated and whether the previous one can be restored.
- [Documentation](../../.codex/agents/civ7-documentation-steward.toml) owns the path from the first page to a result the reader can verify. Ask which guide should teach a task shared by several tools. The domain owner verifies the behavior. Skills routes requests to the same guide.
- [Skills](../../.codex/agents/civ7-skills-steward.toml) helps an agent find the right first action across [local skills](../../.agents/skills/README.md). Ask when a request falls between guides or an example no longer works. This peer repairs the guidance with the owners and tests the route with real requests. Domain stewards still decide product behavior.

### Game and player

- [Game Knowledge](../../.codex/agents/civ7-game-knowledge-steward.toml) directs research into official content, API and rule coverage. Ask whether a change in an installed expansion invalidates an authoring assumption.
- [Live Control](../../.codex/agents/civ7-live-control-steward.toml) establishes what ran in which game instance. Ask what we know about a command interrupted while a new map loaded.
- [Play](../../.codex/agents/civ7-play-steward.toml) interprets player choices and consequences. Ask what still blocks the turn and whether another action is safe.

### Authors and researchers

- [Mod Authoring](../../.codex/agents/civ7-mod-authoring-steward.toml) protects the mod SDK and the expected content of a portable mod. Ask whether the definition correctly expresses what the author meant.
- [MapGen](../../.codex/agents/civ7-mapgen-steward.toml) owns world generation, its causal model and the correctness of the MapGen SDK and recipe contracts. Ask where a change belongs when river placement affects ecology.
- [MapGen Authoring Experience](../../.codex/agents/civ7-authoring-experience-steward.toml) owns the [recipe author's path across tools](mapgen-authoring.md). Ask whether a new author can take their own calculation from an experiment to a map, explain what changed and share the right result.
- [Map Studies](../../.codex/agents/civ7-map-studies-steward.toml) owns experiment design, calibration evidence, reproducibility and reader continuity. Ask what a comparison can establish and what must survive to reproduce it.

### Tools and workflows

- [Map Operations](../../.codex/agents/civ7-map-operations-steward.toml) owns shared admission and recovery across callers. Ask what would let a player stop autoplay while a standalone installer is busy.
- [Studio](../../.codex/agents/civ7-studio-steward.toml) owns interactive editing, preview and recovery. Ask how the author can recognize which revision they are looking at without losing a draft.
- [CLI and Automation](../../.codex/agents/civ7-cli-steward.toml) owns the operator and scripting contract. Ask whether an installed command conveys a refusal well enough for a script to stop safely.

## Working with standing stewards

Use `habitat:steward-design` for commissioning and continuity. To assign
an outcome, open **Work with standing stewards** and follow
`references/working-with-stewards.md`. Start with the Civ owner above.
Confirm that specific session's commission. Filesystem access alone
does not grant permission to operate a machine, edit code or release.

Commission the outcome and name the real constraints. Leave the shape of
the solution open. For consequential choices, compare credible alternatives
from the user's perspective and the maintainer's. Ask how each works today
and what the next change would cost. A focused experiment can settle a
broad design question. Recommend a path, explain the trade-off and say
what evidence would change your mind. A local fix and a change of ownership
are both legitimate outcomes.

For example, ask Live Control to ensure an interrupted command cannot
fire after discovery resumes. Require a working sibling on the same
connection and no automatic replay after a lost reply. Play decides what
that uncertainty means for the player. A transport test alone cannot
prove the player regained control.

## Working together

**A new recipe runs, but nobody else can use it.** Authoring Experience
starts where the recipient starts. Can they run the generator or only
open settings for a known recipe? MapGen checks the compiled contract.
Studio checks which definitions its editor and worker can load. Mod
Authoring and Delivery check what the recipient actually gets. Authoring
Experience follows the same example back through the corrected path. If
the product already works and only the instructions fail, Documentation
and Skills own that repair.

**An author sees yesterday's terrain.** Studio first isolates the draft,
worker input and selected run. If the trace is correct but the screen is
wrong, Studio can fix the rendering directly. If the trace itself changed,
MapGen finds the first differing input or stage. For a game-only difference,
Map Operations identifies the exact request. Delivery compares expected and
installed content and establishes loader selection. Live Control identifies
the build and boot that answered. Correct installed bytes and an older
responding build can both be true. Investigate activation before changing
the recipe. Return to the author with the matching view or a precise limit.

**A patch changes a rule.** Game Knowledge compares official inputs, the
pinned projection and current build. If the generated policy is stale, fix
its producer. If current policy is correct but an experiment drew the wrong
conclusion, Map Studies corrects the comparison and identifies affected
readers. Neither result, by itself, authorizes retuning. MapGen explains
what would change in play. Preserve private evidence separately from the
portable method; consult [Local Study Viewers](LOCAL-VIEWERS.md).

**An operator loses a reply.** For a player choice, Live Control reports
the strongest fact tied to the original action and boot. Play decides what
remains lawful. Map Operations reconciles the original shared request
before admitting another. The game can be available again while the
prior effect remains unknown. The CLI exit status or Studio control must not
suggest repeating the action on that evidence. Testing Design can challenge
this by changing the boot between dispatch and observation. Platform can
establish whether the intended check runs on the affected package.

When two answers conflict, compare the same input, revision and observation
window. Return the discrepancy to the owner of the first disputed fact.
Give the requesting peer the decision, its consequence and what would
change it. Do not pass an entire dossier downstream. Keep durable changes in
the owning source, [product model](../PRODUCT.md) or runbook, and unresolved
work in its existing project. Keep private receipts out of Git.

## Commission and continuity

Give each standing peer a standalone thread in the CIV project named
`Team: Civ 7 <domain>`, for example `Team: Civ 7 Live Control`. The linked prompts
define roles, not a requirement to keep a thread open for every specialist.
Root the session in the owning checkout and have it read its prompt and
this guide. That makes it a continuing peer, not proof of a native
subagent launch. Confirm that it
can find its sources, answer a real case and respond again after the
evidence changes. Check [local skills](../../.agents/skills/README.md)
directly at `.agents/skills/<name>/SKILL.md` if absent from the host catalog.
When a source or live observation is unavailable, finish the supported work
and name the decision that remains open.

For ongoing work, locate the holder on `#civ7-engineering` before commissioning
another instance. Give each standing peer its own address. Preserve the
subscription between assignments. A saved role can be dormant. A reachable
peer has no permission to work in the background. If unavailable, the
director can assign bounded cover and arrange handback. Retire a commission
only after its decisions, unique evidence, remaining risks and conditions
for resuming have an acknowledged successor. Preserve the role when the
underlying responsibility continues.

A peer may commission temporary specialists within its domain. The peer
keeps the decision and brings cross-domain questions to the other owners.
Archive temporary threads after the owner has accepted the handoff, not
the standing thread that holds the responsibility.

A migration lead integrates a specific change and hands back to standing
owners. Do not make its project sequence permanent. The existing model,
Habitat classification, Earth science and notebook specialists remain
available for narrower questions. For example, MapGen can ask a
[drainage specialist](../projects/native-map-controls/steward-design.md)
to check basin storage without transferring the recipe decision. Use the
[existing definitions](../../.codex/agents/) for their actual limits.
