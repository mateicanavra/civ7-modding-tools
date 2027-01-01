import type { EngineAdapter } from "@civ7/adapter";
import type { ResourceJob, Wonder, Wonders } from "./plan.js";

/** A model may rank and accept within a single synchronous phase, never retain access. */
export function placementPhase(run: (check: () => void) => unknown) {
  let open = true;
  const check = () => {
    if (!open) throw Error("Placement phase closed");
  };
  try {
    const result = run(check);
    if (result && typeof result === "object" && typeof Reflect.get(result, "then") === "function")
      throw Error("Placement must finish synchronously");
  } finally {
    open = false;
  }
}

export function wonderWriter(
  width: number,
  height: number,
  definitions: Wonder[],
  limit: number,
  stamp: Wonders["stamp"]
): Wonders["stamp"] {
  const roster = new Set(definitions),
    placed = new Set<number>();
  return (tile, d) => {
    if (!roster.has(d) || placed.has(d.key) || placed.size >= limit)
      throw Error("Outside wonder selection");
    if (
      !Number.isInteger(tile.x) ||
      !Number.isInteger(tile.y) ||
      tile.x < 0 ||
      tile.y < 0 ||
      tile.x >= width ||
      tile.y >= height
    )
      throw Error("Invalid wonder tile");
    if (!stamp(tile, d)) return false;
    placed.add(d.key);
    return true;
  };
}

type ResourcePort = Pick<
  EngineAdapter,
  "width" | "height" | "NO_RESOURCE" | "getResourceType" | "setResourceType"
>;
type ResourcePolicy = {
  canPlace: (x: number, y: number, id: number) => boolean;
  nameOf: (observed: number) => string | undefined;
};

/** The official blue-noise pass has already applied weights. Its readback can be a hash, not an index. */
export function resourceWriter(adapter: ResourcePort, jobs: ResourceJob[], policy: ResourcePolicy) {
  const byId = new Map(
    jobs.map((j) => [j.id, { name: j.name, eligible: new Set(j.eligible), left: j.count }])
  );
  if (byId.size !== jobs.length || jobs.some((j) => !Number.isSafeInteger(j.count) || j.count < 0))
    throw Error("Invalid deposit budget");
  return (index: number, id: number) => {
    const job = byId.get(id);
    if (
      !job ||
      !Number.isSafeInteger(index) ||
      index < 0 ||
      index >= adapter.width * adapter.height ||
      !job.eligible.has(index) ||
      !job.left
    )
      throw Error("Outside proposed deposit budget or eligibility");
    const x = index % adapter.width,
      y = Math.floor(index / adapter.width);
    if (adapter.getResourceType(x, y) !== adapter.NO_RESOURCE || !policy.canPlace(x, y, id))
      return false;
    adapter.setResourceType(x, y, id);
    const observed = adapter.getResourceType(x, y);
    if (!Number.isInteger(observed) || observed === adapter.NO_RESOURCE)
      throw Error("Resource write not confirmed at " + index);
    if (policy.nameOf(observed) !== job.name) throw Error("Mismatched resource at " + index);
    job.left--;
    return true;
  };
}

/** Validate a complete proposal before a single player is moved. Never fall back after a write. */
export function seatPlayers(
  ids: readonly number[],
  choice: readonly number[] | null,
  capacity: number,
  required: number,
  ops: {
    distance: (a: number, b: number) => number;
    place: (tile: number, player: number) => void;
    fallback: () => number[];
  }
) {
  const valid = (p: number) => Number.isInteger(p) && p >= 0 && p < capacity;
  if (
    !ids.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !Number.isSafeInteger(id) || id < 0)
  )
    throw Error("Invalid roster");
  const admissible =
    choice &&
    choice.length === ids.length &&
    new Set(choice).size === ids.length &&
    Array.from(choice).every(
      (p, i) => valid(p) && choice.slice(0, i).every((q) => ops.distance(p, q) >= required)
    );
  if (!admissible) {
    const native = ops.fallback();
    const chosen = ids.map((id) => native[id]);
    if (chosen.some((p) => !valid(p)) || new Set(chosen).size !== ids.length)
      throw Error("Invalid native starts");
    return chosen;
  }
  ids.forEach((id, k) => ops.place(choice[k], id));
  return [...choice];
}
