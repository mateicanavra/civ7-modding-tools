import type { TLocalizedValidationError } from "typebox/error";

/** Build the same escaped child pointer that TypeBox reports for a rejected property. */
export function propertyPath(parent: string, key: string): string {
  return `${parent}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`;
}

/**
 * TypeBox reports both a false schema per unknown key and an object-level summary.
 * Its error limit may truncate the summary, so retain every unpaired refusal.
 */
export function schemaDiagnostics(
  errors: readonly TLocalizedValidationError[]
): TLocalizedValidationError[] {
  return errors.filter(
    (error) =>
      error.keyword !== "boolean" ||
      !errors.some(
        (summary) =>
          summary.keyword === "additionalProperties" &&
          error.schemaPath === `${summary.schemaPath}/additionalProperties` &&
          summary.params.additionalProperties.some(
            (key) => error.instancePath === propertyPath(summary.instancePath, key)
          )
      )
  );
}
