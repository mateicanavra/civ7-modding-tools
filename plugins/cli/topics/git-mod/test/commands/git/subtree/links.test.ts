import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as gitOperations from "@civ7/plugin-git";
import { ux } from "@oclif/core";
import { afterEach, expect, test, vi } from "vitest";
import GitClear from "../../../../src/commands/git/subtree/clear";
import GitList from "../../../../src/commands/git/subtree/list";
import GitRemove from "../../../../src/commands/git/subtree/remove";
import ModClear from "../../../../src/commands/mod/git/clear";
import ModList from "../../../../src/commands/mod/git/list";
import ModRemove from "../../../../src/commands/mod/git/remove";
import { run } from "../../../run";
import { expectLocal, repository } from "../../../support/git-repository";

afterEach(() => vi.restoreAllMocks());

for (const { domain, list, remove, clear } of [
  { domain: "git", list: GitList, remove: GitRemove, clear: GitClear },
  { domain: "mod", list: ModList, remove: ModRemove, clear: ModClear },
]) {
  test(`${domain} list keeps native JSON and verbose diagnostics separate`, async () => {
    const { git, trace } = repository();
    const repoUrl = "https://example.invalid/x?branch=foo";
    git("config", "--local", `civ7.${domain}.example.name.repoUrl`, repoUrl);
    const logs = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(ux, "stdout").mockImplementation(() => {});
    expect(await run(list(gitOperations), ["--json", "--verbose"])).toEqual([
      { slug: "example.name", repoUrl, branch: null },
    ]);
    expect(logs).not.toHaveBeenCalled();
    const output = vi.spyOn(ux, "stdout").mockImplementation(() => {});
    await run(list(gitOperations), []);
    expect(output).toHaveBeenCalledWith(`example.name: ${repoUrl} branch=(none)`);
    expectLocal(trace);
  });

  test(`${domain} link cleanup leaves matching directories at the root and launch path alone`, async () => {
    const { root, git, trace, url } = repository();
    const key = `civ7.${domain}.one.repoUrl`;
    const prefix = domain === "git" ? "one" : "mods/one";
    const nested = join(root, "nested");
    const tracked = join(root, prefix, "tracked");
    const ignored = join(nested, prefix, "ignored.local");
    mkdirSync(join(root, prefix), { recursive: true });
    mkdirSync(join(nested, prefix), { recursive: true });
    writeFileSync(join(root, ".gitignore"), "*.local\n");
    writeFileSync(tracked, "project source");
    writeFileSync(ignored, "uncommitted work");
    git("add", "--", tracked);
    git("check-ignore", "--", ignored);

    const expectFiles = () => {
      expect(readFileSync(tracked, "utf8")).toBe("project source");
      expect(readFileSync(ignored, "utf8")).toBe("uncommitted work");
    };
    const cwd = process.cwd();
    try {
      process.chdir(nested);
      for (const [command, args] of [
        [remove, ["one"]],
        [clear, []],
      ] as const) {
        vi.spyOn(ux, "stdout").mockImplementation(() => {});
        git("config", "--local", key, url);
        await expect(run(command(gitOperations), [...args, "--deleteLocal"])).rejects.toThrow(
          /--deleteLocal/
        );
        expect(git("config", "--local", key).toString().trim()).toBe(url);
        expectFiles();

        await run(command(gitOperations), [...args]);
        expect(git("config", "--local", "--list").toString()).not.toContain(key.toLowerCase());
        expectFiles();
      }
    } finally {
      process.chdir(cwd);
    }
    expectLocal(trace);
  });

  test(`${domain} forgets only the selected links and preserves remotes`, async () => {
    const { git, trace, url } = repository();
    const other = domain === "mod" ? "git" : "mod";
    const key = `civ7.${domain}.one.repoUrl`;
    git("config", "--local", key, url);
    git("config", "--local", `civ7.${domain}.two.branch`, "main");
    git("config", "--local", `civ7.${other}.one.repoUrl`, url);

    expect(git("config", "--local", key).toString().trim()).toBe(url);

    const single = vi.spyOn(ux, "stdout").mockImplementation(() => {});
    await run(remove(gitOperations), ["unknown"]);
    expect(single).toHaveBeenCalledWith("No matching config entry found.");
    await run(remove(gitOperations), ["--repoUrl", url]);
    expect(single).toHaveBeenCalledWith("Removed config for one.");
    const all = vi.spyOn(ux, "stdout").mockImplementation(() => {});
    await run(clear(gitOperations), []);
    expect(all).toHaveBeenCalledWith("Cleared 1 config entry.");
    await run(clear(gitOperations), []);
    expect(all).toHaveBeenCalledWith("No stored config entries to clear.");
    expect(git("config", "--local", `civ7.${other}.one.repoUrl`).toString().trim()).toBe(url);
    expect(git("remote", "get-url", "first").toString().trim()).toBe(url);
    expectLocal(trace);
  });
}
