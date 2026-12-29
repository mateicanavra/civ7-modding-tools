import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { subtreePushWithFetch } from "../../src/index.js";

const command = vi.hoisted(() => vi.fn<(bin: string, args: string[]) => string>());

vi.mock("node:child_process", () => ({
  execFile: (
    bin: string,
    args: string[],
    _opts: unknown,
    done: (error: Error | null, result?: { stdout: string; stderr: string }) => void
  ) => {
    try {
      done(null, { stdout: command(bin, args), stderr: "" });
    } catch (err) {
      done(err instanceof Error ? err : new Error("Unexpected failure"));
    }
  },
}));

const split = "c".repeat(40);
const url = "https://example.invalid/mod";
const pushes = () =>
  command.mock.calls.filter(([, args]) => args[0] === "push").map(([, args]) => args);
const push = (options = {}) =>
  subtreePushWithFetch("src", "origin", "staging", { expectedUrl: url, ...options });

function simulate(args: string[]): string {
  switch (args[0]) {
    case "--version":
    case "status":
    case "fetch":
    case "check-ref-format":
    case "push":
      return "";
    case "rev-parse":
      return fileURLToPath(new URL("../../", import.meta.url));
    case "remote":
      return args.length === 1 ? "origin" : url;
    case "ls-remote":
      return "ref: refs/heads/main\tHEAD\n";
    case "subtree":
      return args[1] === "split" ? split + "\n" : "";
    case "config":
      return args.at(-1)?.endsWith("pr-on-ff-block") ? "true" : "";
    default:
      throw new Error("Unexpected command " + args[0]);
  }
}

describe("subtree publication", () => {
  beforeEach(() => {
    command.mockReset().mockImplementation((bin, args) => {
      expect(bin).toBe("git");
      return simulate(args);
    });
  });

  it("pushes only the split, not a local branch or an implicit promotion", async () => {
    await push();
    expect(pushes()).toEqual([
      [
        "push",
        "--no-follow-tags",
        "--recurse-submodules=no",
        "--",
        "origin",
        split + ":refs/heads/staging",
      ],
    ]);
    expect(command.mock.calls.some(([, args]) => args[0] === "ls-remote")).toBe(false);
  });

  it("uses the same split for both destinations and lets Git enforce fast-forward", async () => {
    await push({ trunk: "main" });
    expect(pushes()).toEqual([
      [
        "push",
        "--no-follow-tags",
        "--recurse-submodules=no",
        "--",
        "origin",
        split + ":refs/heads/staging",
      ],
      [
        "push",
        "--no-follow-tags",
        "--recurse-submodules=no",
        "--",
        "origin",
        split + ":refs/heads/main",
      ],
    ]);
    expect(command).toHaveBeenCalledWith("git", [
      "subtree",
      "split",
      "--prefix=src",
      "HEAD",
      "origin",
    ]);
  });

  it("does not push twice for the same branch", async () => {
    await push({ trunk: "staging" });
    expect(pushes()).toHaveLength(1);
  });

  it("does not turn a failed split or a redirected push into a write", async () => {
    command.mockImplementation((_, args) => (args[1] === "split" ? "HEAD" : simulate(args)));
    await expect(push()).rejects.toThrow(/split/);
    command.mockImplementation((_, args) =>
      args.includes("--push") ? url + "\n" + url : simulate(args)
    );
    await expect(push()).rejects.toThrow(/push URL/);
    expect(pushes()).toHaveLength(0);
  });

  it.each(["before fetch", "after split", "after branch"])(
    "refuses to publish if the caller's remote was repointed %s",
    async (when) => {
      let changed = when === "before fetch";
      command.mockImplementation((_, args) => {
        if (changed && args[0] === "remote" && args[1] === "get-url") {
          return "https://example.invalid/another-mod";
        }
        if (when === "after split" && args[1] === "split") changed = true;
        if (when === "after branch" && args[0] === "push") changed = true;
        return simulate(args);
      });
      await expect(push({ trunk: "main" })).rejects.toThrow(
        when === "after branch" ? /staging.*main/ : /URL/
      );
      expect(pushes()).toHaveLength(when === "after branch" ? 1 : 0);
      if (when === "before fetch")
        expect(command.mock.calls.some(([, args]) => args[0] === "fetch")).toBe(false);
    }
  );

  it("rejects an invalid destination before the first write", async () => {
    command.mockImplementation((_, args) => {
      if (args[0] === "check-ref-format" && args[1].includes(":")) throw new Error("bad ref");
      return simulate(args);
    });
    await expect(push({ trunk: "other:refs/heads/unsafe" })).rejects.toThrow(/check-ref-format/);
    expect(pushes()).toHaveLength(0);
  });

  it("stops after the first failure and reports partial success without a GitHub fallback", async () => {
    for (const failedBranch of ["staging", "main"]) {
      command.mockClear().mockImplementation((_, args) => {
        if (args[0] === "push" && args.at(-1)?.endsWith("/" + failedBranch)) {
          throw new Error("rejected");
        }
        return simulate(args);
      });
      await expect(push({ trunk: "main" })).rejects.toThrow(
        failedBranch === "main" ? /staging.*main/ : /git push/
      );
      expect(pushes()).toHaveLength(failedBranch === "main" ? 2 : 1);
      expect(command.mock.calls.every(([bin]) => bin === "git")).toBe(true);
    }
  });
});
