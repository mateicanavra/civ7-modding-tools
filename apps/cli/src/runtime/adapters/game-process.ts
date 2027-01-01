import { execFile } from "node:child_process";
import { promisify } from "node:util";

// Read the local bundle count without targeting the game or sending it Apple events.
const runningCount = `ObjC.import("AppKit")
$.NSRunningApplication.runningApplicationsWithBundleIdentifier("com.2k.civ7").count`;

type Observation = { status: "observed"; count: number } | { status: "unsupported" | "unknown" };

export function createGameProcessObserver(
  platform: NodeJS.Platform,
  read: (program: string, args: string[]) => Promise<string>
) {
  return async (): Promise<Observation> => {
    if (platform !== "darwin") return { status: "unsupported" };
    try {
      const output = await read("/usr/bin/osascript", ["-l", "JavaScript", "-e", runningCount]);
      const value = output.trim();
      const count = Number(value);
      if (/^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(count)) {
        return { status: "observed", count };
      }
    } catch {
      // A failed query cannot establish that Civ is absent.
    }
    return { status: "unknown" };
  };
}

const execute = promisify(execFile);
export const observeGameProcess = createGameProcessObserver(
  process.platform,
  async (file, args) => {
    const { stdout } = await execute(file, args, { encoding: "utf8", timeout: 3000 });
    return stdout;
  }
);
