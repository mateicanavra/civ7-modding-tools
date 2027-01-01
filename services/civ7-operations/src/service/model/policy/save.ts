import type { SaveReceipt } from "../dto/index.js";
import type { Snapshot } from "../entities/index.js";
import type { MapRealization } from "../ports/index.js";
import type { MapReservation, Ownership } from "./ownership.js";

export type Save = Extract<Snapshot, { kind: "save-deploy" }>;
type Failure = Extract<SaveReceipt, { status: "failed" }>["safeFailureCategory"];

export async function executeSave(
  owner: Ownership,
  writer: MapReservation,
  initial: Save,
  input: Parameters<MapRealization["prepareSource"]>[0]
): Promise<Save> {
  const requestId = initial.receipt.requestId;
  const { realization } = writer.installation;
  const failed = (safeFailureCategory: Failure, saved?: boolean, deployed?: boolean): Save => ({
    ...initial,
    receipt: {
      requestId,
      ok: false,
      status: "failed",
      phase: "failed",
      safeFailureCategory,
      ...(saved === undefined ? {} : { saved }),
      ...(deployed === undefined ? {} : { deployed }),
      recoveryActions:
        safeFailureCategory === "config-exists" || safeFailureCategory === "source-conflict"
          ? ["edit-config"]
          : ["inspect-deploy-output"],
    },
  });
  await owner.progress(writer, {
    ...initial,
    receipt: { requestId, status: "running", phase: "saving", ok: true, recoveryActions: [] },
  });
  const source = await realization.prepareSource(input);
  if (
    source.recipe !== input.canonicalConfig.recipe ||
    source.configId !== input.canonicalConfig.id ||
    !source.sourceSha256
  )
    return failed("save", false, false);
  let writing = true;
  let deploying = false;
  try {
    const outcome = await source.write();
    if (outcome === "exists") return failed("config-exists", false, false);
    if (outcome === "source-conflict") return failed(outcome, false, false);
    writing = false;
    await owner.progress(writer, {
      ...initial,
      receipt: {
        requestId,
        status: "running",
        phase: "deploying",
        ok: true,
        saved: true,
        recoveryActions: [],
      },
    });
    deploying = true;
    const result = await realization.deployStable({
      recipe: source.recipe,
      configId: source.configId,
      sourceSha256: source.sourceSha256,
    });
    if (result.deployed !== true) throw new Error("Missing installation confirmation");
    return {
      ...initial,
      receipt: {
        requestId,
        status: "complete",
        phase: "complete",
        ok: true,
        saved: true,
        deployed: true,
        recoveryActions: [],
      },
    };
  } catch {
    // The adapter compares the exact written revision before restoring it. A
    // restored source does not establish what bytes an interrupted copy installed.
    try {
      const rollback = await source.rollback();
      const saved = rollback.restored || rollback.deleted ? false : undefined;
      return failed(
        writing ? "save" : deploying ? "deployment" : "dependency-unavailable",
        saved,
        deploying ? undefined : false
      );
    } catch {
      return failed("cleanup", undefined, deploying ? undefined : false);
    }
  }
}
