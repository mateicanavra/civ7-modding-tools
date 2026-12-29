import * as gitOperations from "@civ7/plugin-git";
import { ux } from "@oclif/core";
import { afterEach, expect, test, vi } from "vitest";
import GitStatus from "../../../../src/commands/git/subtree/status";
import { run } from "../../../run";
import { expectLocal, repository } from "../../../support/git-repository";

afterEach(() => vi.restoreAllMocks());

test("subtree status accepts no slug and resolves the Git link, not the mod link", async () => {
  const { git, trace } = repository();
  git("config", "--local", "civ7.git.demo.remoteName", "second");
  git("config", "--local", "civ7.mod.demo.remoteName", "first");
  vi.spyOn(ux, "stdout").mockImplementation(() => {});

  expect(await run(GitStatus(gitOperations), ["--json"])).toEqual({});
  expect(await run(GitStatus(gitOperations), ["demo", "--json"])).toEqual({
    remoteName: "second",
    config: { trunk: "from-name" },
  });
  expectLocal(trace);
});
