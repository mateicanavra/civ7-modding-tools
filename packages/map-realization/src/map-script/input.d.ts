import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { RunCorrelation } from "@civ7/studio-run-workspace";

/** The entire data boundary between the host renderer and the game module. */
export type MapScriptInput = Readonly<{
  config: MapConfigEnvelope;
  plotEffectAliases?: Readonly<Record<string, string>>;
}> &
  (
    | Readonly<{ kind: "catalog"; configHash: string; envelopeHash: string }>
    | Readonly<{ kind: "run"; seed: number; runCorrelation: RunCorrelation }>
  );
