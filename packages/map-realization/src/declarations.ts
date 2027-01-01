import type { MapDefinition } from "@civ7/mapgen-game";
import type { MapModInput } from "@civ7/mapgen-game/registration";
import { heartlandsHost } from "./products/heartlands.js";
import { standardHost } from "./products/standard.js";

export type HostDeclaration = Readonly<{
  definition: MapDefinition;
  directory: string;
  memberIds: readonly string[];
  program: Readonly<{
    definition: string;
    input?: string;
    emittedSuffix: string;
    inputDigest: string;
    programDigest: string;
    minify?: boolean;
    logPrefix?: string;
  }>;
  module: MapModInput["module"];
  installId?: string;
  disabledParameters?: readonly string[];
  contributions?: Omit<MapModInput, "module" | "maps">;
}>;

/** The build and the public host plans consume the same shipped set. */
export const declarations: readonly HostDeclaration[] = [standardHost, heartlandsHost];
