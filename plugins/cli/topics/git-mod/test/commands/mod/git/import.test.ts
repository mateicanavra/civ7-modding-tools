import * as gitOperations from "@civ7/plugin-git";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { run } from "../../../run";

const { importSubtree } = vi.hoisted(() => ({
  importSubtree: vi.fn(),
}));
vi.mock("../../../../src/subtree-workflows.js", () => ({
  subtreeWorkflows: () => ({ importSubtree }),
}));

import ModGitImport from "../../../../src/commands/mod/git/import";

describe("mod git import command", () => {
  beforeEach(() => vi.clearAllMocks());

  test("keeps the original Git failure", async () => {
    const failure = new gitOperations.GitError("remote rejected", ["fetch", "origin"]);
    importSubtree.mockRejectedValueOnce(failure);
    await expect(
      run(ModGitImport(gitOperations), ["my-mod", "--repoUrl", "https://example.invalid/mod"])
    ).rejects.toBe(failure);
  });

  test("identifies a rejection without an error message by the requested command", async () => {
    const cause = { reason: "fixture" };
    importSubtree.mockRejectedValueOnce(cause);
    await expect(
      run(ModGitImport(gitOperations), ["my-mod", "--repoUrl", "https://example.invalid/mod"])
    ).rejects.toMatchObject({
      _tag: "SubtreeFailure",
      command: "mod:git:import",
      message: "Could not complete mod:git:import.",
      cause,
    });
  });

  test("passes the URL and mod prefix to one import workflow", async () => {
    await run(ModGitImport(gitOperations), ["my-mod", "--repoUrl", "https://example.com/repo.git"]);
    expect(importSubtree).toHaveBeenCalledWith(
      expect.objectContaining({
        prefix: "mods/my-mod",
        repoUrl: "https://example.com/repo.git",
        slug: "my-mod",
      })
    );
  });

  test("requires the repository URL at the command boundary", async () => {
    await expect(run(ModGitImport(gitOperations), ["my-mod"])).rejects.toThrow(/repoUrl/);
    expect(importSubtree).not.toHaveBeenCalled();
  });
});
