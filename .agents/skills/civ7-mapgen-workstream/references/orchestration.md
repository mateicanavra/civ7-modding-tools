# MapGen Workstream Orchestration

Use this for a request substantial enough to require investigation, competing
designs, implementation slices, and layered proof.

## 1. Intake And Route

Classify the requested outcome before studying files:

- portable definition behavior;
- reusable MapGen mechanics;
- realization/build/deploy behavior;
- Save and Studio Play behavior in Civ 7 Operations;
- foundational live observation;
- caller projection/display behavior.

If intent is ambiguous, use `cognition:inquiry-design`. The output is a
provisional owner, required proof class, and the first falsifier.

## 2. Frame

Use `cognition:framing-design` to record:

- actor and desired outcome;
- hard constraints and explicit non-goals;
- current evidence versus assumptions;
- owner boundaries that must not move accidentally;
- falsifier and stop condition.

For a symptom, include the generation-versus-display discriminator from
`facet-verification.md` immediately.

## 3. Design The Investigation

Use `cognition:investigation-design` to choose the minimum evidence that can
discriminate between plausible causes. A good brief names:

- exact recipe/config/seeds or run operation;
- artifacts, metrics, diagnostic layers, projections, and live facts to read;
- authoritative source for each fact;
- parallelizable lanes;
- stop conditions;
- evidence that would overturn the leading explanation.

Do not select an implementation before this brief can falsify it.

## 4. Analyze In Parallel

For meaningful behavioral work, use independent lanes:

| Lane | Question |
| --- | --- |
| Definition structure | Which domains, modules, operations, artifacts, stages, steps, configs, and tests are affected? |
| Physics/gameplay | Which process or player outcome is wrong, and what is modeled/approximated/absent? |
| Civ7 policy | Which official/static/runtime legality and intent facts constrain the solution? |
| Verification | Which proof could actually close the claim, and which identity/correlation links may remain? |
| Realization/run | Does the change cross generated artifact, installation, loader, Civ 7 Operations, host-access, or controller boundaries? |
| Projection | Could correct values be rendered or translated incorrectly? |

Use `cognition:team-design` for lane ownership and synthesis mechanics. Keep
live mutation in one coordinated lane because the installed Mods tree, Civ7
process, and active run are shared mutable state.

### Physical Coupling Review

Before accepting a changed physical model or extending an inconclusive
investigation into another campaign, route the decision-relevant coupling:

- `earth-relief-climate-steward`: relief, thermal or moisture meaning and its
  climate/landscape/habitat consequences, including changes without a relief edit.
- `earth-basin-drainage-steward`: basin, lake and river mechanisms, including
  upstream forcing changes that could alter water balance, discharge or terrain.
- `mapgen-sdk-simplicity-steward`: the selected authoring shape, not physical
  model selection or a substitute for either Earth review.

Use only the roles implicated by the named decision. For a shared physical
change, give the relevant reviewers the same candidate, source/config/scenario
identity and evidence, with separate consequence questions. Launch with bounded
context, not copied conversation history. A numerical-only change can reuse the
physical review when meanings, input vintages and consumer wiring are unchanged.

Record the material quantity chains in the existing expectation ledger:
producer, meaning/units/support, artifact or iteration vintage, actual consumer,
consequential outcome and smallest discriminating proof. Identify similarly
named but non-interchangeable fields and absent feedback. Reviewers distinguish
a deliberate approximation from a demonstrated defect or unresolved risk;
missing coupling is not permission to build a larger simulator.

The parent closes cross-role questions and records accept/revise/unresolved
dispositions before adopting behavior. Recheck affected chains after a material
change to meaning, vintage, geometry or consumer wiring; do not replay the whole
review history. Before accepting the slice, compare actual consumer evidence
with the declared expectations. A prompt, diagram or reviewer agreement is not
proof that the resulting map improved. Existing scientific, cohort and native
gates retain their separate claims.

## 5. Design Alternatives

Use `cognition:system-design` to carry at least two meaningful shapes when the
change affects model or ownership. Compare them by:

- earliest truthful causal locus;
- definition/realization separation;
- artifact and state ownership;
- reversibility and A/B testability;
- Civ7 legality and player value;
- proof cost and unresolved correlation risk;
- downstream consumers and public contracts.

For behavioral work, complete the expectation ledger before choosing tuning
values. For structural work, declare identities and outputs that must hold. For
display work, declare the raw-value and interaction truth the view must preserve.

## 6. Implement One Owner At A Time

Slice by complete behavior, not directory:

- definition slice: operation/strategy/artifact/step/stage plus focused proof;
- realization slice: shared program and file plan, then the relevant release or daemon receipt;
- run slice: Civ 7 Operations contract/semantics plus exact app adapter and
  projection changes;
- observation slice: controller operation plus public consumer;
- display slice: projection/UI behavior over fixed owner evidence.

Use `assets/recipe-scaffolds.md` for portable definition authoring after
checking the live source. Do not create a compatibility layer merely to retain
a superseded ownership shape.

## 7. Verify Each Slice

Run the narrowest graph-owned checks for the owner. Record target names from
`bunx --no-install nx show project <name> --json` at execution time.

Per slice:

- contract/structure;
- focused semantics;
- deterministic execution where behavior moves;
- projection proof where caller behavior moves;
- generated/install proof where physical output moves.

At a behavior milestone:

- stable metric cohort against the pre-declared ledger;
- exact realization build and install receipt;
- request identity and matching receipts from Civ 7 Operations when involved;
- for authorized live claims, fresh logs and correlated native observations within their visibility limits;
- parity only when every required identity link is present.

Use `facet-verification.md` and `assets/live-verification-runbook.md`.

## 8. Adversarial Review

Before declaring the result complete, ask:

- Did the model improve the declared regime or merely the inspected seed?
- Did a downstream projection overwrite correct truth?
- Did the change move policy or state into the wrong owner?
- Did Civ7 legality or gameplay quality regress?
- Did any install, log, capture, or readback receipt get promoted into a
  stronger claim?
- Could an uncertain mutation be repeated by this workflow?
- Does the change depend on a path, command, or superseded component that is
  not part of the accepted destination?

Structure authority comes from the sealed capability packet, nearest
`AGENTS.md`, Habitat laws, Nx graph, TypeScript, and owner tests.

## 9. Refine

Return to the earliest failed layer:

- wrong physical hypothesis -> redesign;
- target moves but hold guard fails -> revise the model;
- deterministic values wrong -> definition;
- values right but display wrong -> projection;
- generated artifact wrong -> realization;
- physical receipt wrong -> app adapter;
- service phase/outcome wrong -> Civ 7 Operations;
- live observation stale/partial -> access/controller correlation;
- identity unresolved -> preserve the block rather than weakening parity.

Live-only compatibility fixes should be focused slices with their own proof.

## 10. Finalize

Use the repository's accepted OpenSpec/change-packet process for bounded work
and `habitat:systematic-workstream` when closure requires a corpus-wide repeated
evidence loop. Follow the repo's Graphite process with `dev:graphite`; this
skill does not duplicate branch mechanics.

The final record must name:

- actor outcome and owner changes;
- exact definition/config/build/run identities;
- targets and commands discovered and executed;
- proof class per claim;
- consumer impact;
- unresolved links and lawful next action;
- intentionally excluded work.

## Learning-Layer Stewardship

Use the repository's read-only notebook stewards for accepted causal
explanations, not as an alternative scientific-model approval process:

1. `mapgen-evidence-steward` qualifies one learner question against an immutable
   revision, owner decisions and retained proof. Supply candidate source paths,
   evidence identities and known contradictions. For a recheck, also supply the
   existing lesson/card and changed dependencies with revisions. Missing material
   proof yields DEFER; a narrow supported claim can be ELIGIBLE WITH LIMITS.
2. `mapgen-algorithm-explainer` consumes an eligible card, pinned sources,
   related-page map and renderer constraints. It returns a causal narrative,
   checked illustrative example and faithful diagram specification, separately
   from its claim-to-source and verification notes.
3. `mapgen-notebook-editor` shapes a bounded set of those lessons into a learning
   path. Supply the frame, cards, drafts, navigation constraints and the pinned
   recipe-order source. Conceptual prerequisites and recipe execution order are
   distinct. Partial coverage stays explicit.

The parent integrates and verifies the result. Use a fresh evidence reader
after material scientific edits; return disputed physical meaning to the
existing Earth stewards rather than granting the learning layer model authority.
Recheck when an input's meaning, producer, calculation, controlling consumer or
acceptance evidence changes. A merged PR or a passing test count does not renew
scientific admission automatically.

These roles neither edit nor publish, run models or native games, choose a new
viewer framework, nor own a permanent content format. Read-only configuration
is a requested runtime constraint, not a claim about the caller's actual tool
isolation. Parent verification must distinguish prompt behavior, configuration
discovery and enforced runtime permissions. Keep deployment paths, private raw
receipts and machine custody in the launch packet, not public agent definitions.

## Gate Summary

| Gate | Required before passing |
| --- | --- |
| Investigation | leading explanation can be falsified |
| Behavioral design | expectation ledger and hold guards declared |
| Structural design | invariant and consumer set declared |
| Implementation | one truthful owner per fact/effect/outcome |
| Deterministic verification | exact inputs and reproducible evidence captured |
| Realization | generated, installed, loader, and live claims remain distinct |
| Studio Play request | phases, receipts, correlation, reconciliation, and outcome remain visible |
| Closure | proof labels honest; no unresolved fact silently promoted |
