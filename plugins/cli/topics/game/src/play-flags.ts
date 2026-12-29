import { Flags } from "@oclif/core";

export const jsonFlag = Flags.boolean({
  description: "Emit machine-readable JSON",
  default: false,
});

export function parseComponentId(value: string) {
  let id: unknown;
  try {
    id = JSON.parse(value);
  } catch {
    throw new Error("Component ID must be valid JSON");
  }
  const valid = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);
  if (
    typeof id !== "object" ||
    !id ||
    !("owner" in id) ||
    !("id" in id) ||
    !valid(id.owner) ||
    id.owner < 0 ||
    id.owner > 1024 ||
    !valid(id.id) ||
    id.id < 0 ||
    id.id > 2147483647 ||
    Object.keys(id).some((key) => !["owner", "id", "type"].includes(key)) ||
    ("type" in id && !valid(id.type))
  ) {
    throw new Error(
      "Component ID must include nonnegative integer owner and id fields and an optional integer type"
    );
  }
  return {
    owner: id.owner,
    id: id.id,
    ...("type" in id && valid(id.type) ? { type: id.type } : {}),
  };
}

export const componentId = Flags.custom<ReturnType<typeof parseComponentId>>({
  parse: async (value) => parseComponentId(value),
});

const bounds = Flags.custom<{ x: number; y: number; width: number; height: number }>({
  parse: async (value) => {
    const parts = value.split(",");
    if (parts.length !== 4 || !parts.every((part) => /^\d+$/.test(part))) {
      throw new Error("Use four unsigned decimal integers for x,y,width,height.");
    }
    const [x, y, width, height] = parts.map(Number);
    if (x + width > 2147483647 || y + height > 2147483647) {
      throw new Error("Neither x + width nor y + height can exceed 2147483647.");
    }
    if (!width || !height || width * height > 512) {
      throw new Error("Use positive dimensions covering at most 512 plots.");
    }
    return { x, y, width, height };
  },
});

export const mapBounds = bounds({
  description:
    "Map rectangle as x,y,width,height with zero-based coordinates and at most 512 plots",
  required: true,
});
