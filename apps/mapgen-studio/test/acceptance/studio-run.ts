import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { buffer } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { localBrowser, type Page, Stagehand } from "@browserbasehq/stagehand";
import { createServer } from "vite";
import type { RunAttempt } from "@/features/runInGame/session";
import { studioHost, studioProxy } from "../../src/proxy.ts";

type Scenario = "accepted" | "roster-drift" | "unready" | "spare-capacity";
type Trial = Scenario | "socket-loss" | "withdraw";
type Counts = {
  admissions: number;
  deployments: number;
  promotions: number;
  setupCalls: number;
  hostCalls: number;
};
type Host = {
  origin: string;
  token: string;
  advance(): Promise<void>;
  arm(scenario: Scenario | "lost-host", small?: boolean): Promise<void>;
  checkInstalled(attempt: RunAttempt): Promise<void>;
  counts(id: string, waitForSettlement: boolean): Promise<Counts & { totals: Counts }>;
};
const zero = { admissions: 0, deployments: 0, promotions: 0, setupCalls: 0, hostCalls: 0 };
const editing = 'section[aria-label="Current draft"]';
const previous = 'section[aria-label="Previous attempt"]';
const latest = 'section[aria-label="Latest attempt"]';
const lostHost = "Setup commands ran. The game may have started.";
const acknowledged = "The game acknowledged Start. The loaded map is unverified.";

async function visible(page: Page, selector: string, ...words: string[]) {
  assert(
    await page.waitForFunction(
      ({ selector, words }: { selector: string; words: string[] }) => {
        const panel = document.querySelector(selector);
        return Boolean(
          panel?.getClientRects().length && words.every((word) => panel.textContent?.includes(word))
        );
      },
      { selector, words },
      { timeout: 15000, polling: 100 }
    ),
    "Missing " + selector + " " + words.join(", ")
  );
}

async function openBar(page: Page, seed: string, mapSeed = "-456") {
  const trigger = 'button[aria-label*="Click to expand game status"]';
  assert(await page.waitForSelector(trigger, { timeout: 30000 }));
  await page.locator(trigger).click();
  await visible(page, editing, "Map seed " + mapSeed, "Game seed " + seed);
}

async function edit(page: Page, gameSeed: string, mapSeed = "-456") {
  const game = page.getByRole("textbox", { name: "GAME SEED", exact: true });
  if (!(await game.count()))
    await page.getByRole("button", { name: "Game setup", exact: true }).click();
  await game.fill(gameSeed);
  // Unlike Game seed, the footer field is disabled while the prior Run is active.
  const selector = 'input[aria-label^="Generation seed"]';
  const map = page.locator(selector);
  if ((await map.inputValue()) !== mapSeed) {
    assert(await page.waitForSelector(selector + ":enabled", { timeout: 15000 }));
    await map.fill(mapSeed);
  }
  await page.keyPress("Tab");
  assert.equal(await map.inputValue(), mapSeed);
  assert.equal(await game.inputValue(), gameSeed);
}

async function previewDraft(page: Page, expected: string, mapSeed = "-456") {
  await page.getByRole("button", { name: "Run current map generation", exact: true }).click();
  assert(
    await page.waitForSelector('button[aria-label="Preview inputs and limits"]', { timeout: 90000 })
  );
  await page.getByRole("button", { name: "Preview inputs and limits", exact: true }).click();
  const fields = '[role="dialog"][aria-label="Preview inputs and limits"] dd';
  assert(await page.waitForSelector(fields, { timeout: 5000 }));
  assert.deepEqual(
    await page.evaluate(
      (selector) => Array.from(document.querySelectorAll(selector), (dd) => dd.textContent),
      fields
    ),
    ["studio-current", mapSeed, expected, "MAPSIZE_STANDARD", "0,1,2,3,4,5"]
  );
  await page.keyPress("Escape");
}

async function start(page: Page, section: string) {
  assert(await page.waitForSelector(editing + " button:enabled", { timeout: 15000 }));
  await page.getByRole("button", { name: "Start a new game with this draft", exact: true }).click();
  await visible(page, section, "Run in Game status unknown");
  assert.equal(await page.locator(editing + " button:disabled").count(), 1);
}

async function check(page: Page, original: boolean, attempt: RunAttempt, expected: string) {
  const section = original ? previous : latest;
  assert(await page.waitForSelector(section + " button:enabled", { timeout: 15000 }));
  await page
    .getByRole("button", {
      name: original ? "Check original attempt" : "Check latest attempt",
      exact: true,
    })
    .click();
  await visible(page, section, attempt.requestId, "Game seed " + attempt.gameSeed, expected);
}

async function verify(host: Host, scenario: Trial) {
  const proxy = studioProxy({
    CIV7_LOCAL_API_URL: host.origin + "/rpc",
    CIV7_LOCAL_API_TOKEN: host.token,
  });
  const starts: RunAttempt[] = [];
  const deliveries: number[] = [];
  const withdrawals: unknown[] = [];
  let recent: string[] | undefined;
  let issuer: RunAttempt["origin"] | undefined;
  const lookups: RunAttempt[] = [];
  const unexpected: string[] = [];
  let release: (() => Promise<void>) | undefined;
  const authenticate = proxy.bypass!;
  // Drop Start and withdrawal replies. The delayed request survives navigation
  // independently of the browser socket, so reload cannot cancel its later admission.
  proxy.bypass = async (req, res, options) => {
    const result = await authenticate(req, res, options);
    if (result !== undefined || !res) return result;
    const route = req.url;
    const withdrawing = scenario === "withdraw" && route === "/rpc/runInGame/cancel";
    if (route === "/rpc/runInGame/start" || withdrawing) {
      const body = await buffer(req);
      const { json } = JSON.parse(body.toString());
      if (withdrawing) withdrawals.push(json);
      else starts.push(json);
      const authorization = req.headers.authorization;
      const contentType = req.headers["content-type"];
      assert(authorization && contentType);
      const forward = async () => {
        const reply = await fetch(host.origin + route, {
          method: "POST",
          headers: { authorization, "content-type": contentType },
          body,
          redirect: "error",
          signal: AbortSignal.timeout(30000),
        });
        await reply.arrayBuffer();
        deliveries.push(reply.status);
      };
      if (scenario === "socket-loss") {
        await forward();
        res.destroy();
        return "/rpc";
      }
      if (
        !withdrawing &&
        (scenario === "unready" || scenario === "withdraw") &&
        starts.length === 1
      )
        release = forward;
      else await forward();
      // Losing the socket before headers can make Chrome resend a pooled POST.
      // Lose the body so an explicit click means one wire submission.
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Content-Length": 32,
        Connection: "close",
      });
      res.end("{");
      return "/rpc";
    }
    if (
      (req.url?.startsWith("/rpc/runInGame/") && req.url !== "/rpc/runInGame/status") ||
      req.url === "/rpc/saveDeploy/start" ||
      req.url?.startsWith("/rpc/autoplay/")
    )
      unexpected.push(req.url);
  };
  proxy.configure = (server) => {
    server.on("proxyRes", (res, req) => {
      if (req.url !== "/rpc/operations/current" || res.statusCode !== 200) return;
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.once("end", () => {
        const { serverInstanceId, serverStartedAt, runInGame } = JSON.parse(
          Buffer.concat(chunks).toString()
        ).json;
        issuer = { serverInstanceId, serverStartedAt };
        recent = runInGame.recent.map(({ requestId }: { requestId: string }) => requestId);
      });
    });
    server.on("start", (req) => {
      if (req.url !== "/rpc/runInGame/status") return;
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.once("end", () => lookups.push(JSON.parse(Buffer.concat(chunks).toString()).json));
    });
  };
  async function exercise(page: Page, url: string) {
    // Returning to a fresh Small shell requires four pairs (map, size and seeds),
    // both roster corrections and the human slot. Other trials already have the map and size.
    const fresh = scenario === "accepted";
    const sent = {
      admissions: 1,
      deployments: 1,
      promotions: 1,
      setupCalls: fresh ? 11 : 5,
      hostCalls: 1,
    };
    await host.arm("lost-host", fresh);
    await page.setViewportSize(1440, 900);
    await page.goto(url);
    assert(await page.waitForSelector('button[aria-label="Game setup"]', { timeout: 30000 }));
    await edit(page, "123");
    if (scenario === "accepted") await previewDraft(page, "123");
    await openBar(page, "123");
    await page.evaluate(() => performance.clearResourceTimings());
    await start(page, previous);
    await visible(page, previous, "Matches the current draft.");
    if (scenario === "socket-loss") {
      // Chrome may redeliver a POST when the socket closes before response headers.
      // Count the user action, identical deliveries and actual effects separately.
      const a = starts[0]!;
      assert(a);
      for (const delivery of starts) assert.deepEqual(delivery, a);
      const fetches = await page.evaluate(
        () =>
          performance
            .getEntriesByType("resource")
            .filter((e) => e.name.endsWith("/runInGame/start")).length
      );
      assert.equal(fetches, 1);
      assert.deepEqual(
        deliveries,
        starts.map(() => 200)
      );
      assert.deepEqual(await host.counts(a.requestId, true), { ...sent, totals: sent });
      await host.checkInstalled(a);
      await check(page, true, a, lostHost);
      assert.deepEqual(lookups, [a]);
      assert.deepEqual(unexpected, []);
      console.log("Studio recovered one Start after socket loss", {
        fetches,
        deliveries: starts.length,
        hostCalls: 1,
      });
      return;
    }
    assert.equal(starts.length, 1);
    const a = starts[0]!;
    assert.equal(a.seed, -456);
    assert.equal(a.gameSeed, 123);
    assert(a.origin.serverInstanceId && a.origin.serverStartedAt);
    assert.deepEqual(a.origin, issuer);
    await page.keyPress("Escape");
    const revised = scenario === "accepted" ? "654" : "-456";
    await edit(page, "789", revised);
    await page.reload();
    await openBar(page, "789", revised);
    await visible(page, previous, a.requestId, "Game seed 123", "Differs from the current draft.");
    assert.equal(await page.locator(editing + " button:disabled").count(), 1);
    if (scenario === "withdraw") {
      assert(release);
      await check(page, true, a, "No matching Run in Game receipt");
      assert.equal(await page.locator(editing + " button:disabled").count(), 1);
      assert.deepEqual(withdrawals, []);
      await page.getByRole("button", { name: "Withdraw pending request", exact: true }).click();
      await visible(page, previous, "Run in Game status unknown");
      assert.deepEqual(withdrawals, [{ ...a, condition: "only-if-unadmitted" }]);
      assert.equal(await page.locator(editing + " button:disabled").count(), 1);
      const cancelled = "Cancelled. No setup commands ran. The game start was withheld.";
      await check(page, true, a, cancelled);
      await release();
      assert.deepEqual(await host.counts(a.requestId, false), { ...zero, totals: zero });

      await host.arm("unready");
      await start(page, latest);
      const b = starts[1]!;
      assert.notEqual(b.requestId, a.requestId);
      assert.deepEqual(b, { ...a, gameSeed: 789, requestId: b.requestId });
      const refused = { ...zero, admissions: 1 };
      assert.deepEqual(await host.counts(b.requestId, true), { ...refused, totals: refused });
      const failed = "Start failed. No setup commands ran. The game start was withheld.";
      await check(page, false, b, failed);
      await page.keyPress("Escape");
      await edit(page, "321");
      await host.advance();
      recent = undefined;
      await page.reload();
      await openBar(page, "321");
      await check(page, false, b, failed);
      assert.deepEqual(recent, []);
      assert.equal(await page.locator(editing + " button:disabled").count(), 1);
      await check(page, true, a, cancelled);
      await visible(page, editing, "Game seed 321");
      assert.deepEqual(lookups, [a, a, b, b, a]);
      assert.deepEqual(starts, [a, b]);
      await host.arm("accepted");
      await start(page, latest);
      const c = starts[2]!;
      assert(![a.requestId, b.requestId].includes(c.requestId));
      assert.deepEqual(c, { ...a, gameSeed: 321, origin: issuer, requestId: c.requestId });
      assert.deepEqual(await host.counts(c.requestId, true), {
        ...sent,
        totals: { ...sent, admissions: 2 },
      });
      await host.checkInstalled(c);
      await check(page, false, c, acknowledged);
      assert.deepEqual(lookups, [a, a, b, b, a, c]);
      assert.deepEqual(starts, [a, b, c]);
      assert.deepEqual(withdrawals, [{ ...a, condition: "only-if-unadmitted" }]);
      assert.deepEqual(deliveries, [200, 200, 200, 200]);
      assert.deepEqual(unexpected, []);
      console.log(
        "Studio recovered a lost withdrawal, withheld delayed A and started C after A and B left recent history"
      );
      return;
    }
    if (scenario === "unready") {
      assert(release);
      await check(page, true, a, "No matching Run in Game receipt");
      assert.equal(await page.locator(editing + " button:disabled").count(), 1);
      assert.deepEqual(await host.counts(a.requestId, false), { ...zero, totals: zero });
      await release();
    }
    assert.deepEqual(await host.counts(a.requestId, true), { ...sent, totals: sent });
    await host.checkInstalled(a);
    await check(page, true, a, lostHost);
    await host.arm(scenario, fresh);
    if (scenario === "accepted") {
      await page.keyPress("Escape");
      await previewDraft(page, "789", revised);
      await openBar(page, "789", revised);
    }
    await visible(page, previous, a.requestId, lostHost);
    assert.deepEqual(await host.counts(a.requestId, false), { ...sent, totals: sent });
    assert.deepEqual(starts, [a]);
    await start(page, latest);
    assert.equal(starts.length, 2);
    const b = starts[1]!;
    assert.notEqual(b.requestId, a.requestId);
    assert.deepEqual(b, {
      ...a,
      origin: issuer,
      seed: Number(revised),
      gameSeed: 789,
      requestId: b.requestId,
    });
    assert.deepEqual(deliveries, [200, 200]);
    await visible(page, latest, "Matches the current draft.");
    const refused = scenario === "unready" || scenario === "spare-capacity";
    // Roster drift retains A's settings and changes only the game seed before the host guard.
    const effects = refused
      ? { ...zero, admissions: 1 }
      : scenario === "roster-drift"
        ? { ...sent, setupCalls: 2, hostCalls: 0 }
        : sent;
    const totals = {
      admissions: 2,
      deployments: 1 + effects.deployments,
      promotions: 1 + effects.promotions,
      setupCalls: sent.setupCalls + effects.setupCalls,
      hostCalls: sent.hostCalls + effects.hostCalls,
    };
    assert.deepEqual(await host.counts(b.requestId, true), { ...effects, totals });
    await host.checkInstalled(refused ? a : b);
    await page.keyPress("Escape");
    await edit(page, "321", revised);
    await page.reload();
    await openBar(page, "321", revised);
    await check(page, true, a, lostHost);
    await check(
      page,
      false,
      b,
      {
        accepted: acknowledged,
        "roster-drift": "Setup commands ran. The game start was withheld.",
        unready: "No setup commands ran. The game start was withheld.",
        "spare-capacity": "Start failed. No setup commands ran. The game start was withheld.",
      }[scenario]
    );
    await visible(page, previous, a.requestId, lostHost);
    await visible(page, latest, b.requestId, "Differs from the current draft.");
    await visible(page, editing, "Game seed 321");
    assert.deepEqual(lookups, scenario === "unready" ? [a, a, a, b] : [a, a, b]);
    assert.deepEqual(starts, [a, b]);
    assert.deepEqual(unexpected, []);
    assert.deepEqual(await host.counts(a.requestId, false), { ...sent, totals });
    await host.checkInstalled(refused ? a : b);
    console.log("Studio recovered both attempts and kept editing 321", scenario, totals);
  }

  const vite = await createServer({
    configFile: fileURLToPath(new URL("../../src/vite.config.ts", import.meta.url)),
    envFile: false,
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, open: false },
    plugins: [
      studioHost(proxy),
      {
        name: "studio:managed-draft",
        enforce: "pre",
        resolveId(id, importer) {
          if (id === "./App" && importer?.endsWith("/plugins/web/app/mapgen-studio/src/main.tsx"))
            return fileURLToPath(new URL("./DraftEditor.tsx", import.meta.url));
        },
      },
    ],
  });
  try {
    await vite.listen();
    const address = vite.httpServer?.address();
    assert(address && typeof address !== "string");
    const browser = await localBrowser.launch({ headless: true });
    try {
      const stagehand = await Stagehand.create({ browser, logging: { level: "off" } });
      try {
        await browser.context.setDomainPolicy({ allowedDomains: ["127.0.0.1"] });
        const page = await browser.context.newPage();
        try {
          await exercise(page, "http://127.0.0.1:" + address.port);
        } finally {
          await page.close();
        }
      } finally {
        await stagehand.close();
      }
    } finally {
      await browser.close();
    }
  } finally {
    await vite.close();
  }
}

async function bounded<T>(work: Promise<T>, message: string, ms = 30000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function main(scenario: Trial) {
  const token = randomUUID();
  const args = ["--no-env-file", "apps/civ7-daemon/test/runtime/run-session.ts"];
  // Only this trial runs both fresh Small shells, first losing A's reply, then accepting B.
  if (scenario === "accepted") args.push("--trace-start");
  const fixture = spawn("bun", args, {
    cwd: fileURLToPath(new URL("../../../../", import.meta.url)),
    env: { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, CIV7_LOCAL_API_TOKEN: token },
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exit = new Promise<number | null>((resolve, reject) => {
    fixture.once("error", reject);
    fixture.once("close", resolve);
  });
  const lines = createInterface({ input: fixture.stdout })[Symbol.asyncIterator]();
  async function read() {
    const line = await bounded(lines.next(), "Timed out waiting for the shared fixture.", 90000);
    assert(!line.done, "Fixture exited before completing the shared session");
    return JSON.parse(line.value);
  }
  try {
    const { origin } = await read();
    assert.equal(new URL(origin).hostname, "127.0.0.1");
    assert.equal(new URL(origin).origin, origin);
    await verify(
      {
        origin,
        token,
        async advance() {
          fixture.stdin.write(JSON.stringify({ phase: "advance" }) + "\n");
          assert.deepEqual(await read(), { phase: "advance", minutes: 31 });
        },
        async arm(scenario, small) {
          fixture.stdin.write(JSON.stringify({ phase: "arm", scenario, small }) + "\n");
          assert.equal((await read()).phase, "arm");
        },
        async checkInstalled(attempt) {
          fixture.stdin.write(JSON.stringify({ phase: "installed", attempt }) + "\n");
          assert.deepEqual(await read(), { phase: "installed", requestId: attempt.requestId });
        },
        async counts(requestId, waitForSettlement) {
          fixture.stdin.write(
            JSON.stringify({ phase: "counts", requestId, waitForSettlement }) + "\n"
          );
          const { phase, requestId: id, ...counts } = await read();
          assert.equal(phase, "counts");
          assert.equal(id, requestId);
          return counts;
        },
      },
      scenario
    );
  } finally {
    fixture.stdin.end();
    try {
      assert.equal(await bounded(exit, "Studio Run fixture did not shut down."), 0);
    } finally {
      if (fixture.exitCode === null) fixture.kill("SIGTERM");
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  assert.equal(process.env.CIV7_LOCAL_API_TOKEN, undefined);
  for (const scenario of [
    "withdraw",
    "accepted",
    "spare-capacity",
    "roster-drift",
    "unready",
    "socket-loss",
  ] as const)
    await main(scenario);
}
