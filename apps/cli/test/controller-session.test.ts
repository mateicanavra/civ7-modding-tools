import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type TestContext, test } from "vitest";

function runFixture(scenario: "grid" | "session", { onTestFinished }: TestContext) {
  const home = mkdtempSync(join(tmpdir(), "civ7-managed-loopback-"));
  onTestFinished(() => rmSync(home, { recursive: true, force: true, maxRetries: 3 }));
  const fixture = fileURLToPath(new URL("./support/controller-session.ts", import.meta.url));
  const child = spawnSync(
    "node",
    ["--experimental-vm-modules", "--experimental-strip-types", fixture, scenario],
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
  "managed CLI reaches emitted Controller for reads and refuses sends without a connection",
  (ctx) => runFixture("session", ctx),
  95000
);

test(
  "linked CLI reads a viewer-scoped grid and refuses stale or mismatched evidence",
  (ctx) => runFixture("grid", ctx),
  95000
);
