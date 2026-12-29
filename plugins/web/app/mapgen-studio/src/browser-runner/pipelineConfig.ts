import { type MapConfigEnvelope, snapshotPortableJsonValue } from "@swooper/mapgen-config";
import { Errors, type XSchema } from "typebox/schema";

export type PipelineConfig = MapConfigEnvelope["config"];

function isPipelineConfigSnapshot(value: unknown): value is PipelineConfig {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

type ConfigAdmissionResult =
  | Readonly<{ ok: true; value: PipelineConfig }>
  | Readonly<{
      ok: false;
      errors: ReadonlyArray<{ path: string; message: string }>;
    }>;

/** Admits recipe-owned pipeline data or returns no value when its schema rejects the input. */
export function admitPipelineConfig(args: {
  schema: XSchema;
  config: unknown;
  label: string;
}): ConfigAdmissionResult {
  const jsonConfig = snapshotPortableJsonValue(args.config);
  if (jsonConfig === undefined || !isPipelineConfigSnapshot(jsonConfig)) {
    return {
      ok: false,
      errors: [{ path: `/config/${args.label}`, message: "Config must be plain JSON data." }],
    };
  }

  const [isValid, schemaErrors] = Errors(args.schema, jsonConfig);
  if (!isValid) {
    return {
      ok: false,
      errors: schemaErrors.map((error) => ({
        path: `/config/${args.label}${error.instancePath}`,
        message: error.message,
      })),
    };
  }
  return { ok: true, value: jsonConfig };
}
