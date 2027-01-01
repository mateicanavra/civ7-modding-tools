import { execFile as _execFile } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { promisify } from "node:util";

const execFile = promisify(_execFile);

/** Options for executing git commands. */
export interface GitExecOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  trace?: (args: readonly string[]) => void;
}

interface ExecOptions extends GitExecOptions {
  /**
   * If true, non-zero exit codes will not throw; the result will be returned instead.
   * Default is false (throws on non-zero exit).
   */
  allowNonZeroExit?: boolean;
}

/** The result of a git command execution. */
interface ExecResult {
  stdout: string;
  stderr: string;
  code: number;
}

/** Error thrown by git helpers when a command fails. */
export class GitError extends Error {
  public readonly args: string[];
  public readonly result?: ExecResult;

  constructor(message: string, args: string[], result?: ExecResult) {
    super(message);
    this.name = "GitError";
    this.args = args;
    this.result = result;
  }
}

/**
 * Execute a git command with safe argument handling.
 * Throws GitError on non-zero exit unless allowNonZeroExit=true.
 */
async function execGit(args: string[], opts: ExecOptions = {}): Promise<ExecResult> {
  const { cwd, env, trace, allowNonZeroExit } = opts;
  trace?.(args);
  try {
    const { stdout, stderr } = await execFile("git", args, {
      cwd,
      env,
      encoding: "utf8",
      maxBuffer: 1024 * 1024 * 10, // 10MB buffer
    });
    return { stdout: stdout ?? "", stderr: stderr ?? "", code: 0 };
  } catch (err: any) {
    const stdout = err?.stdout ?? "";
    const stderr = err?.stderr ?? "";
    const code = typeof err?.code === "number" ? err.code : 1;
    const result: ExecResult = { stdout, stderr, code };

    if (allowNonZeroExit) {
      return result;
    }
    throw new GitError(`git ${args.join(" ")} failed with code ${code}`, args, result);
  }
}

/** Whether git is available on PATH. */
async function isGitAvailable(opts: GitExecOptions = {}): Promise<boolean> {
  try {
    await execGit(["--version"], { ...opts, allowNonZeroExit: false });
    return true;
  } catch {
    return false;
  }
}

/** Whether the current git has the subtree command available. */
async function hasSubtree(opts: GitExecOptions = {}): Promise<boolean> {
  // Use '-h' to avoid invoking a pager; some Git versions return 129 for help usage.
  const res = await execGit(["subtree", "-h"], { ...opts, allowNonZeroExit: true });
  if (res.code === 0 || res.code === 129) return true;
  const combined = `${res.stdout}\n${res.stderr}`.toLowerCase();
  return combined.includes("usage: git subtree") || combined.includes("git-subtree");
}

/** Resolve repository root directory, or null if not in a git repo. */
export async function getRepoRoot(opts: GitExecOptions = {}): Promise<string | null> {
  const res = await execGit(["rev-parse", "--show-toplevel"], { ...opts, allowNonZeroExit: true });
  if (res.code !== 0) return null;
  // Only remove Git's line terminator. Whitespace can distinguish sibling checkouts.
  const root = res.stdout.replace(/\n$/, "");
  return root.length ? root : null;
}

/** Whether the repository is a shallow clone. */
async function isShallowRepo(opts: GitExecOptions = {}): Promise<boolean> {
  const res = await execGit(["rev-parse", "--is-shallow-repository"], {
    ...opts,
    allowNonZeroExit: true,
  });
  if (res.code !== 0) return false;
  return res.stdout.trim() === "true";
}

/**
 * Ensure the repository has full history; throws if shallow and cannot auto-fix.
 * If remote is provided, fetches from that remote; otherwise uses default.
 */
async function assertFullHistory(remote?: string, opts: GitExecOptions = {}): Promise<void> {
  if (!(await isShallowRepo(opts))) return;
  const fetchArgs = remote ? ["fetch", remote, "--unshallow"] : ["fetch", "--unshallow"];
  await execGit(fetchArgs, opts);
}

/** Check whether the working tree is clean (no staged or unstaged changes). */
async function isWorktreeClean(opts: GitExecOptions = {}): Promise<boolean> {
  const res = await execGit(["status", "--porcelain"], { ...opts, allowNonZeroExit: false });
  return res.stdout.trim().length === 0;
}

/** Whether a git remote with the given name exists. */
async function remoteExists(name: string, opts: GitExecOptions = {}): Promise<boolean> {
  const res = await execGit(["remote"], { ...opts, allowNonZeroExit: false });
  return res.stdout
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(name);
}

/** Get a remote's URL, or null if it does not exist. */
export async function getRemoteUrl(
  name: string,
  opts: GitExecOptions = {}
): Promise<string | null> {
  const exists = await remoteExists(name, opts);
  if (!exists) return null;
  const res = await execGit(["remote", "get-url", "--", name], { ...opts, allowNonZeroExit: true });
  if (res.code !== 0) return null;
  return res.stdout.trim() || null;
}

/** Find the name of the first remote matching the provided URL, or null if none. */
export async function findRemoteByUrl(
  url: string,
  opts: GitExecOptions = {}
): Promise<string | null> {
  const listRes = await execGit(["remote"], { ...opts, allowNonZeroExit: true });
  if (listRes.code !== 0) return null;
  const names = listRes.stdout
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const name of names) {
    const remoteUrl = await getRemoteUrl(name, opts);
    if (remoteUrl === url) return name;
  }
  return null;
}

/**
 * Add a remote if missing or update URL if different.
 * Returns: "added" | "updated" | "unchanged"
 */
async function addOrUpdateRemote(
  name: string,
  url: string,
  opts: GitExecOptions = {}
): Promise<"added" | "updated" | "unchanged"> {
  const exists = await remoteExists(name, opts);
  if (!exists) {
    await execGit(["remote", "add", name, url], opts);
    return "added";
  }
  const current = await getRemoteUrl(name, opts);
  if (current !== url) {
    await execGit(["remote", "set-url", name, url], opts);
    return "updated";
  }
  return "unchanged";
}

/** Fetch a remote with optional tags/prune/depth options. */
async function fetchRemote(
  name: string,
  options: { tags?: boolean; prune?: boolean; depth?: number } = {},
  opts: GitExecOptions = {}
): Promise<void> {
  const args = ["fetch", name];
  if (options.tags) args.push("--tags");
  if (options.prune) args.push("--prune");
  if (typeof options.depth === "number" && options.depth > 0) {
    args.push("--depth", String(options.depth));
  }
  await execGit(args, opts);
}

/** Configure a remote (if url provided) and fetch with options. */
export async function configureRemoteAndFetch(
  name: string,
  url: string | undefined,
  options: { tags?: boolean; prune?: boolean; depth?: number } = {},
  opts: GitExecOptions = {}
): Promise<"added" | "updated" | "unchanged" | "skipped"> {
  let status: "added" | "updated" | "unchanged" | "skipped" = "skipped";
  if (url) {
    status = await addOrUpdateRemote(name, url, opts);
  } else {
    const exists = await remoteExists(name, opts);
    if (!exists) {
      throw new GitError(`Remote "${name}" does not exist and no URL provided to create it`, [
        "remote",
        "get-url",
        name,
      ]);
    }
  }
  await fetchRemote(name, options, opts);
  return status;
}

/** Determine the remote's default branch using a symbolic ref lookup of HEAD. */
export async function getRemoteDefaultBranch(
  remote: string,
  opts: GitExecOptions = {}
): Promise<string | null> {
  // Prefer: git ls-remote --symref <remote> HEAD
  const res = await execGit(["ls-remote", "--symref", "--", remote, "HEAD"], {
    ...opts,
    allowNonZeroExit: true,
  });
  if (res.code !== 0) return null;
  // Expected line: "ref: refs/heads/<branch> HEAD"
  const symrefLine = res.stdout
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.startsWith("ref: "));
  if (!symrefLine) return null;
  const match = symrefLine.match(/^ref:\s+refs\/heads\/([^\s]+)\s+HEAD$/);
  if (!match) return null;
  const branch = match[1]?.trim();
  return branch && branch.length ? branch : null;
}

// git subtree add requires a missing prefix, even when an existing directory is empty.
// Inspect each component without following links. Only absence admits a new entry.
function assertMissingPrefix(root: string, prefix: string): void {
  const parts = prefix.split("/");
  if (
    prefix.includes("\\") ||
    path.isAbsolute(prefix) ||
    parts.some((part) => !part || part === "." || part === ".." || part.toLowerCase() === ".git")
  ) {
    throw new Error(`Invalid repository-relative subtree prefix "${prefix}".`);
  }
  let parent = root;
  for (const [index, part] of parts.entries()) {
    const target = path.join(parent, part);
    const entry = fs.lstatSync(target, { throwIfNoEntry: false });
    if (!entry) {
      fs.accessSync(parent, fs.constants.W_OK | fs.constants.X_OK);
      return;
    }
    if (index === parts.length - 1) {
      if (entry.isDirectory() && fs.readdirSync(target).length === 0) {
        throw new Error(
          `Subtree target "${prefix}" is an empty directory. Remove it before importing.`
        );
      }
      throw new Error(`Subtree target "${prefix}" already exists. Choose a new prefix.`);
    }
    if (!entry.isDirectory()) {
      throw new Error(
        `Cannot import "${prefix}": "${parts.slice(0, index + 1).join("/")}" is not a directory or is a symbolic link.`
      );
    }
    parent = target;
  }
}

/** Check the target before configuring a remote and pin the worktree for the import. */
export async function prepareSubtreeAdd(
  prefix: string,
  options: { allowDirty?: boolean },
  opts: GitExecOptions = {}
): Promise<string> {
  const root = await getRepoRoot(opts);
  if (!root) throw new GitError("Not inside a git repository", ["rev-parse", "--show-toplevel"]);
  assertMissingPrefix(root, prefix);
  const local = { ...opts, cwd: root };
  await assertSubtreeReady(local);
  if (!options.allowDirty && !(await isWorktreeClean(local))) {
    throw new GitError("Working tree is not clean. Commit or stash changes first.", [
      "status",
      "--porcelain",
    ]);
  }
  return root;
}

/** Add a subtree from the repository root, including when invoked from a subdirectory. */
export async function subtreeAddFromRemote(
  prefix: string,
  remote: string,
  branch: string,
  options: { squash?: boolean; autoUnshallow?: boolean; allowDirty?: boolean } = {},
  opts: GitExecOptions = {}
): Promise<void> {
  const root = await prepareSubtreeAdd(prefix, options, opts);
  const local = { ...opts, cwd: root };
  await fetchRemote(remote, { tags: true }, local);
  if (options.autoUnshallow) {
    await assertFullHistory(remote, local);
  }
  assertMissingPrefix(root, prefix);
  await execGit(
    [
      "subtree",
      "add",
      `--prefix=${prefix}`,
      remote,
      branch,
      ...(options.squash ? ["--squash"] : []),
    ],
    local
  );
}

/** Publish a single split to the selected branch and, if requested, to trunk. */
export async function subtreePushWithFetch(
  prefix: string,
  remote: string,
  branch: string,
  options: { expectedUrl: string; autoUnshallow?: boolean; allowDirty?: boolean; trunk?: string },
  opts: GitExecOptions = {}
): Promise<void> {
  await assertSubtreeReady(opts);
  const root = await getRepoRoot(opts);
  if (!root) throw new GitError("Not inside a git repository", ["rev-parse", "--show-toplevel"]);
  if (!fs.existsSync(path.join(root, prefix))) {
    throw new GitError(`Subtree directory "${prefix}" does not exist.`, ["subtree", "push"]);
  }
  if (!options.allowDirty && !(await isWorktreeClean(opts))) {
    throw new GitError("Working tree is not clean. Commit/stash or pass allowDirty=true.", [
      "status",
      "--porcelain",
    ]);
  }

  const local = { ...opts, cwd: root, allowNonZeroExit: false };
  if (remote.startsWith("-")) throw new Error("Invalid Git remote name.");
  // Git remote names are shared by linked worktrees and can change during a split.
  async function verifyDestination() {
    const url = await getRemoteUrl(remote, local);
    const pushUrls = await execGit(["remote", "get-url", "--push", "--all", "--", remote], local);
    if (!url || url !== options.expectedUrl || pushUrls.stdout.trimEnd() !== url) {
      throw new Error(
        `Expected one push URL and a fetch URL matching the saved link for "${remote}".`
      );
    }
  }
  await verifyDestination();
  const { trunk } = options;
  for (const destination of new Set([branch, trunk])) {
    if (destination !== undefined) {
      await execGit(["check-ref-format", `refs/heads/${destination}`], local);
    }
  }

  await fetchRemote(remote, { tags: true }, local);
  if (options.autoUnshallow) await assertFullHistory(remote, local);

  // Like git subtree push, split once. Neither destination refers to a local branch.
  const split = await execGit(["subtree", "split", `--prefix=${prefix}`, "HEAD", remote], local);
  const commit = split.stdout.trim();
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit)) {
    throw new Error("Expected a single commit from git subtree split.");
  }
  const publish = async (name: string) => {
    await verifyDestination();
    await execGit(
      [
        "push",
        "--no-follow-tags",
        "--recurse-submodules=no",
        "--",
        remote,
        `${commit}:refs/heads/${name}`,
      ],
      local
    );
  };
  await publish(branch);
  if (!trunk || trunk === branch) return;
  try {
    await publish(trunk);
  } catch (cause) {
    throw new Error(
      `Pushed ${commit} to ${remote}/${branch}, but could not fast-forward ${remote}/${trunk}. Inspect the remote before retrying.`,
      { cause }
    );
  }
}

/**
 * Pull a subtree after ensuring environment, fetching, and (optionally) full history.
 */
export async function subtreePullWithFetch(
  prefix: string,
  remote: string,
  branch: string,
  options: { squash?: boolean; autoUnshallow?: boolean; allowDirty?: boolean } = {},
  opts: GitExecOptions = {}
): Promise<void> {
  await assertSubtreeReady(opts);
  const root = await getRepoRoot(opts);
  if (!root) throw new GitError("Not inside a git repository", ["rev-parse", "--show-toplevel"]);
  const abs = path.join(root, prefix);
  if (!fs.existsSync(abs))
    throw new GitError(`Subtree directory "${prefix}" does not exist.`, ["subtree", "pull"]);
  if (!options.allowDirty) {
    const clean = await isWorktreeClean(opts);
    if (!clean)
      throw new GitError("Working tree is not clean. Commit/stash or pass allowDirty=true.", [
        "status",
        "--porcelain",
      ]);
  }
  await fetchRemote(remote, { tags: true }, opts);
  if (options.autoUnshallow) {
    await assertFullHistory(remote, opts);
  }
  const args = ["subtree", "pull", `--prefix=${prefix}`, remote, branch];
  if (options.squash) args.push("--squash");
  await execGit(args, opts);
}

/** Convenience guard to ensure environment supports subtree operations. */
async function assertSubtreeReady(opts: GitExecOptions = {}): Promise<void> {
  if (!(await isGitAvailable(opts))) {
    throw new GitError("git is not available on PATH", ["--version"]);
  }
  if (!(await hasSubtree(opts))) {
    throw new GitError("Git subtree is not available on PATH.", ["subtree", "-h"]);
  }
}

async function getLocalConfig(key: string, opts: GitExecOptions = {}): Promise<string | null> {
  const res = await execGit(["config", "--local", key], { ...opts, allowNonZeroExit: true });
  if (res.code !== 0) return null;
  const v = res.stdout.trim();
  return v.length ? v : null;
}

export interface SubtreeConfigEntry {
  slug: string;
  repoUrl: string | null;
  branch: string | null;
}

export interface SubtreeLink extends SubtreeConfigEntry {
  remoteName: string | null;
}

interface StoredLink extends SubtreeLink {
  fields: Set<string>;
}

/** Reads only the requested link. Status may use the URL or the name independently. */
export async function getSubtreeConfig(
  domain: string,
  slug: string,
  opts: GitExecOptions = {}
): Promise<SubtreeLink | undefined> {
  const link = (await readLinks(domain, opts)).find((entry) => entry.slug === slug);
  if (!link) return undefined;
  return { slug, branch: link.branch, repoUrl: link.repoUrl, remoteName: link.remoteName };
}

/** Save just the three link keys, sequentially because Git locks the config on each write. */
export async function saveSubtreeConfig(
  domain: string,
  link: { slug: string; repoUrl: string; remoteName: string; branch: string },
  opts: GitExecOptions = {}
): Promise<void> {
  // The saved URL admits the link. Never update it before its branch.
  for (const key of ["remoteName", "branch", "repoUrl"] as const) {
    await execGit(
      [
        "config",
        "--local",
        "--no-includes",
        "--replace-all",
        `civ7.${domain}.${link.slug}.${key}`,
        link[key],
      ],
      opts
    );
  }
}

async function readLinks(domain: string, opts: GitExecOptions): Promise<StoredLink[]> {
  const prefix = `civ7.${domain}.`;
  const { stdout } = await execGit(["config", "--local", "--no-includes", "--null", "--list"], {
    ...opts,
    allowNonZeroExit: false,
  });
  const entries = new Map<string, StoredLink>();
  // Git separates key and value with the first LF. Values can contain both LF and '='.
  for (const record of stdout.split("\0")) {
    if (!record.startsWith(prefix)) continue;
    const newline = record.indexOf("\n");
    const key = newline < 0 ? record : record.slice(0, newline);
    const dot = key.lastIndexOf(".");
    if (dot <= prefix.length) continue;
    const field = key.slice(dot + 1);
    if (field !== "repourl" && field !== "branch" && field !== "remotename") continue;
    const slug = key.slice(prefix.length, dot);
    const entry = entries.get(slug) ?? {
      slug,
      repoUrl: null,
      branch: null,
      remoteName: null,
      fields: new Set<string>(),
    };
    const value = newline < 0 ? null : record.slice(newline + 1);
    if (field === "repourl") entry.repoUrl = value;
    if (field === "remotename") entry.remoteName = value;
    if (field === "branch") entry.branch = value;
    entry.fields.add(key);
    entries.set(slug, entry);
  }
  return Array.from(entries.values()).sort((a, b) => a.slug.localeCompare(b.slug));
}

export async function listSubtreeConfigs(
  domain: string,
  opts: GitExecOptions = {}
): Promise<SubtreeConfigEntry[]> {
  return (await readLinks(domain, opts)).map(({ slug, repoUrl, branch }) => ({
    slug,
    repoUrl,
    branch,
  }));
}

async function removeLink(link: StoredLink, opts: GitExecOptions): Promise<void> {
  // A subsection can carry other tools' keys. Leave those and the remote intact.
  for (const key of link.fields) {
    await execGit(["config", "--local", "--no-includes", "--unset-all", key], {
      ...opts,
      allowNonZeroExit: false,
    });
  }
}

export interface RemoveSubtreeConfigOptions extends GitExecOptions {
  slug?: string;
  repoUrl?: string;
}

export async function removeSubtreeConfig(
  domain: string,
  opts: RemoveSubtreeConfigOptions
): Promise<string | null> {
  const { slug, repoUrl, ...gitOpts } = opts;
  if (!slug && !repoUrl) throw new Error("slug or repoUrl required");
  const entries = await readLinks(domain, gitOpts);
  const matches = entries.filter((link) => (slug ? link.slug === slug : link.repoUrl === repoUrl));
  if (matches.length > 1) throw new Error("Multiple links use this URL. Specify a slug.");
  const link = matches[0];
  if (!link) return null;
  if (repoUrl !== undefined && link.repoUrl !== repoUrl) {
    throw new Error("The stored URL does not match the requested slug.");
  }
  await removeLink(link, gitOpts);
  return link.slug;
}

export async function clearSubtreeConfigs(
  domain: string,
  opts: GitExecOptions = {}
): Promise<string[]> {
  const links = await readLinks(domain, opts);
  for (const link of links) await removeLink(link, opts);
  return links.map((link) => link.slug);
}

/**
 * Local policy for status and explicit trunk selection. No automation runs from these fields.
 */
export interface RemotePushConfig {
  trunk?: string;
  autoFastForwardTrunk?: boolean;
  createPrOnFfBlock?: boolean;
  prTitle?: string;
  prBody?: string;
  prDraft?: boolean;
  ghRepoOverride?: string;
  prAutoMerge?: boolean;
  prMergeStrategy?: "merge" | "squash" | "rebase";
}

function sanitizeRepoKeyForSubsection(repoKey: string): string {
  // Git config: section[.subsection].variable → only one dot allowed between subsection and variable
  // Use subsection "repo-<sanitized>" where sanitized removes dots and whitespace
  return `repo-${repoKey
    .replace(/\s+/g, "-")
    .replace(/\.+/g, "-")
    .replace(/[^A-Za-z0-9_-]+/g, "-")}`;
}

function cfgKeyForRepoKey(repoKey: string, key: string): string {
  const subsection = sanitizeRepoKeyForSubsection(repoKey);
  return `civ7.${subsection}.${key}`;
}

function getCanonicalRepoKeyFromUrl(url: string): string {
  const lower = url.trim().toLowerCase();
  // git@host:owner/repo.git
  let m = lower.match(/^git@([^:]+):([^#]+?)(?:\.git)?$/);
  if (m) return `${m[1]}-${m[2].replace(/[\/]+/g, "-")}`;
  // https://host/owner/repo.git
  m = lower.match(/^https?:\/\/([^/]+)\/([^#]+?)(?:\.git)?$/);
  if (m) return `${m[1]}-${m[2].replace(/[\/]+/g, "-")}`;
  // ssh://git@host/owner/repo.git
  m = lower.match(/^ssh:\/\/git@([^/]+)\/([^#]+?)(?:\.git)?$/);
  if (m) return `${m[1]}-${m[2].replace(/[\/]+/g, "-")}`;
  // fallback to sanitized full url
  return lower.replace(/[^a-z0-9]+/g, "-");
}

async function getCanonicalRepoKeyForRemote(
  remote: string,
  opts: GitExecOptions = {}
): Promise<string | null> {
  const url = await getRemoteUrl(remote, opts);
  if (!url) return null;
  return getCanonicalRepoKeyFromUrl(url);
}

function parseBoolean(value: string | null | undefined): boolean | undefined {
  if (value == null) return undefined;
  const v = String(value).trim().toLowerCase();
  if (v === "true" || v === "1" || v === "yes" || v === "on") return true;
  if (v === "false" || v === "0" || v === "no" || v === "off") return false;
  return undefined;
}

/** Read stored remote push config from local git config. */
function varNameForField(field: keyof RemotePushConfig): string {
  switch (field) {
    case "trunk":
      return "trunk";
    case "autoFastForwardTrunk":
      return "auto-fast-forward-trunk";
    case "createPrOnFfBlock":
      return "create-pr-on-ff-block";
    case "prTitle":
      return "pr-title";
    case "prBody":
      return "pr-body";
    case "prDraft":
      return "pr-draft";
    case "ghRepoOverride":
      return "gh-repo-override";
    case "prAutoMerge":
      return "pr-auto-merge";
    case "prMergeStrategy":
      return "pr-merge-strategy";
    default:
      return String(field);
  }
}

export async function getRemotePushConfig(
  remote: string,
  opts: GitExecOptions = {}
): Promise<RemotePushConfig> {
  const repoKey = await getCanonicalRepoKeyForRemote(remote, opts);
  if (!repoKey) return {};
  const [trunk, autoFF, prOnBlock, prTitle, prBody, prDraft, ghRepoOverride] = await Promise.all([
    getLocalConfig(cfgKeyForRepoKey(repoKey, varNameForField("trunk")), opts),
    getLocalConfig(cfgKeyForRepoKey(repoKey, varNameForField("autoFastForwardTrunk")), opts),
    getLocalConfig(cfgKeyForRepoKey(repoKey, varNameForField("createPrOnFfBlock")), opts),
    getLocalConfig(cfgKeyForRepoKey(repoKey, varNameForField("prTitle")), opts),
    getLocalConfig(cfgKeyForRepoKey(repoKey, varNameForField("prBody")), opts),
    getLocalConfig(cfgKeyForRepoKey(repoKey, varNameForField("prDraft")), opts),
    getLocalConfig(cfgKeyForRepoKey(repoKey, varNameForField("ghRepoOverride")), opts),
  ]);
  const [prAutoMerge, prMergeStrategy] = await Promise.all([
    getLocalConfig(cfgKeyForRepoKey(repoKey, varNameForField("prAutoMerge")), opts),
    getLocalConfig(cfgKeyForRepoKey(repoKey, varNameForField("prMergeStrategy")), opts),
  ]);
  return {
    trunk: trunk ?? undefined,
    autoFastForwardTrunk: parseBoolean(autoFF),
    createPrOnFfBlock: parseBoolean(prOnBlock),
    prTitle: prTitle ?? undefined,
    prBody: prBody ?? undefined,
    prDraft: parseBoolean(prDraft),
    ghRepoOverride: ghRepoOverride ?? undefined,
    prAutoMerge: parseBoolean(prAutoMerge),
    prMergeStrategy: ((): "merge" | "squash" | "rebase" | undefined => {
      const v = (prMergeStrategy ?? "").trim().toLowerCase();
      if (v === "merge" || v === "squash" || v === "rebase") return v;
      return undefined;
    })(),
  };
}
