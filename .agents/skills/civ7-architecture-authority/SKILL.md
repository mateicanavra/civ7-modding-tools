---
name: civ7-architecture-authority
description: |
  Use in Civ7 Modding Tools to place a capability, design a service or plugin, compare sibling procedures, review an oRPC grant or trace a Controller ticket across an interrupted transport. Examples include "does this need a new module?", "which Play methods can this Local API route call?", "who binds Tuner?", "where should the shared map compiler live?", "which imports can Studio use?" and "which Habitat blueprint applies?". For changes to what a caller may conclude, use civ7-product-authority.
---

# Civ7 Architecture Authority

Start with a caller and one outcome. Who decides it, who can act and who
can settle an uncertain result? Use the [accepted model](references/source-map.md)
to place the work. Current code shows what runs today. A passing blueprint
can still leave the same decision in three places.

## Services and plugins

Before adding files, [compare neighboring operations](references/service-callers.md).
Try the change against the existing contract, context, router and grants.
Follow both success and a lost reply. If a step disappears, which decision,
authority, lifetime, realm crossing or caller contract disappears with it?

- [Adding a player action](references/service-callers.md#compare-session-actions) involves different choices in Play, Operations and Controller.
- [Exposing an existing read](references/service-callers.md#trace-a-manual-seed-read) may change only a caller projection.
- [Checking who can send](references/service-callers.md#check-the-grant) starts with the bound client. Test a denied call alongside the allowed one.
- [Losing ticket collection](references/service-callers.md#recover-a-lost-reply) can leave dispatch uncertain even if collection never ran.

For example, [Play A loses its reply while the author edits B](../../../docs/system/ARCHITECTURE.md#studio-and-map-deployment).
Trace which client can check A. Recent activity, the displayed draft and
a live seed read each answer a different question.

For the installed service and plugin examples, [match the SDK to the owner](references/source-map.md#find-the-installed-guidance).
When available, use `dev:orpc` for framework mechanics, adding `dev:effect-orpc` and
`dev:effect-ts` at an Effect boundary. For work that must resume across
processes, check who retains the original request before considering
`dev:inngest` or `dev:effect-inngest`. A workflow cannot become a second writer.

## Other placement decisions

- Check [ownership boundaries](references/ownership-boundaries.md) for packages, providers, apps, map realization and the Controller mod. Separate portable definitions, host effects and service decisions.
- Use the [mental model](references/mental-model.md) to distinguish fact ownership, app construction and caller projection. Review [failure patterns](references/failure-patterns.md) for a facade or private import that bypasses the owner.
- For structural migrations, use the [existing preflight](assets/structural-slice-preflight.md) and [implementation checks](references/implementation-gates.md). Follow consumers through the move and verify the displaced path is gone.
- Before changing enforcement, consult the [Civ7 rule design guide](../../../.habitat/AUTHORITY-TOOL-SEPARATION.md#review-a-proposed-rule). Identify a valid alternative and the defect the proposed rule would catch.

For a change to player meaning or a public promise, start with
[product authority](../civ7-product-authority/SKILL.md). For an actual incident,
[recover the original request](../civ7-operational-debugging/SKILL.md).
Report contract, caller, installation and live evidence separately.
