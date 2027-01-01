# Flow Set

Use these chains to trace actor intent through owner-local facts. Every arrow
preserves authority; every proof supports only its named claim.

## Official Facts

```text
identified Civ7 installation/resources
  -> qualified extraction and publication receipts
  -> published official-resource revision
  -> deterministic generated types/policy
  -> public pure consumers
```

Honest close: source identity, revision, digest, and generated-currentness.

Forbidden claim: generated contracts prove current live-engine behavior.

## Generic Mod Definition And Production Realization

```text
mod-author intent
  -> SDK plus portable mod definition
  -> admitted definition and deterministic render plan
  -> matching realization app's finite build/deploy entrypoint
  -> qualified materialization and installation receipts
  -> independent loader and live-behavior evidence
```

Honest close: each definition, artifact, installation, loader, and live fact is
reported independently.

Forbidden claim: definition or generated output proves installation or loader
acceptance.

## Swooper Definition And Generation

```text
map-author intent
  -> Swooper portable definition
  -> MapGen product-neutral language/mechanics
  -> admitted config and deterministic execution
  -> artifacts, trace, metrics, diagnostics, and visualization
  -> owner Questions about the exact inputs and result
```

Honest close: deterministic Swooper truth for the admitted config, seeds,
setup, and map size.

Forbidden claim: browser projection or deterministic artifacts are
engine-current Civ7 truth.

## Map Configuration Authoring

Studio edits and exports a draft locally. Export includes the map config.
Record setup and seeds separately to reproduce a preview.

For [Save & Deploy](../../../../apps/mapgen-studio/README.md#save-a-map),
Civ 7 Operations admits the request through the authenticated Local API.
The definition validates and serializes the config. Daemon adapters write
the project source and install the selected catalog using the shared map
renderer. Check the [original request](../../../../apps/mapgen-studio/README.md#recover-a-save)
for each outcome. A source write alone cannot establish installation.
Even a confirmed Save cannot establish which world loaded.

## Studio Play

```text
Play the current draft
  -> Studio web plugin via the Civ 7 Local API
  -> Civ 7 Operations public client
  -> operation admission, identity, order, and state
  -> app-bound config/run/log/realization/clock capabilities
  -> daemon adapter replaces only the registered Controller draft script
  -> public controller-client setup/readback facts
  -> Civ 7 Operations correlation, reconciliation, and final semantic outcome
  -> Studio projection
```

[Studio Play](../../civ7-operational-debugging/references/debugging-workflow.md#studio-play-is-unavailable)
uses the enabled Controller add-on. It requires no named Save.
Civ 7 Operations decides the outcome using the daemon’s physical receipts
and observations.

Forbidden claim: API return, physical deployment receipt, or controller readback
alone is the Civ 7 Operations outcome.

## Civ7 Controller

```text
live-operator or dependent-capability intent
  -> CLI/API projection or public service dependency
  -> host app selects Tuner and verifies controller realm/boot identity
  -> host app binds the public controller client to the versioned ingress
  -> typed envelope carrying no operation implementation body
  -> closed native operation executed by controller TypeScript inside Civ7
  -> correlated native fact, dispatch, readback, refusal, or uncertainty
  -> requesting owner
```

Honest close: exact host-access evidence plus the controller-issued realm/boot
and native operation result.

Forbidden claim: raw transport success or native dispatch is gameplay value or
acceptance.

## Actor-Facing Play

```text
Independent read
  -> CLI or selected Local API route -> Play reader
  -> Controller observation -> Play interpretation -> caller

Shared player action
  -> Local API -> Operations admission -> selected Play client
  -> player checks -> typed Controller operation
  -> Play outcome and no-repeat advice
  -> Operations receipt and reconciliation -> caller
```

Honest close: no-op, refusal, confirmed effect, or explicit reconciliation with
the next safe action.

Forbidden claim: a shared live prerequisite gives the controller actor-facing Play
authority.

## Raw Diagnostic

```text
qualified operator
  -> explicit diagnostic projection
  -> app-owned raw-exec adapter
  -> ready Tuner resource
  -> exact raw response and audit evidence
```

This path is not imported by Controller, Play, Civ 7 Operations, or ordinary product
commands. Window capture is likewise separate generic diagnostic/app evidence.

## CLI Projection

```text
terminal actor
  -> CLI app and its selected topic descriptors
  -> one topic projection
  -> app-bound public client or qualified capability
  -> owner result
  -> structured terminal presentation
```

Forbidden claim: a command owns provider lifecycle, service policy, or a
parallel contract.

## Proof Composition

```text
owner fact
  -> exact input/revision/epoch/environment
  -> named proof class
  -> caller projection
  -> actor Question and next lawful action
```

Generated, installed, loader, and live-behavior facts may all exist, conflict,
or be absent independently. No projection chooses a strongest status.
