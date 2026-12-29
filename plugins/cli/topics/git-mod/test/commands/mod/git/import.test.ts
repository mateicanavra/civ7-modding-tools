import * as gitOperations from "@civ7/plugin-git";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { run } from "../../../run";

const { configureRemote, importSubtree } = vi.hoisted(() => ({
  configureRemote: vi.fn(),
  importSubtree: vi.fn(),
}));
vi.mock("../../../../src/subtree-workflows.js", () => ({
  subtreeWorkflows: () => ({ configureRemote, importSubtree }),
}));

import ModGitImport from "../../../../src/commands/mod/git/import";

describe("mod git import command", () => {
  beforeEach(() => vi.clearAllMocks());

  test("keeps the original Git failure and stops before import", async () => {
    const failure = new gitOperations.GitError("remote rejected", ["fetch", "origin"]);
    configureRemote.mockRejectedValueOnce(failure);
    await expect(
      run(ModGitImport(gitOperations), ["my-mod", "--repoUrl", "https://example.invalid/mod"])
    ).rejects.toBe(failure);
    expect(importSubtree).not.toHaveBeenCalled();
  });

  test("identifies a rejection without an error message by the requested command", async () => {
    const cause = { reason: "fixture" };
    configureRemote.mockRejectedValueOnce(cause);
    await expect(
      run(ModGitImport(gitOperations), ["my-mod", "--repoUrl", "https://example.invalid/mod"])
    ).rejects.toMatchObject({
      _tag: "SubtreeFailure",
      command: "mod:git:import",
      message: "Could not complete mod:git:import.",
      cause,
    });
    expect(importSubtree).not.toHaveBeenCalled();
  });

  test("configures remote then imports subtree", async () => {
    await run(ModGitImport(gitOperations), ["my-mod", "--repoUrl", "https://example.com/repo.git"]);
    expect(configureRemote).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "my-mod",
        repoUrl: "https://example.com/repo.git",
      })
    );
    expect(importSubtree).toHaveBeenCalledWith(
      expect.objectContaining({
        prefix: "mods/my-mod",
        slug: "my-mod",
      })
    );
  });

  test("requires the repository URL at the command boundary", async () => {
    await expect(run(ModGitImport(gitOperations), ["my-mod"])).rejects.toThrow(/repoUrl/);
    expect(configureRemote).not.toHaveBeenCalled();
    expect(importSubtree).not.toHaveBeenCalled();
  });
});
