import { spawnSync } from "node:child_process";

import { observeGameProcess } from "./game-process.js";

type Result = {
  status: "requested" | "already-running" | "unsupported" | "failed" | "unknown";
};

function run(program: string, args: string[]) {
  return spawnSync(program, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

type Run = (
  program: string,
  args: string[]
) => Pick<ReturnType<typeof run>, "status" | "stdout" | "error" | "signal">;

/** A successful handoff says nothing about installation, loading or main-menu readiness. */
export function createLaunchGame(observe: typeof observeGameProcess, execute: Run) {
  return async (): Promise<Result> => {
    const observation = await observe();
    if (observation.status === "unsupported") return { status: "unsupported" };
    if (observation.status !== "observed") return { status: "failed" };
    if (observation.count > 0) return { status: "already-running" };
    if (observation.count !== 0) return { status: "failed" };

    // Use the registered Steam handler even when the game library has moved.
    const handoff = execute("/usr/bin/open", ["steam://rungameid/1295660"]);
    if (handoff.signal || handoff.status === null) return { status: "unknown" };
    if (handoff.error || handoff.status !== 0) return { status: "failed" };
    return { status: "requested" };
  };
}

export const launchGame = createLaunchGame(observeGameProcess, run);
