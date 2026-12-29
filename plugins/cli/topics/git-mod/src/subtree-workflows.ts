import * as fs from "node:fs";
import type { Git } from "./operations.js";

/**
 * Returns true if the directory exists and contains entries.
 * Non-directory paths are treated as non-empty.
 */
export function isNonEmptyDir(dir: string): boolean {
  try {
    const s = fs.statSync(dir);
    if (!s.isDirectory()) return true;
    const entries = fs.readdirSync(dir);
    return entries.length > 0;
  } catch {
    return false;
  }
}

// Generic git subtree helpers -----------------------------------------------

interface Logger {
  log: (msg: string) => void;
}

function getLogger(logger?: Logger): Logger {
  const base = logger ?? console;
  return { log: base.log.bind(base) };
}

/** Format optional diagnostics in the CLI; the package never writes to the console. */
export function gitTrace(verbose: boolean) {
  return verbose
    ? { trace: (args: readonly string[]) => console.log(`$ git ${args.join(" ")}`) }
    : {};
}

interface LinkOptions {
  domain: string;
  slug: string;
  branch?: string;
  verbose?: boolean;
  logger?: Logger;
}

export function subtreeWorkflows(git: Git) {
  /** Use one local configuration snapshot for the remote name, URL and branch. */
  async function resolveDestination({
    domain,
    slug,
    branch,
    verbose = false,
    logger,
  }: LinkOptions) {
    const options = gitTrace(verbose);
    const link = await git.getSubtreeConfig(domain, slug, options);
    if (!link?.remoteName) {
      throw new Error(`No remote configured for ${domain} "${slug}". Run setup first.`);
    }
    const { remoteName } = link;
    const url = await git.getRemoteUrl(remoteName, options);
    if (!url) {
      throw new Error(
        `No git remote named ${remoteName} found for ${domain} "${slug}". Run setup again.`
      );
    }
    if (!link.repoUrl || url !== link.repoUrl) {
      throw new Error(`Cannot verify the saved URL for remote "${remoteName}". Run setup again.`);
    }
    const branchName = branch || link.branch;
    if (!branchName) {
      throw new Error(
        `No branch specified and none configured for slug "${slug}". Re-run with --branch <name> or run setup first.`
      );
    }
    if (!branch) getLogger(logger).log(`Using branch from config: ${branchName}`);
    return { rName: remoteName, branchName, expectedUrl: link.repoUrl };
  }

  /** Projects a remote's persisted push policy through a caller-provided logger. */
  async function logRemotePushConfig(
    remoteName: string,
    opts: LogRemotePushConfigOptions = {}
  ): Promise<void> {
    const { verbose = false, logger } = opts;
    const log = getLogger(logger).log;
    try {
      const cfg = await git.getRemotePushConfig(remoteName, gitTrace(verbose));
      log("Push config:");
      log(`  trunk: ${cfg.trunk ?? "(auto)"}`);
      if (cfg.autoFastForwardTrunk || cfg.createPrOnFfBlock || cfg.prAutoMerge) {
        log(
          "  Saved automation is inactive. Use --autoFastForwardTrunk to request a trunk update."
        );
      }
    } catch {}
  }

  /**
   * Creates or updates a subtree remote, fetches it, and persists the admitted
   * remote URL and branch under the caller's domain namespace.
   */
  async function configureRemote(
    opts: ConfigureRemoteOptions
  ): Promise<"added" | "updated" | "unchanged" | "skipped"> {
    const {
      domain,
      slug,
      repoUrl,
      branch,
      defaultBranch = "main",
      verbose = false,
      logger,
      remoteRequiredMessage,
    } = opts;
    if (!repoUrl) {
      throw new Error(remoteRequiredMessage ?? "repoUrl is required to configure a remote.");
    }
    const rName = slug;
    const res = await git.configureRemoteAndFetch(
      rName,
      repoUrl,
      { tags: true },
      gitTrace(verbose)
    );
    const branchName = branch ?? defaultBranch;
    await git.saveSubtreeConfig(
      domain,
      { slug, remoteName: rName, repoUrl, branch: branchName },
      gitTrace(verbose)
    );
    const log = getLogger(logger).log;
    const badge = res === "added" ? "added" : res === "updated" ? "updated" : "unchanged";
    log(`Remote "${rName}" ${badge}: ${repoUrl}`);
    log(`Fetched tags from "${rName}". Tracking branch: ${branchName}`);
    await logRemotePushConfig(rName, { logger, verbose });
    return res;
  }

  /**
   * Imports a configured remote into a subtree after proving the destination,
   * remote, and branch satisfy the requested safety policy.
   */
  async function importSubtree(opts: ImportSubtreeOptions): Promise<void> {
    const {
      prefix,
      squash = false,
      allowDirty = false,
      autoUnshallow = false,
      verbose = false,
      logger,
    } = opts;
    const log = getLogger(logger).log;

    if (fs.existsSync(prefix)) {
      const nonEmpty = isNonEmptyDir(prefix);
      if (nonEmpty && !allowDirty) {
        throw new Error(
          `Target directory "${prefix}" already exists and is not empty. ` +
            "If this was not previously imported using subtree, add may fail. Re-run with allowDirty=true to continue anyway."
        );
      }
    }

    const { rName, branchName } = await resolveDestination(opts);

    log(
      `Importing subtree: prefix=${prefix} remote=${rName} branch=${branchName} squash=${
        squash ? "yes" : "no"
      } autoUnshallow=${autoUnshallow ? "yes" : "no"}`
    );
    await git.subtreeAddFromRemote(
      prefix,
      rName,
      branchName,
      { squash, autoUnshallow, allowDirty },
      gitTrace(verbose)
    );
    log(`Imported ${rName}/${branchName} into ${prefix}`);
  }

  /** Pushes a configured subtree while preserving the caller's dirty-tree and trunk policy. */
  async function pushSubtree(opts: PushSubtreeOptions): Promise<void> {
    const {
      prefix,
      allowDirty = false,
      autoUnshallow = false,
      autoFastForwardTrunk = false,
      trunk,
      verbose = false,
      logger,
    } = opts;
    const log = getLogger(logger).log;

    const { rName, branchName, expectedUrl } = await resolveDestination(opts);

    log(
      `Pushing subtree: prefix=${prefix} → ${rName}/${branchName} autoUnshallow=${
        autoUnshallow ? "yes" : "no"
      } autoFFTrunk=${autoFastForwardTrunk ? "yes" : "no"}`
    );
    let destination: string | undefined;
    if (autoFastForwardTrunk) {
      destination =
        trunk ??
        (await git.getRemotePushConfig(rName, gitTrace(verbose))).trunk ??
        (await git.getRemoteDefaultBranch(rName, gitTrace(verbose))) ??
        undefined;
      if (!destination) {
        throw new Error(`Cannot determine trunk for "${rName}". Pass --trunk explicitly.`);
      }
    }
    await git.subtreePushWithFetch(
      prefix,
      rName,
      branchName,
      { allowDirty, autoUnshallow, trunk: destination, expectedUrl },
      gitTrace(verbose)
    );
    log(`Pushed "${prefix}" to ${rName}/${branchName}`);
  }

  /** Pulls a configured remote branch into its subtree under explicit history safety options. */
  async function pullSubtree(opts: PullSubtreeOptions): Promise<void> {
    const {
      prefix,
      squash = false,
      allowDirty = false,
      autoUnshallow = false,
      verbose = false,
      logger,
    } = opts;
    const log = getLogger(logger).log;

    const { rName, branchName } = await resolveDestination(opts);

    log(
      `Pulling into subtree: prefix=${prefix} from ${rName}/${branchName} squash=${
        squash ? "yes" : "no"
      } autoUnshallow=${autoUnshallow ? "yes" : "no"}`
    );
    await git.subtreePullWithFetch(
      prefix,
      rName,
      branchName,
      { squash, allowDirty, autoUnshallow },
      gitTrace(verbose)
    );
    log(`Pulled updates into "${prefix}" from ${rName}/${branchName}`);
  }

  return { logRemotePushConfig, configureRemote, importSubtree, pushSubtree, pullSubtree };
}

/** Inputs for admitting and persisting one domain-scoped subtree remote. */
interface ConfigureRemoteOptions {
  domain: string;
  slug: string;
  repoUrl: string;
  branch?: string;
  defaultBranch?: string;
  verbose?: boolean;
  logger?: Logger;
  /** Custom message when repoUrl cannot be resolved. */
  remoteRequiredMessage?: string;
}

/** Logging controls for projecting one remote's push policy. */
interface LogRemotePushConfigOptions {
  verbose?: boolean;
  logger?: Logger;
}

/** Safety and history controls for importing one configured subtree. */
interface ImportSubtreeOptions extends LinkOptions {
  prefix: string;
  squash?: boolean;
  allowDirty?: boolean;
  autoUnshallow?: boolean;
}

/** Safety, branch, and trunk controls for pushing one configured subtree. */
interface PushSubtreeOptions extends LinkOptions {
  prefix: string;
  allowDirty?: boolean;
  autoUnshallow?: boolean;
  autoFastForwardTrunk?: boolean;
  trunk?: string;
}

/** Safety and history controls for pulling one configured subtree. */
interface PullSubtreeOptions extends LinkOptions {
  prefix: string;
  squash?: boolean;
  allowDirty?: boolean;
  autoUnshallow?: boolean;
}
