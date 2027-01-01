import { snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import { project } from "../products/heartlands.js";

/** Only declared members belong to the release. The host admits each recipe and renders the mod. */
export function mapFiles(inputs: readonly unknown[]) {
  if (inputs.length !== project.memberIds.length) throw new Error("Incomplete release membership.");
  return project.plan(
    inputs.map((input, index) => {
      const envelope = snapshotMapConfigEnvelope(input);
      if (!envelope || envelope.id !== project.memberIds[index]) {
        throw new Error(`Invalid map registration for ${project.memberIds[index]}.`);
      }
      return envelope;
    })
  );
}
