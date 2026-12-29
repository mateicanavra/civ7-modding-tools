import * as gitOperations from "@civ7/plugin-git";
import { ux } from "@oclif/core";
import { afterEach, expect, test, vi } from "vitest";
import ModGitStatus from "../../../../src/commands/mod/git/status";
import { run } from "../../../run";
import { expectLocal, repository } from "../../../support/git-repository";

afterEach(() => vi.restoreAllMocks());

test("JSON omits missing and stale links, then matches the repaired URL locally", async () => {
  const { root, git, url, trace } = repository();
  const base = { repoRoot: root, modsPrefix: "mods/demo" };
  const json = () => run(ModGitStatus(gitOperations), ["demo", "--json", "--verbose"]);
  const diagnostics = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(ux, "stdout").mockImplementation(() => {});
  expect(await json()).toEqual(base);
  git("config", "--local", "civ7.mod.demo.remoteName", "second");
  git("config", "--local", "civ7.mod.demo.repoUrl", url + "-stale");
  expect(await json()).toEqual(base);
  git("config", "--local", "civ7.mod.demo.repoUrl", url);
  expect(await json()).toEqual({ ...base, remoteName: "first", config: { trunk: "from-url" } });
  expect(diagnostics).not.toHaveBeenCalled();
  expectLocal(trace);
});

test("text shows the saved remote's push settings without contacting it", async () => {
  const { root, git, url, trace } = repository();
  git("config", "--local", "civ7.mod.demo.remoteName", "second");
  git("config", "--local", "civ7.mod.demo.repoUrl", url);
  const output = vi.spyOn(ux, "stdout").mockImplementation(() => {});

  await run(ModGitStatus(gitOperations), ["demo"]);

  expect(output).toHaveBeenCalledWith(`Repo root: ${root}`);
  expect(output).toHaveBeenCalledWith("Subtree prefix: mods/demo");
  expect(output).toHaveBeenCalledWith("  trunk: from-name");
  expectLocal(trace);
});
