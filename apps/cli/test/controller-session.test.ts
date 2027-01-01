import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type TestContext, test } from "vitest";
import { linkWithFakeHost } from "./support/fake-host.js";

function runFixture(
  scenario: "grid" | "summary" | "discovery" | "session" | "orientation",
  { onTestFinished }: TestContext
) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "civ7-managed-loopback-")));
  onTestFinished(() => rmSync(home, { recursive: true, force: true, maxRetries: 3 }));
  const fixture = fileURLToPath(new URL("./support/controller-session.ts", import.meta.url));
  const host = scenario === "orientation" ? [linkWithFakeHost(home)] : [];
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
}

test(
  "linked session status observes the menu and game without preparing an action",
  (ctx) => runFixture("orientation", ctx),
  95000
);

test(
  "managed CLI discovers the active Controller and refuses sends without a connection",
  (ctx) => runFixture("discovery", ctx),
  95000
);

test(
  "linked CLI reads current units, previews visible paths and streams city decisions",
  (ctx) => runFixture("session", ctx),
  95000
);

test(
  "linked CLI reads a viewer-scoped grid and refuses stale or mismatched evidence",
  (ctx) => runFixture("grid", ctx),
  95000
);

test(
  "linked CLI reports the configured map, loading state and seeds together or refuses the read",
  (ctx) => runFixture("summary", ctx),
  95000
);
