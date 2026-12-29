import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@civ7/plugin-git", () => ({
  configureRemoteAndFetch: vi.fn().mockResolvedValue("added"),
  subtreeAddFromRemote: vi.fn().mockResolvedValue(undefined),
  subtreePushWithFetch: vi.fn().mockResolvedValue(undefined),
  subtreePullWithFetch: vi.fn().mockResolvedValue(undefined),
  getSubtreeConfig: vi.fn(),
  getRemotePushConfig: vi.fn().mockResolvedValue({}),
  getRemoteDefaultBranch: vi.fn(),
  getRemoteUrl: vi.fn(),
  saveSubtreeConfig: vi.fn(),
}));

import * as git from "@civ7/plugin-git";
import {
  configureRemoteAndFetch,
  getRemoteDefaultBranch,
  getRemotePushConfig,
  getRemoteUrl,
  getSubtreeConfig,
  saveSubtreeConfig,
  subtreeAddFromRemote,
  subtreePullWithFetch,
  subtreePushWithFetch,
} from "@civ7/plugin-git";
import { isNonEmptyDir, subtreeWorkflows } from "../../../../src/subtree-workflows.js";

const { configureRemote, importSubtree, pullSubtree, pushSubtree } = subtreeWorkflows(git);

describe("git utilities", () => {
  describe("isNonEmptyDir", () => {
    it("returns false for non-existent path", () => {
      expect(isNonEmptyDir(path.join(os.tmpdir(), "no-such-dir"))).toBe(false);
    });

    it("detects empty directories", () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "git-util-empty-"));
      try {
        expect(isNonEmptyDir(dir)).toBe(false);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it("detects directories with files", () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "git-util-non-empty-"));
      try {
        fs.writeFileSync(path.join(dir, "file.txt"), "hi");
        expect(isNonEmptyDir(dir)).toBe(true);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  });

  describe("subtree helpers", () => {
    const logger = { log: vi.fn() };
    beforeEach(() => {
      vi.resetAllMocks();
    });

    it("importSubtree wires plugin-git helpers", async () => {
      mockRemote(undefined, "foo");
      await importSubtree({
        domain: "mod",
        slug: "foo",
        prefix: "mods/foo",
        branch: "main",
        logger,
      });
      expect(configureRemoteAndFetch).not.toHaveBeenCalled();
      expect(subtreeAddFromRemote).toHaveBeenCalledWith(
        "mods/foo",
        "foo",
        "main",
        { squash: false, autoUnshallow: false, allowDirty: false },
        {}
      );
    });

    const publish = { domain: "mod", slug: "foo", prefix: "mods/foo", branch: "staging", logger };

    function mockRemote(
      repoUrl: string | null = "https://example.invalid/linked.git",
      remoteName = "origin",
      branch: string | null = null
    ) {
      vi.mocked(getSubtreeConfig).mockResolvedValue({ slug: "foo", remoteName, repoUrl, branch });
      vi.mocked(getRemoteUrl).mockResolvedValue("https://example.invalid/linked.git");
    }

    it("refuses a missing remote or unresolved branch before pushing", async () => {
      vi.mocked(getSubtreeConfig).mockResolvedValue(undefined);
      await expect(pushSubtree(publish)).rejects.toThrow(/No remote configured/);
      mockRemote();
      await expect(pushSubtree({ ...publish, branch: undefined })).rejects.toThrow(
        /No branch specified/
      );
      expect(subtreePushWithFetch).not.toHaveBeenCalled();
    });

    it("does not use a saved policy or a trunk name as permission to promote", async () => {
      mockRemote();
      vi.mocked(getRemotePushConfig).mockResolvedValue({
        autoFastForwardTrunk: true,
        createPrOnFfBlock: true,
        prAutoMerge: true,
      });
      await pushSubtree({ ...publish, trunk: "main" });
      expect(getRemotePushConfig).not.toHaveBeenCalled();
      expect(getRemoteDefaultBranch).not.toHaveBeenCalled();
      expect(vi.mocked(subtreePushWithFetch).mock.calls[0]?.[3]?.trunk).toBeUndefined();
    });

    it.each([
      ["explicit", "saved", "explicit"],
      [undefined, "saved", "saved"],
      [undefined, undefined, "default"],
    ])(
      "selects explicit %s, then saved %s, then the remote default",
      async (trunk, saved, expected) => {
        mockRemote();
        vi.mocked(getRemotePushConfig).mockResolvedValue({ trunk: saved });
        vi.mocked(getRemoteDefaultBranch).mockResolvedValue("default");
        await pushSubtree({ ...publish, autoFastForwardTrunk: true, trunk });
        expect(getRemoteDefaultBranch).toHaveBeenCalledTimes(trunk || saved ? 0 : 1);
        expect(vi.mocked(subtreePushWithFetch).mock.calls[0]?.[3]?.trunk).toBe(expected);
      }
    );

    it("never guesses a destination when trunk lookup fails", async () => {
      mockRemote();
      vi.mocked(getRemotePushConfig).mockResolvedValue({});
      vi.mocked(getRemoteDefaultBranch).mockResolvedValue(null);
      await expect(pushSubtree({ ...publish, autoFastForwardTrunk: true })).rejects.toThrow(
        /--trunk/
      );
      expect(subtreePushWithFetch).not.toHaveBeenCalled();
    });

    it.each([null, "https://example.invalid/wrong.git"])(
      "refuses an unverified link (%s)",
      async (url) => {
        mockRemote(url);
        await expect(pushSubtree(publish)).rejects.toThrow(/setup/);
        expect(subtreePushWithFetch).not.toHaveBeenCalled();
      }
    );

    it("pushSubtree wires plugin-git helpers", async () => {
      mockRemote(undefined, "foo");
      await pushSubtree({
        domain: "mod",
        slug: "foo",
        prefix: "mods/foo",
        branch: "main",
        logger,
      });
      expect(subtreePushWithFetch).toHaveBeenCalledWith(
        "mods/foo",
        "foo",
        "main",
        {
          allowDirty: false,
          autoUnshallow: false,
          trunk: undefined,
          expectedUrl: "https://example.invalid/linked.git",
        },
        {}
      );
    });

    it("pullSubtree wires plugin-git helpers", async () => {
      mockRemote(undefined, "foo");
      await pullSubtree({ domain: "mod", slug: "foo", prefix: "mods/foo", branch: "main", logger });
      expect(subtreePullWithFetch).toHaveBeenCalledWith(
        "mods/foo",
        "foo",
        "main",
        { squash: false, allowDirty: false, autoUnshallow: false },
        {}
      );
    });

    it("importSubtree blocks non-empty dirs without allowDirty", async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "git-util-import-"));
      fs.writeFileSync(path.join(dir, "x.txt"), "x");
      mockRemote(undefined, "foo");
      await expect(
        importSubtree({ domain: "mod", slug: "foo", prefix: dir, branch: "main", logger })
      ).rejects.toThrow(/already exists/);
      fs.rmSync(dir, { recursive: true, force: true });
    });

    it("pushSubtree resolves remote and branch from config when omitted", async () => {
      mockRemote(undefined, "saved-remote", "main");
      await pushSubtree({ domain: "mod", slug: "foo", prefix: "mods/foo", logger });
      expect(getSubtreeConfig).toHaveBeenCalledTimes(1);
      expect(getSubtreeConfig).toHaveBeenCalledWith("mod", "foo", {});
      expect(logger.log).toHaveBeenCalledWith("Using branch from config: main");
      expect(subtreePushWithFetch).toHaveBeenCalledWith(
        "mods/foo",
        "saved-remote",
        "main",
        {
          allowDirty: false,
          autoUnshallow: false,
          trunk: undefined,
          expectedUrl: "https://example.invalid/linked.git",
        },
        {}
      );
    });
  });

  describe("configuration helpers", () => {
    const logger = { log: vi.fn() };
    beforeEach(() => {
      vi.resetAllMocks();
      logger.log.mockReset();
    });

    it("configureRemote logs push config", async () => {
      vi.mocked(getRemotePushConfig).mockResolvedValueOnce({
        trunk: undefined,
        autoFastForwardTrunk: false,
        createPrOnFfBlock: false,
        prDraft: false,
        prAutoMerge: true,
        prMergeStrategy: "rebase",
      });
      await configureRemote({
        domain: "mod",
        slug: "foo",
        repoUrl: "git@github.com:me/repo.git",
        branch: "main",
        logger,
      });
      expect(saveSubtreeConfig).toHaveBeenCalledWith(
        "mod",
        {
          remoteName: "foo",
          slug: "foo",
          repoUrl: "git@github.com:me/repo.git",
          branch: "main",
        },
        {}
      );
      expect(configureRemoteAndFetch).toHaveBeenCalledWith(
        "foo",
        "git@github.com:me/repo.git",
        { tags: true },
        {}
      );
      expect(getRemotePushConfig).toHaveBeenCalledWith("foo", {});
      expect(logger.log).toHaveBeenCalledWith("Push config:");
      expect(logger.log).toHaveBeenCalledWith("  trunk: (auto)");
    });
  });
});
