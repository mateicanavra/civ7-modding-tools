import { Mod } from "@mateicanavra/civ7-sdk";

import type { CivilizationPackage } from "./types.js";

export const manifest = {
  id: "macnsqueeze-dacia",
  version: "1",
  name: "Dacia",
  description:
    "Adds the ancient Dacian civilization with unique units and buildings to Civilization VII",
  authors: "macnqueeze",
};

export function assembleDacia(content: CivilizationPackage) {
  const { civilization, units, constructibles, unlocks } = content;
  const components = [content, ...units, ...constructibles];
  return new Mod(manifest).add([
    civilization,
    ...units.map(({ unit }) => unit),
    ...constructibles.map(({ constructible }) => constructible),
    ...unlocks
      .filter(({ selection }) => selection === "shell-and-game")
      .map(({ builder }) => builder),
    ...units.flatMap(({ abilities }) => abilities ?? []),
    ...components.flatMap(({ imports }) => imports ?? []),
  ]);
}
