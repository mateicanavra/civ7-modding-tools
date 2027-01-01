import { type Static, type TObject, Type } from "typebox";
import { type TTypedArraySchema, TypedArraySchemas } from "../schema/typed-array.js";
import { captureOwnDataRecord } from "../snapshot/own-data.js";
import { type Artifact, defineArtifact } from "./contract.js";

type Formats = typeof TypedArraySchemas;
type Fields = Readonly<Record<string, keyof Formats>>;
type GridSchema<F extends Fields> = TObject<{
  [K in keyof F]: TTypedArraySchema<Static<ReturnType<Formats[F[K]]>>, "map-grid">;
}>;

/** Defines named artifacts with one value per map tile, using Core's typed-array contracts. */
export function grids<const Namespace extends string>(namespace: Namespace) {
  return <const Name extends string, const F extends Fields>(
    name: Name,
    fields: F
  ): Artifact<Name, `artifact:${Namespace}.${Name}`, GridSchema<F>> => {
    const entries = captureOwnDataRecord<keyof Formats>(fields, `grid "${name}"`);
    if (entries.length === 0) throw new TypeError(`grid "${name}" requires fields`);
    const properties = Object.fromEntries(
      entries.map(({ key, value }) => {
        if (!Object.hasOwn(TypedArraySchemas, value))
          throw new TypeError(`Unknown grid format at ${name}.${key}`);
        return [
          key,
          TypedArraySchemas[value]({
            cardinality: "map-grid",
            description: `${key} field on ${name}.`,
          }),
        ];
      })
    );
    return defineArtifact({
      name,
      id: `artifact:${namespace}.${name}` as const,
      schema: Type.Object(properties, { additionalProperties: false }) as GridSchema<F>,
    });
  };
}
