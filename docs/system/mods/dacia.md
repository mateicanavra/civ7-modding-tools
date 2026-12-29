# Dacia release

This private application assembles the Dacia civilization, Falxman, Murus Engineer,
Mountain Sanctuary and Murus Dacicus into one Civilization VII mod. It does
not add a playable leader. Civilization VII loads the files, not the build
program.

| Identity | Value |
| --- | --- |
| Source root | `apps/dacia-civ-mod` |
| Workspace package | `civ-mod-dacia` |
| Nx project | `mod-dacia` |
| Manifest ID | `macnsqueeze-dacia` |
| Installation folder | `mod-swooper-civ-dacia` |

## Build and inspect

From the repository root:

```sh
bunx nx run mod-dacia:build
bunx nx run mod-dacia:check
```

The build writes `apps/dacia-civ-mod/dist/mod/`. The check builds the mod
and tests the resulting manifest, the payload and the relationships between
them. Neither command installs it. `mod-dacia:docs` serves the repository
reader on loopback.

Only run `mod-dacia:deploy` or `mod-dacia:build:deploy` when you intend to
replace the installed folder. Both require the release and the Civ CLI builds.

## Content selection

- `src/civilizations/dacia.ts` selects the units, buildings, modifiers, icon
  and unlocks. `src/mod.ts` passes those contributions to the
  [workspace SDK](../sdk/overview.md). `src/build.ts` writes one build.
- The shell lists Mongolia and Prussia as Modern choices and Catherine as an
  Exploration choice with bias 6. All three selections are **shell only**.
  Their separate gameplay rules are not in the shipped mod.
- A test builds a separate Catherine fixture. Selecting the gameplay rule
  must include its database and localized text. That proves packaging,
  not age, reward or translation correctness. The rule refers to
  `LOC_UNLOCK_PLAY_AS_CATHERINE_DACIA_*`, while the authored text supplies
  `LOC_PLAY_AS_CATHERINE_DACIA_TOOLTIP`. Reconcile the references and
  confirm the intended ages before enabling a rule.
- The civilization binds 16 modifiers to its trait. Mountain Sanctuary
  keeps its three +1 yield rows and three +1 adjacency rows. The separate
  +3 Influence modifier is an unselected candidate, not an additional
  bonus in this build. Verify the intended terrain requirements and values
  before changing the selection.
- The required local icon is `src/assets/Dacia_alt.png`. The build refuses
  a missing input before replacing previous output. The unit and building
  icons use the game's `blp:` identifiers. They are not local files.
