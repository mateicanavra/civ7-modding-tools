import type { RunCorrelation } from "@civ7/studio-run-workspace";
import type { StandardMapConfigEnvelope } from "@swooper/swooper-physics/standard/map-config";

/** The entire data boundary between the host renderer and the game module. */
export type SwooperMapInput = Readonly<{ config: StandardMapConfigEnvelope }> &
  (
    | Readonly<{ kind: "catalog"; configHash: string; envelopeHash: string }>
    | Readonly<{ kind: "run"; seed: number; runCorrelation: RunCorrelation }>
  );
