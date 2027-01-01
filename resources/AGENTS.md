# External access

First decide whether you need a new observation, a different way to get
one, or a different response to the same facts.

- Describe what a consumer can ask for and how failure is reported in the
  resource contract. For example, [file reads](filesystem/contract.ts)
  distinguish a missing path from an unavailable read.
- Change acquisition, cleanup and platform behavior in the provider. The
  [Effect file provider](filesystem/providers/effect-platform-node/index.ts)
  supplies read-only access. It does not install a mod or authorize a Save.
  [Archive and staging tools](../packages/plugin-files/src/index.ts)
  have a different job.
- Follow [Tuner](civ7-tuner/AGENTS.md) for a connection to game scripting
  states and [window capture](window-capture/AGENTS.md) for image acquisition.
  A timeout does not tell a service whether the game acted.
- Leave provider selection to [apps](../apps/AGENTS.md) and the response
  to those facts to [services](../services/AGENTS.md). Do not let a
  transport retry a player action on its own.

Check the consumer contract and concrete provider separately. For example,
`nx run-many -t check -p resource-filesystem,provider-filesystem-effect-platform-node`
checks both sides of file access. Exercise a real missing or changed file
in an isolated test directory, not a player profile. For a binding change,
read **Select providers for a service** in the installed Habitat SDK README.
