# Game calls, player decisions and shared operations

A request can pass through all three services. Change the one that decides
the fact in question.

- **Can the game do or report this?** [Controller](civ7-controller/AGENTS.md)
  executes inside Civ. Use the correct shell, game or instance module.
  The [Tuner provider](../resources/civ7-tuner/AGENTS.md) carries calls.
  A connection alone cannot identify a loaded world.
- **Which actions can the player take this turn?** [Play](civ7-play/AGENTS.md)
  interprets observations and player choices. An available action is not
  authorization to send it.
- **May we write, or did we already try?** [Operations](civ7-operations/AGENTS.md)
  controls shared admission and recovery. Look up the original attempt.
  Neither a later success nor the latest shared activity settles a lost reply.

Changing what success means? [Follow the result back from the caller](../.agents/skills/civ7-product-authority/SKILL.md#trace-the-outcome).
For example, Operations reports whether a Save wrote the project map
and whether installation succeeded. Those are separate facts.

Before adding a procedure, compare neighboring modules. For example,
[Begin, Restart and Return to Menu](civ7-play/src/service/modules/session/AGENTS.md)
share player context but need different checks. Keep the differences in
the procedures. Prefer an existing public client when only a caller changes.

[Plugins](../plugins/AGENTS.md) authenticate requests with host-supplied
identity. Services authorize the actor and operation. Apps supply ready
capabilities. Expose selected procedures through the public client, not
private routers or resources acquired inside handlers. In the service's
installed `node_modules/@habitat-ai/sdk/README.md` read **Give managed
callers different operations** or **Name a capability the host supplies**.

Run `nx run <project>:check`. Test the [intended caller and one excluded
call](../.agents/skills/civ7-architecture-authority/references/service-callers.md#check-the-grant).
For an interrupted [Save](../apps/mapgen-studio/README.md#recover-a-save)
or [Play](../apps/mapgen-studio/README.md#recover-a-play-request), check
the original request without sending again. Keep [live trials](../docs/process/CIV-DEVELOPMENT-HOST.md)
separate from fixture checks.
