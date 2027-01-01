import type { createSharedController } from "@civ7/controller-link";
import type { Effect } from "effect";

type Shell = ReturnType<typeof createSharedController>["shell"];
type Result<K extends "setupApply" | "hostStart"> = Effect.Success<ReturnType<Shell[K]>>;
type Applied =
  { setupWrites: "observed"; ready: boolean } | { setupWrites: "none" | "possible"; ready: false };
type Hosted = "withheld" | "returned-true" | "returned-false" | "unknown";

const stages = ["saved", "rules", "settings", "human", "options", "ready"] as const;

/** Each session owns one linear setup sequence and at most one conditional Host. */
export function shellSetup<
  I,
  Evidence extends { revision: number; step: (typeof stages)[number]; human: boolean },
>(
  initial: Evidence,
  matches: (installation: I) => boolean | Promise<boolean>,
  pinned: (reply: Pick<Parameters<Shell["setupApply"]>[0], "requestId" | "target">) => boolean,
  inspect: () => Promise<Evidence | undefined>,
  change: (expected: Evidence) => Promise<Result<"setupApply">>,
  host: (expected: Evidence) => Promise<Result<"hostStart">>,
  onReady?: (readback: Evidence) => void
) {
  // Consume each permission before the first await. Nothing in apply can invoke hostStart.
  let pending = initial.step === "ready" ? undefined : initial;
  let ready = initial.step === "ready" ? initial : undefined;
  if (ready) onReady?.(ready);
  const apply = async (installation: I): Promise<Applied> => {
    const before = pending;
    pending = undefined;
    if (!before || !(await matches(installation))) return { setupWrites: "none", ready: false };
    let expected: Evidence = before;
    let writes: "possible" | "observed" = "possible";
    try {
      // One write and one fresh read per required stage. A changed revision alone
      // never permits a repeated setter or Host from an earlier setup.
      while (expected.step !== "ready") {
        const step = expected.step;
        if (writes === "observed" && !(await matches(installation)))
          return { setupWrites: writes, ready: false };
        const result = await change(expected);
        if (result.status !== "matched") {
          if (result.status === "indeterminate") return { setupWrites: writes, ready: false };
          return { setupWrites: writes === "observed" ? "observed" : "none", ready: false };
        }
        if (!pinned(result)) return { setupWrites: writes, ready: false };
        const { value } = result;
        if (value.kind === "partial")
          return {
            setupWrites: writes === "observed" ? "observed" : value.setupWrites,
            ready: false,
          };
        if (value.kind !== "applied")
          return { setupWrites: writes === "observed" ? "observed" : "none", ready: false };
        writes = "observed";
        const fresh = await inspect();
        if (
          !fresh ||
          stages.indexOf(fresh.step) <= stages.indexOf(step) ||
          (step === "settings" && fresh.human !== expected.human)
        )
          return { setupWrites: writes, ready: false };
        expected = fresh;
      }
      onReady?.(expected);
      ready = expected;
      return { setupWrites: "observed", ready: true };
    } catch {
      return { setupWrites: writes, ready: false };
    }
  };
  return {
    ...(pending ? { apply } : {}),
    async hostStart(installation: I): Promise<Hosted> {
      const expected = ready;
      ready = undefined;
      if (!expected || !(await matches(installation))) return "withheld";
      try {
        const result = await host(expected);
        if (result.status !== "matched")
          return result.status === "indeterminate" ? "unknown" : "withheld";
        if (!pinned(result) || result.value.kind === "unknown") return "unknown";
        if (result.value.kind !== "returned") return "withheld";
        return result.value.accepted ? "returned-true" : "returned-false";
      } catch {
        return "unknown";
      }
    },
  };
}
