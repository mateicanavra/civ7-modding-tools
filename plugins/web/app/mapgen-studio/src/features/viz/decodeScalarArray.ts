import {
  assertVizBinaryByteLength,
  type VizBinaryLayout,
  type VizBinarySource,
  type VizScalarFormat,
} from "@civ7/mapgen-viz";

type VizScalarBinaryLayout = Extract<VizBinaryLayout, { format: VizScalarFormat }>;

/** Validate the layout before creating a typed view without copying the worker's buffer. */
export function decodeScalarArray(
  buffer: ArrayBuffer,
  layout: VizScalarBinaryLayout,
  label: string
): VizBinarySource {
  assertVizBinaryByteLength(buffer.byteLength, layout, label);
  const { format } = layout;
  switch (format) {
    case "u8":
      return new Uint8Array(buffer);
    case "i8":
      return new Int8Array(buffer);
    case "u16":
      return new Uint16Array(buffer);
    case "i16":
      return new Int16Array(buffer);
    case "i32":
      return new Int32Array(buffer);
    case "f32":
      return new Float32Array(buffer);
  }
}
