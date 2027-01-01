---
name: civ7-product-authority
description: |
  Use for Civ 7 product decisions such as "what can a confirmed Save promise?", "may the CLI say this draft loaded?", "who decides the player outcome?", "does the API change the meaning of this result?", "can we remove this consumer contract?" or "what can installation prove?". For implementation placement use civ7-architecture-authority. For a particular lost reply use civ7-operational-debugging.
---

# Decide what the caller can promise

Start with the player’s or author’s question. A map author can ask
**Did my Save finish?** or **Will the next game use these settings?**
The first needs the outcome of that Save. The second needs evidence of
the selected script and inputs at launch.

- For an actual interruption, [recover the original request](../civ7-operational-debugging/references/debugging-workflow.md#save-or-play-is-unclear).
- For a module, service binding or permission, [trace the caller](../civ7-architecture-authority/SKILL.md#services-and-plugins).
- For a change to the promise across callers, trace the outcome below.

## Trace the outcome

1. [Find the governing decision](references/source-map.md). Identify the
   actor, their role and goal, the authorized channel, and whether the
   task changes state or answers a question.
2. [Identify who owns each fact](references/capability-map.md). For a Save,
   Civ 7 Operations decides the result. A daemon adapter reports the file
   write and installation. The UI presents that result. A successful file
   comparison today cannot settle a missing reply.
3. [Trace the flow](references/flow-set.md) through the caller. Check the
   [outcome policy](references/policy-map.md#outcome-policy) for the
   difference between admission, attempted effect, receipt, reconciliation
   and confirmation. Compare success with one interrupted attempt.
4. [Limit the claim to the evidence](references/source-map.md#evidence-classes).
   If a package name, route or green test appears to decide product
   meaning, [check for a mistaken inference](references/failure-patterns.md).

For a change spanning owners, record the [capability](assets/capability-record-template.md)
and [flow](assets/flow-record-template.md) in the owning work. Before
reshaping or removing a public surface, [account for its consumers](assets/consumer-contract-gate-template.md).
For a durable change, follow the [update protocol](references/update-protocol.md)
and put the [decision](assets/authority-change-note.md) in its owning source.
