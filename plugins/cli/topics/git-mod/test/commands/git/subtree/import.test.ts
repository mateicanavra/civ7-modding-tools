import * as git from "@civ7/plugin-git";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { ux } from "@oclif/core";
import { Effect, FileSystem, Layer, Path, type Scope } from "effect";
import { afterEach, expect, test, vi } from "vitest";
import GitImport from "../../../../src/commands/git/subtree/import";
import GitSetup from "../../../../src/commands/git/subtree/setup";
import ModImport from "../../../../src/commands/mod/git/import";
import ModSetup from "../../../../src/commands/mod/git/setup";
import { run } from "../../../run";
import { initializeRepository } from "../../../support/git-repository";

afterEach(() => vi.restoreAllMocks());

const platform = Layer.merge(NodeFileSystem.layer, NodePath.layer);

type FixtureEffect = Effect.Effect<
  unknown,
  unknown,
  FileSystem.FileSystem | Path.Path | Scope.Scope
>;

function scoped(body: () => Generator<FixtureEffect, void, never>) {
  return () => Effect.runPromise(Effect.gen(body).pipe(Effect.scoped, Effect.provide(platform)));
}

const checkout = Effect.fnUntraced(function* (domain: string, directory?: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const raw = yield* fs.makeTempDirectoryScoped({ directory, prefix: "civ7-import-" });
  const root = yield* fs.realPath(raw);
  yield* Effect.addFinalizer(() => Effect.sync(() => vi.unstubAllEnvs()));
  const { git: local, trace, url } = initializeRepository(root);
  // Exercise Git's normal discovery from a subdirectory. Only the fixture can be fetched.
  vi.stubEnv("GIT_DIR", undefined);
  vi.stubEnv("GIT_WORK_TREE", undefined);
  vi.stubEnv("GIT_CEILING_DIRECTORIES", path.dirname(root));
  vi.stubEnv("GIT_ALLOW_PROTOCOL", "file");
  vi.stubEnv("GIT_AUTHOR_NAME", "Fixture");
  vi.stubEnv("GIT_COMMITTER_NAME", "Fixture");
  vi.stubEnv("GIT_AUTHOR_EMAIL", "fixture@example.invalid");
  vi.stubEnv("GIT_COMMITTER_EMAIL", "fixture@example.invalid");
  vi.spyOn(ux, "stdout").mockImplementation(() => {});
  const source = path.join(root, ".git", "source");
  local("init", "-q", "-b", "main", source);
  yield* fs.writeFileString(path.join(source, "imported"), "from source");
  local("-C", source, "add", "imported");
  local("-C", source, "commit", "-qm", "source");
  local("-C", source, "tag", "source-only");
  local("remote", "add", "one", url);
  const key = `civ7.${domain}.one`;
  local("config", key + ".remoteName", "one");
  local("config", key + ".repoUrl", url);
  local("config", key + ".branch", "previous");
  const nested = path.join(root, "nested");
  yield* fs.makeDirectory(nested);
  // Only the command needs the process cwd. Restore it before inspecting the result.
  function invoke(command: ReturnType<typeof GitImport>, ...flags: string[]) {
    return Effect.acquireUseRelease(
      Effect.sync(() => {
        const cwd = process.cwd();
        process.chdir(nested);
        return cwd;
      }),
      () =>
        Effect.tryPromise({
          try: () => run(command, ["one", "--repoUrl", source, ...flags]),
          catch: (cause) => ({ _tag: "ImportFailed" as const, root, cause }),
        }),
      (cwd) => Effect.sync(() => process.chdir(cwd))
    );
  }
  function commit() {
    local("add", ".");
    local("commit", "--allow-empty", "-qm", "before import");
  }
  const refused = Effect.fnUntraced(function* (
    command: ReturnType<typeof GitImport>,
    reason: RegExp,
    ...flags: string[]
  ) {
    const config = path.join(root, ".git", "config");
    const before = yield* fs.readFile(config);
    const refs = local("show-ref");
    yield* fs.writeFileString(trace, "");
    const cwd = process.cwd();
    const error = yield* Effect.flip(invoke(command, ...flags));
    expect(error.cause).toMatchObject({ message: expect.stringMatching(reason) });
    expect(process.cwd()).toBe(cwd);
    const attempts: string[][] = (yield* fs.readFileString(trace))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .filter((event) => event.event === "start")
      .map((event) => event.argv.slice(1));
    expect(attempts).toContainEqual(["rev-parse", "--show-toplevel"]);
    expect(
      attempts.filter(
        ([cmd, op]) =>
          ["remote", "config", "fetch", "ls-remote", "credential"].includes(cmd) ||
          (cmd === "subtree" && op === "add")
      )
    ).toEqual([]);
    expect(yield* fs.readFile(config)).toEqual(before);
    expect(yield* fs.exists(path.join(root, ".git", "FETCH_HEAD"))).toBe(false);
    expect(local("show-ref")).toEqual(refs);
  });
  return { root, nested, commit, refused, invoke, local, source, key, fs, path };
});

for (const [domain, prefix, importCommand, setup] of [
  ["git", "one", GitImport, GitSetup],
  ["mod", "mods/one", ModImport, ModSetup],
] as const) {
  test(
    `${domain} import and setup refuse an occupied root before touching the remote`,
    scoped(function* () {
      const { fs, path, root, commit, refused } = yield* checkout(domain);
      yield* fs.makeDirectory(path.join(root, prefix), { recursive: true });
      const file = path.join(root, prefix, "authored");
      yield* fs.writeFileString(file, "keep");
      commit();
      yield* refused(importCommand(git), /already exists/);
      yield* refused(setup(git), /already exists/, "--yes");
      expect(yield* fs.readFileString(file)).toBe("keep");
    })
  );

  test(
    `${domain} import preserves even an empty directory rejected by git subtree add`,
    scoped(function* () {
      const { fs, path, root, commit, refused } = yield* checkout(domain);
      yield* fs.makeDirectory(path.join(root, prefix), { recursive: true });
      commit();
      yield* refused(importCommand(git), /empty directory/);
      expect(yield* fs.exists(path.join(root, prefix))).toBe(true);
    })
  );

  test(
    `${domain} import uses a missing root prefix despite an occupied nested one`,
    scoped(function* () {
      const { fs, path, root, nested, commit, local, source, key, invoke } =
        yield* checkout(domain);
      yield* fs.makeDirectory(path.join(nested, prefix), { recursive: true });
      const decoy = path.join(nested, prefix, "authored");
      yield* fs.writeFileString(decoy, "keep");
      commit();
      const args: string[] = [];
      if (domain === "mod") {
        yield* fs.writeFileString(path.join(root, "untracked"), "local");
        args.push("--yes");
      }
      yield* invoke(importCommand(git), ...args);
      expect(local("show", "HEAD:" + prefix + "/imported").toString()).toBe("from source");
      expect(
        local("config", key + ".repoUrl")
          .toString()
          .trim()
      ).toBe(source);
      expect(
        local("config", key + ".branch")
          .toString()
          .trim()
      ).toBe("main");
      expect(yield* fs.readFileString(decoy)).toBe("keep");
    })
  );
}

test(
  "mod import stops at a non-directory parent even with --yes",
  scoped(function* () {
    const { fs, path, root, commit, refused } = yield* checkout("mod");
    yield* fs.writeFileString(path.join(root, "mods"), "keep");
    commit();
    yield* refused(ModImport(git), /not a directory/, "--yes");
  })
);

test(
  "git import refuses a dangling link even with --yes",
  scoped(function* () {
    const { fs, path, root, commit, refused } = yield* checkout("git");
    yield* fs.symlink("absent", path.join(root, "one"));
    commit();
    yield* refused(GitImport(git), /already exists/, "--yes");
  })
);

test(
  "failed import restores cwd before releasing its aliased checkout",
  scoped(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const parent = yield* fs.realPath(
      yield* fs.makeTempDirectoryScoped({ prefix: "civ7-parent-" })
    );
    const alias = path.join(parent, "alias");
    yield* fs.symlink(parent, alias);
    const sentinel = path.join(parent, "keep");
    yield* fs.writeFileString(sentinel, "untouched");
    const cwd = process.cwd();
    const protocol = process.env.GIT_ALLOW_PROTOCOL;
    const failure = yield* Effect.gen(function* () {
      const { root, invoke } = yield* checkout("git", alias);
      expect(path.dirname(root)).toBe(parent);
      yield* fs.writeFileString(path.join(root, "one"), "occupied");
      return yield* invoke(GitImport(git)).pipe(
        Effect.tapError(() =>
          Effect.gen(function* () {
            expect(process.cwd()).toBe(cwd);
            expect(yield* fs.exists(root)).toBe(true);
          })
        )
      );
    }).pipe(Effect.scoped, Effect.flip);
    if (failure._tag !== "ImportFailed") throw failure;
    expect(failure.cause).toMatchObject({ message: expect.stringMatching(/already exists/) });
    expect(process.env.GIT_ALLOW_PROTOCOL).toBe(protocol);
    expect(yield* fs.exists(failure.root)).toBe(false);
    expect(yield* fs.readFileString(sentinel)).toBe("untouched");
  })
);
