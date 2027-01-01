import { selection } from "./heartlands.js";
import { catalogSelection } from "./swooper.js";

export type Pack = Readonly<{
  module: {
    id: string;
    version: number;
    name: string;
    description: string;
    authors: string;
  };
  members: readonly { recipe: string; configId: string }[];
}>;

/** Each pack opts in to individual project files, independent of shipped catalog membership. */
export const pack = {
  module: {
    id: "civ7-map-pack",
    version: 1,
    name: "Civ VII Map Pack",
    description: "Swooper and Orison maps in one standalone pack.",
    authors: "Civ VII Modding Tools",
  },
  members: [
    { recipe: "standard", configId: "swooper-earthlike" },
    { recipe: "standard", configId: "swooper-desert-mountains" },
    { recipe: "standard", configId: "sundered-archipelago" },
    { recipe: "orison-heartlands", configId: "orison-heartlands" },
  ],
} as const satisfies Pack;

/** Include the ordered membership in the staging receipt so a different selection cannot be installed. */
export function packSelection({ module, members }: Pack) {
  return { modId: module.id, mode: "pack", module, members } as const;
}

/** Each command name selects an independent build output and installation identity. */
export const releases = {
  swooper: catalogSelection(false, null),
  heartlands: selection,
  pack: packSelection(pack),
} as const;

export type Release = keyof typeof releases;

/** Restrict command arguments to declared releases before resolving output paths. */
export function isRelease(value: string): value is Release {
  return Object.hasOwn(releases, value);
}
