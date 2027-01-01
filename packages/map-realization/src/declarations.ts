import type { MapDefinition } from "@civ7/mapgen-game";
import type { MapModInput } from "@civ7/mapgen-game/registration";
import type { MapScriptInput } from "./map-script/input.js";
import { heartlandsHost } from "./products/heartlands.js";
import { standardHost } from "./products/standard.js";

export type ScriptBindings = Pick<MapScriptInput, "plotEffectAliases">;
export type PackContribution = Pick<MapModInput, "gameData" | "extraText"> & {
  readonly bindings?: ScriptBindings;
};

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
  /** Physical names supplied by the Controller for this recipe only. */
  draftBindings?: ScriptBindings;
  /** Decide once per recipe which physical rows and lookups travel with its pack members. */
  pack: ((namespace: string) => PackContribution) | null;
  contributions?: Omit<MapModInput, "module" | "maps">;
}>;

/** The build and the public host plans consume the same shipped set. */
export const declarations: readonly HostDeclaration[] = [standardHost, heartlandsHost];
