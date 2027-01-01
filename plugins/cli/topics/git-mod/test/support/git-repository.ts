import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, vi } from "vitest";

export function repository() {
  const temp = mkdtempSync(join(tmpdir(), "civ7-mod-status-"));
  onTestFinished(() => {
    vi.unstubAllEnvs();
    rmSync(temp, { recursive: true, force: true });
  });
  return initializeRepository(realpathSync(temp));
}

// The caller owns the temp directory and the lifetime of Vitest's environment stubs.
export function initializeRepository(root: string) {
  const trace = join(root, ".git", "trace.jsonl");
  vi.stubEnv("GIT_COMMON_DIR", undefined);
  vi.stubEnv("GIT_INDEX_FILE", undefined);
  vi.stubEnv("GIT_CONFIG", undefined);
  vi.stubEnv("GIT_CONFIG_PARAMETERS", undefined);
  vi.stubEnv("GIT_CONFIG_COUNT", "0");
  vi.stubEnv("GIT_DIR", join(root, ".git"));
  vi.stubEnv("GIT_WORK_TREE", root);
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
  vi.stubEnv("GIT_CONFIG_GLOBAL", join(root, "empty-config"));
  vi.stubEnv("GIT_ALLOW_PROTOCOL", "");
  vi.stubEnv("GIT_TERMINAL_PROMPT", "0");
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
  git("init", "-q");
  const url = "https://example.invalid/team/one.git";
  git("remote", "add", "first", url);
  git("remote", "add", "second", "https://example.invalid/team/two.git");
  git("config", "--local", "civ7.repo-example-invalid-team-one.trunk", "from-url");
  git("config", "--local", "civ7.repo-example-invalid-team-two.trunk", "from-name");
  vi.stubEnv("GIT_TRACE2_EVENT", trace);
  return { root, url, git, trace };
}

// Block transports above and check the attempts: a swallowed fetch failure is not offline.
export function expectLocal(trace: string) {
  const commands = readFileSync(trace, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .filter((event) => event.event === "cmd_name")
    .map((event) => event.name);
  expect(commands).toContain("config");
  expect(commands.filter((name) => ["fetch", "ls-remote", "pull", "push"].includes(name))).toEqual(
    []
  );
}
