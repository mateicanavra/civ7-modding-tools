import { spawnSync } from "node:child_process";
import { symlinkSync } from "node:fs";
import { Effect, FileSystem, Path } from "effect";
import { expect, test } from "vitest";
import { cliHome, linkWithFakeHost, runScoped } from "./support/fake-host.js";

const controller = Effect.fnUntraced(function* (
  scenario: "grid" | "summary" | "discovery" | "session" | "orientation",
  directory?: string
) {
  const home = yield* cliHome(directory);
  const path = yield* Path.Path;
  const fixture = yield* path.fromFileUrl(
    new URL("./support/controller-session.ts", import.meta.url)
  );
  const host = scenario === "orientation" ? [yield* linkWithFakeHost(home)] : [];
  const child = spawnSync(
    "node",
    ["--experimental-vm-modules", "--experimental-strip-types", fixture, scenario, ...host],
    {
      cwd: home,
      encoding: "utf8",
      timeout: 90000,
      env: { PATH: process.env.PATH, HOME: home, TMPDIR: home },
    }
  );
  expect(child.error).toBeUndefined();
  expect(child.status, child.stderr + child.stdout).toBe(0);
  return home;
});

test(
  "linked session status observes the menu and game without preparing an action",
  () => runScoped(controller("orientation")),
  95000
);

test(
  "managed CLI discovers the active Controller and refuses sends without a connection",
  () => runScoped(controller("discovery")),
  95000
);

test(
  "linked CLI reads current units, previews visible paths and streams city decisions",
  () => runScoped(controller("session")),
  95000
);

test(
  "linked CLI reads a viewer-scoped grid and refuses stale or mismatched evidence",
  () => runScoped(controller("grid")),
  95000
);

test(
  "linked CLI reports the configured map, loading state and seeds together or refuses the read",
  () => runScoped(controller("summary")),
  95000
);

test(
  "a failed check after a real child exits removes only its aliased home",
  () =>
    runScoped(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const parent = yield* cliHome();
        const target = path.join(parent, "target");
        const alias = path.join(parent, "alias");
        yield* fs.makeDirectory(target);
        symlinkSync(target, alias, "dir");
        expect(yield* fs.realPath(alias)).toBe(target);
        const sentinel = path.join(alias, "keep");
        yield* fs.writeFileString(sentinel, "intact");

        const failure = yield* Effect.gen(function* () {
          const home = yield* controller("orientation", alias);
          expect(path.dirname(home)).toBe(target);
          return yield* Effect.fail({ _tag: "AfterChild" as const, home });
        }).pipe(Effect.scoped, Effect.flip);

        expect(failure._tag).toBe("AfterChild");
        if (failure._tag !== "AfterChild") throw failure;
        expect(yield* fs.exists(failure.home)).toBe(false);
        expect(yield* fs.readFileString(sentinel)).toBe("intact");
      })
    ),
  95000
);
