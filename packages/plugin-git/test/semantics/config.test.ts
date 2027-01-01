import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import {
  clearSubtreeConfigs,
  getSubtreeConfig,
  listSubtreeConfigs,
  prepareSubtreeAdd,
  removeSubtreeConfig,
  saveSubtreeConfig,
} from "../../src/index.js";

function localRepo() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "git-links-"));
  onTestFinished(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const env = {
    PATH: process.env.PATH,
    HOME: cwd,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: path.join(cwd, "empty"),
    GIT_ALLOW_PROTOCOL: "",
    GIT_CEILING_DIRECTORIES: cwd,
  };
  const opts = { cwd, env };
  function git(...args: string[]) {
    return execFileSync("git", args, { ...opts, encoding: "utf8" }).trim();
  }
  git("init", "-q");
  return { git, opts };
}

describe("subtree config helpers", () => {
  it("keeps the exact checkout name when selecting where to configure an import", async () => {
    const { git, opts } = localRepo();
    const sibling = path.join(opts.cwd, "repo");
    const selected = sibling + " ";
    git("init", "-q", sibling);
    git("init", "-q", selected);
    const cwd = path.join(selected, "nested");
    fs.mkdirSync(cwd);
    expect(await prepareSubtreeAdd("one", { allowDirty: true }, { ...opts, cwd })).toBe(
      fs.realpathSync(selected)
    );
  });

  it("owns only link fields, keeps the saved remote name distinct and reports a write failure", async () => {
    const { git, opts } = localRepo();
    const link = {
      slug: "a.b",
      remoteName: "other",
      repoUrl: "https://example.invalid/r",
      branch: "next",
    };
    git("config", "civ7.mod.a.b.owner", "untouched");
    expect(await getSubtreeConfig("mod", link.slug, opts)).toBeUndefined();
    await saveSubtreeConfig("mod", link, opts);
    expect(await getSubtreeConfig("mod", link.slug, opts)).toEqual(link);
    expect(await listSubtreeConfigs("mod", opts)).toEqual([
      { slug: link.slug, repoUrl: link.repoUrl, branch: link.branch },
    ]);
    expect(git("config", "civ7.mod.a.b.owner")).toBe("untouched");
    fs.writeFileSync(path.join(opts.cwd, ".git/config.lock"), "locked");
    await expect(saveSubtreeConfig("mod", { ...link, branch: "new" }, opts)).rejects.toThrow(
      /git config/
    );
    expect(await getSubtreeConfig("mod", link.slug, opts)).toEqual(link);
  });

  it("replaces duplicate fields and never admits a new URL before the requested branch", async () => {
    const { git, opts } = localRepo();
    const key = "civ7.git.example";
    const link = {
      slug: "example",
      remoteName: "origin",
      repoUrl: "https://example.invalid/new",
      branch: "work",
    };
    git("config", key + ".repoUrl", "old");
    git("config", key + ".branch", "old-main");
    git("config", "--add", key + ".branch", "stale");
    await saveSubtreeConfig("git", link, opts);
    expect(git("config", "--get-all", key + ".branch")).toBe("work");
    expect(await getSubtreeConfig("git", link.slug, opts)).toEqual(link);

    const lock = path.join(opts.cwd, ".git/config.lock");
    const next = { ...link, branch: "requested", repoUrl: "https://example.invalid/not-admitted" };
    await expect(
      saveSubtreeConfig("git", next, {
        ...opts,
        trace: (args) => {
          if (args.includes(key + ".branch")) fs.writeFileSync(lock, "stop");
        },
      })
    ).rejects.toThrow(/git config/);
    expect(await getSubtreeConfig("git", link.slug, opts)).toEqual(link);
  });

  it("lists, removes, and clears configs", async () => {
    const { git, opts } = localRepo();
    for (const [slug, branch] of [
      ["foo", "main"],
      ["bar", "dev"],
    ] as const) {
      git("config", `civ7.mod.${slug}.repoUrl`, `git@example.com:${slug}.git`);
      git("config", `civ7.mod.${slug}.branch`, branch);
    }

    expect(await listSubtreeConfigs("mod", opts)).toEqual([
      { slug: "bar", repoUrl: "git@example.com:bar.git", branch: "dev" },
      { slug: "foo", repoUrl: "git@example.com:foo.git", branch: "main" },
    ]);
    expect(await removeSubtreeConfig("mod", { ...opts, slug: "foo" })).toBe("foo");
    expect(await clearSubtreeConfigs("mod", opts)).toEqual(["bar"]);
    expect(await listSubtreeConfigs("mod", opts)).toEqual([]);
  });

  it("reads complete records and removes only owned settings for the selected link", async () => {
    const { git, opts } = localRepo();
    git("config", "civ7.mod.Beta.one.repoUrl", "first");
    const url = "https://example.invalid/mod?ref=a=b";
    git("config", "--add", "civ7.mod.Beta.one.repoUrl", url);
    git("config", "civ7.mod.Beta.one.remoteName", "old");
    git("config", "civ7.mod.Beta.one.note", "private");
    git("config", "civ7.mod.beta.one.branch", "next");
    git("config", "civ7.git.Beta.one.repoUrl", "unrelated");
    git("config", "civ7.mod.noise.note", "x\nciv7.mod.fake.branch=bad");
    git("config", "civ7.mod.partial.remoteName", "remote");

    expect(await listSubtreeConfigs("mod", opts)).toEqual(
      expect.arrayContaining([
        { slug: "Beta.one", repoUrl: url, branch: null },
        { slug: "beta.one", repoUrl: null, branch: "next" },
        { slug: "partial", repoUrl: null, branch: null },
      ])
    );
    expect(await removeSubtreeConfig("mod", { ...opts, repoUrl: url })).toBe("Beta.one");
    expect(git("config", "civ7.mod.Beta.one.note")).toBe("private");
    expect(await clearSubtreeConfigs("mod", opts)).toEqual(["beta.one", "partial"]);
    expect(await listSubtreeConfigs("mod", opts)).toEqual([]);
    expect(git("config", "civ7.mod.noise.note")).toBe("x\nciv7.mod.fake.branch=bad");
    expect(git("config", "civ7.git.Beta.one.repoUrl")).toBe("unrelated");
  });

  it("requires one matching link and reports config write failures", async () => {
    const { git, opts } = localRepo();
    const repoUrl = "https://example.invalid/shared";
    for (const slug of ["one", "two"]) git("config", `civ7.git.${slug}.repoUrl`, repoUrl);
    const before = await listSubtreeConfigs("git", opts);
    expect(await removeSubtreeConfig("git", { ...opts, slug: "missing" })).toBeNull();
    await expect(removeSubtreeConfig("git", { ...opts, repoUrl })).rejects.toThrow(/slug/);
    await expect(
      removeSubtreeConfig("git", { ...opts, slug: "one", repoUrl: "other" })
    ).rejects.toThrow(/match/);
    const lock = path.join(opts.cwd, ".git", "config.lock");
    fs.writeFileSync(lock, "occupied");
    await expect(clearSubtreeConfigs("git", opts)).rejects.toThrow(/config/);
    await expect(removeSubtreeConfig("git", { ...opts, slug: "one" })).rejects.toThrow(/config/);
    expect(await listSubtreeConfigs("git", opts)).toEqual(before);
    fs.unlinkSync(lock);
    expect(await removeSubtreeConfig("git", { ...opts, slug: "one", repoUrl })).toBe("one");
    expect(await clearSubtreeConfigs("git", opts)).toEqual(["two"]);
  });
});
