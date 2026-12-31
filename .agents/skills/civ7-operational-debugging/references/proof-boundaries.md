# Proof Boundaries

Use the [owner map](operational-paths.md) to identify who issued each
receipt. Never promote one receipt into a later outcome.

## Evidence Classes

| Evidence | Supports | Does not support |
| --- | --- | --- |
| Type/schema proof | Tested contract admission and rejection | Runtime behavior |
| Semantics test | Owner-local policy and transitions under supplied dependencies | External acquisition or host effects |
| Deterministic MapGen run | Exact portable artifact, metric, trace, or diagnostic result | Civ7 projection or loader acceptance |
| Generated artifact | Exact source/config produced recorded files or digests | Installation or execution |
| Installation receipt | Exact tree replacement at the selected Mods root | Loader acceptance or live behavior |
| Provider health/epoch | Concrete resource acquisition state at one epoch | Civ7 semantic readiness or gameplay success |
| Tuner state discovery | The endpoint advertised a named state | A Controller reply or a playable turn |
| Window-capture receipt | Selected raw window/image evidence | Controller readiness or gameplay state |
| Controller result | Typed native Civ7 fact, dispatch, or readback for one realm/boot/operation correlation | Gameplay recommendation or final run outcome |
| Play result | Actor-facing check/request/reconciliation and next action | Unobserved engine or external effects |
| App-adapter receipt | One exact physical filesystem/process effect | Service-owned semantic outcome |
| Civ 7 Operations result | Recorded disposition for the matched request | Current installed bytes or which world loaded |
| Projection test | Caller contract and translation behave as tested | Underlying owner correctness outside supplied facts |
| Fresh log window | Civ7 emitted the recorded lines during the bounded window | Absence of unsearched behavior or general success |
| Live observation | Exact exercised build/config/game path behaved as observed | Other seeds, sizes, patches, eras, or mod sets |
| Official resource corpus | Identified source revision contains the inspected facts | Current installed runtime or repo product policy |

## Report Labels

Use these labels for durable evidence.

- `contract`
- `semantics`
- `execution`
- `projection`
- `assembly`
- `generated`
- `installed`
- `loader`
- `live-behavior`

Operational prose may add precise qualifiers such as `resource-epoch-observed`,
`capture-receipt`, `logged`, or `unresolved`, but those qualifiers do not
collapse the normative classes.

## Mutation evidence

For mutations, record each observed stage separately.

```text
intent admitted
  -> effect requested
  -> dispatch disposition
  -> physical receipt or native readback
  -> consumer acceptance
  -> reconciliation
  -> final product outcome
```

Not every capability has every stage, but no missing stage may be inferred. An
ambiguous dispatch remains uncertain until its owner supplies fresh
reconciliation evidence.

## What to report

- Name the owner and public capability.
- Name exact input/config/build/resource epoch and operation/request identity.
- Name the target or command as discovered at execution time.
- Explain how the evidence window was bounded.
- State the strongest proof class supported.
- State the nearest stronger claim that remains unproved.
- State whether a retry is lawful.
