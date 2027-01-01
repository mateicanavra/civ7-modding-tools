import { spawnSync } from "node:child_process";

// Query the bundle without targeting the application or sending it Apple events.
const runningCount = `ObjC.import("AppKit")
$.NSRunningApplication.runningApplicationsWithBundleIdentifier("com.2k.civ7").count`;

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
export function createLaunchGame(platform: NodeJS.Platform, execute: Run) {
  return async (): Promise<Result> => {
    if (platform !== "darwin") return { status: "unsupported" };

    const probe = execute("/usr/bin/osascript", ["-l", "JavaScript", "-e", runningCount]);
    if (probe.error || probe.signal || probe.status !== 0) return { status: "failed" };
    const count = probe.stdout.trim();
    if (/^[1-9]\d*$/.test(count)) return { status: "already-running" };
    if (count !== "0") return { status: "failed" };

    // Use the registered Steam handler even when the game library has moved.
    const handoff = execute("/usr/bin/open", ["steam://rungameid/1295660"]);
    if (handoff.signal || handoff.status === null) return { status: "unknown" };
    if (handoff.error || handoff.status !== 0) return { status: "failed" };
    return { status: "requested" };
  };
}

export const launchGame = createLaunchGame(process.platform, run);
