import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { buffer } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { localBrowser, type Page, Stagehand } from "@browserbasehq/stagehand";
import { STANDARD_RECIPE_CONFIG } from "@swooper/swooper-physics/standard/artifacts";
import { preview } from "vite";
import type { BrowserRunEvent, BrowserRunRequest } from "@/browser-runner/protocol";
import type { RunAttempt } from "@/features/runInGame/session";
import type { RunInGameOperationStatus } from "@/features/runInGame/status";
import type { StudioOutputs } from "@/lib/orpc";
import { studioHost, studioProxy } from "../../src/proxy.ts";

import { verifyStudioArtifacts } from "./studio-artifacts.ts";
import { observeStudioRequests, readEditor } from "./studio-recovery.ts";
import { prepareSaveAs } from "./studio-save.ts";

const buildRoot = fileURLToPath(new URL("../../dist", import.meta.url));

type Scenario = "accepted" | "roster-drift" | "unready" | "spare-capacity";
type Trial = Scenario | "socket-loss" | "withdraw" | "configured" | "shared-host";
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
  saved(requestId: string): Promise<void>;
  transition(
    phase: "turn" | "advance-turn" | "replace-game" | "leave" | "ordinary" | "restart"
  ): Promise<void>;
  arm(scenario: Scenario | "lost-host", small?: boolean): Promise<void>;
  checkInstalled(attempt: RunAttempt): Promise<void>;
  counts(id: string, waitForSettlement: boolean): Promise<Counts & { totals: Counts }>;
};
const zero = { admissions: 0, deployments: 0, promotions: 0, setupCalls: 0, hostCalls: 0 };
const playButton = 'button[aria-label="Play"]';
const editing = 'section[aria-label="Current draft"]';
const previous = 'section[aria-label="Previous attempt"]';
const latest = 'section[aria-label="Latest attempt"]';
const lostHost = "Setup commands ran. The game may have started.";
const lostReply = "Run in Game status unknown";
const acknowledged = "The game acknowledged Start. The loaded map is unverified.";
const startRoute = "/rpc/runInGame/start";
const statusRoute = "/rpc/runInGame/status";
const seedsRoute = "/rpc/control/reportedSeeds";
type SeedRead = Pick<StudioOutputs["control"]["reportedSeeds"], "observedTarget">;

async function visible(page: Page, selector: string, ...words: string[]) {
  const missing = "Missing " + selector + " " + words.join(", ");
  assert(
    await page
      .waitForFunction(
        ({ selector, words }: { selector: string; words: string[] }) => {
          const panel = document.querySelector(selector);
          return Boolean(
            panel?.getClientRects().length &&
              words.every((word) => panel.textContent?.includes(word))
          );
        },
        { selector, words },
        { timeout: 15000, polling: 100 }
      )
      .catch((cause) => {
        throw new Error(missing, { cause });
      }),
    missing
  );
}

const trigger = 'button[aria-label*="Click to expand game status"]';
const panel = '[aria-label="Expanded game status"]';

async function openBar(page: Page, seed: string, mapSeed = "-456") {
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

async function editPlates(page: Page, from: number, to: number) {
  for (const selector of [
    'button[aria-controls$="-config-section"][aria-expanded="false"]',
    'button[aria-label="Enable Overrides"]',
    'button[aria-label="Show All Steps"]',
  ]) {
    const button = page.locator(selector);
    if (await button.count()) await button.click();
  }
  let path = "";
  for (const key of ["foundation-mantle", "mesh", "computeMesh", "config"]) {
    path += "/" + key;
    const toggle = `header[data-config-pointer="${path}"] > button[aria-expanded]`;
    assert(await page.waitForSelector(toggle, { timeout: 5000 }));
    const collapsed = page.locator(toggle + '[aria-expanded="false"]');
    if (await collapsed.count()) await collapsed.click();
  }
  const plates = page.locator(
    'section[data-config-pointer="/foundation-mantle"] input[type=number][id*="computeMesh"][id$="plateCount"]'
  );
  assert.equal(await plates.count(), 1);
  assert.equal(await plates.inputValue(), String(from));
  await plates.fill(String(to));
  await page.keyPress("Tab");
  assert.equal(await plates.inputValue(), String(to));
}

// The preview dialog omits recipe fields. Observe the real worker across reloads.
function observePreview() {
  Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
    apply(post, worker: Worker, args) {
      const request: BrowserRunRequest = args[0];
      if (request?.type === "run.start") {
        document.documentElement.dataset.previewRequested = "yes";
        delete document.documentElement.dataset.preview;
        const { runToken, generation, canonicalConfig, initialSetup } = structuredClone(request);
        const { mapSeed, gameSeed } = initialSetup;
        let sites: number | undefined;
        worker.addEventListener("message", ({ data }: MessageEvent<BrowserRunEvent>) => {
          if (data.runToken !== runToken || data.generation !== generation) return;
          if (
            data.type === "viz.layer.upsert" &&
            data.layer.kind === "points" &&
            data.layer.dataTypeKey === "foundation.mesh.sites"
          )
            sites = data.layer.count;
          if (data.type === "run.finished")
            document.documentElement.dataset.preview = JSON.stringify({
              mapSeed,
              gameSeed,
              pipelineConfig: canonicalConfig.config,
              sites,
            });
        });
      }
      return Reflect.apply(post, worker, args);
    },
  });
}

// Keep the desktop clipboard untouched. Delay only the second completed read so
// the watch can report a replacement before the editor receives the old pair.
function observeSeedReads() {
  Object.defineProperty(navigator, "clipboard", {
    value: {
      async writeText(value: string) {
        document.documentElement.dataset.copied = value;
      },
    },
  });
  const request = window.fetch.bind(window);
  let reads = 0;
  window.fetch = async (...args) => {
    const response = await request(...args);
    if (response.url.endsWith("/rpc/control/reportedSeeds") && response.ok) {
      const pair = await response.clone().text();
      if (++reads === 1) document.documentElement.dataset.firstPair = pair;
      else if (reads === 2) {
        document.documentElement.dataset.held = pair;
        await new Promise<void>((resolve) =>
          window.addEventListener("release-seeds", () => resolve(), { once: true })
        );
      }
    }
    return response;
  };
}

async function checkReportedSeeds(
  page: Page,
  host: Host,
  reads: SeedRead[],
  serverInstanceId: string
) {
  const read = page.getByRole("button", { name: "Read Civ seeds", exact: true });
  const copy = page.getByRole("button", { name: "Copy Civ seeds", exact: true });
  const result = '[role="status"][aria-label="Civ settings"]';
  async function unchangedDraft() {
    assert.equal(await page.locator('input[aria-label^="Generation seed"]').inputValue(), "654");
    assert.equal(
      await page.getByRole("textbox", { name: "GAME SEED", exact: true }).inputValue(),
      "789"
    );
  }
  const absent = async () => {
    assert.equal(await page.locator(result).count(), 0);
    assert.equal(await copy.count(), 0);
  };
  await absent();
  assert.equal(reads.length, 0);
  await read.click();
  await visible(page, result, "Turn 1", "Map seed 0", "Game seed -42", "Your draft is unchanged.");
  const response = await page.evaluate(() => document.documentElement.dataset.firstPair);
  assert(response);
  const { observedTarget, observedAt, ...pair } = JSON.parse(response).json;
  assert.equal(observedTarget.serverInstanceId, serverInstanceId);
  assert.equal(observedTarget.target.realm, "game");
  assert.equal(new Date(observedAt).toISOString(), observedAt);
  assert.deepEqual(pair, { mapSeed: 0, gameSeed: -42, turn: 1 });
  await host.transition("advance-turn");
  await visible(page, panel, "Turn 2");
  await visible(page, result, "Turn 1");
  await copy.click();
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.copied),
    "Civ settings · Turn 1 · " + observedAt + "\nMap seed 0\nGame seed -42"
  );
  await unchangedDraft();
  assert.deepEqual(reads, [{ observedTarget }]);

  await read.click();
  assert(await page.waitForSelector("html[data-held]", { timeout: 15000 }));
  const held = await page.evaluate(() => document.documentElement.dataset.held);
  assert(held);
  const delayed = JSON.parse(held).json;
  assert.deepEqual(delayed, { ...pair, turn: 2, observedTarget, observedAt: delayed.observedAt });
  await absent();
  assert(
    await page.evaluate(
      (selector) =>
        Array.from(document.querySelectorAll(selector)).some((button) =>
          button.textContent?.includes("Reading Civ seeds")
        ),
      panel + " button:disabled"
    )
  );
  assert.deepEqual(reads, [{ observedTarget }, { observedTarget }]);
  await host.transition("replace-game");
  await visible(page, panel, "Turn 3");
  await absent();
  await page.evaluate(() => window.dispatchEvent(new Event("release-seeds")));
  await host.transition("advance-turn");
  await visible(page, panel, "Turn 4");
  await absent();
  assert.doesNotMatch(await page.locator(panel).innerText(), /Could not read both seeds/);
  assert.equal(reads.length, 2);

  // The new document reports only a map seed. Never reuse the previous game's other half.
  await read.click();
  await visible(page, panel, "Could not read both seeds.");
  await absent();
  assert.equal(reads.length, 3);
  const replacement = reads[2]?.observedTarget;
  assert(replacement && replacement.serverInstanceId === serverInstanceId);
  assert.notEqual(replacement.target.boot, observedTarget.target.boot);
  await unchangedDraft();
  console.log("Civ seeds copied once. Late and incomplete pairs stayed unavailable.");
}

async function previewDraft(
  page: Page,
  expected: string,
  mapSeed: string,
  pipelineConfig: unknown,
  sites: number
) {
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
  const preview = await page.evaluate(() => document.documentElement.dataset.preview);
  assert(preview, "Missing completed worker preview");
  assert.deepEqual(JSON.parse(preview), {
    mapSeed: Number(mapSeed),
    gameSeed: Number(expected),
    pipelineConfig,
    sites,
  });
  await page.keyPress("Escape");
}

async function start(page: Page, section: string, expected = lostReply) {
  assert(await page.waitForSelector(playButton + ":enabled", { timeout: 15000 }));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  if (expected === acknowledged) {
    await visible(page, editing, "Start acknowledged for this draft.");
    await expandHistory(page);
  }
  await visible(page, section + ' [role="status"]', expected);
  assert(
    await page.waitForSelector(playButton + (expected === lostReply ? ":disabled" : ":enabled"), {
      timeout: 15000,
    })
  );
}

async function expandHistory(page: Page) {
  const disclosure = page.locator(
    '[aria-label="Expanded game status"] details:not([open]):has([aria-label="Original request"]) > summary'
  );
  if (await disclosure.count()) await disclosure.click();
}

async function inspectAttempt(page: Page, section: string, attempt: RunAttempt, expected: string) {
  await expandHistory(page);
  await visible(page, section, expected);
  const label = section === previous ? "Original request" : "Latest request";
  await visible(
    page,
    `[role="group"][aria-label="${label}"]`,
    attempt.requestId,
    "Game seed " + attempt.gameSeed
  );
}

async function check(page: Page, original: boolean, attempt: RunAttempt, expected: string) {
  const section = original ? previous : latest;
  if (original) await expandHistory(page);
  assert(await page.waitForSelector(section + " button:enabled", { timeout: 15000 }));
  await page
    .getByRole("button", {
      name: original ? "Check original attempt" : "Check latest attempt",
      exact: true,
    })
    .click();
  await inspectAttempt(page, section, attempt, expected);
}

async function choose(page: Page, label: string, option: string) {
  const target = `[role="combobox"][aria-label="${label}"]`;
  // Wait for the preceding popover to leave the click target uncovered.
  assert(
    await page.waitForFunction(
      (selector) => {
        const button = document.querySelector(selector);
        if (!button || button.matches(":disabled")) return false;
        const { left, top, width, height } = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      },
      target,
      { timeout: 10000 }
    ),
    label
  );
  await page.locator(target).click();
  assert(await page.waitForSelector('[role="option"]', { timeout: 5000 }));
  if (label === "Players") {
    // This draft is Large. Its upper bound is ten even if the shell has spare slots.
    assert.equal(await page.getByRole("option", { name: "11", exact: true }).count(), 0);
  }
  await page.getByRole("option", { name: option, exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('[role="listbox"]'));
}

async function configureHeartlands(page: Page) {
  await choose(page, "Recipe", "Orison / Heartlands");
  assert(await page.waitForSelector('[role="dialog"]', { timeout: 5000 }));
  await page.getByRole("button", { name: "Replace draft", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  await choose(page, "Saved config", "River Trial");
  await edit(page, "-1486618097", "-1486618096");
  // Saved file hints cannot establish a slot or serve as explicit overrides.
  for (const [label, saved, next] of [
    ["Leader", "Amina", "Augustus"],
    ["Civilization", "Egypt", "Rome"],
    ["Difficulty", "Prince", "Deity"],
    ["Game speed", "Quick", "Standard"],
  ] as const) {
    await visible(page, `[role="combobox"][aria-label="${label}"]`, "File hint", saved);
    await choose(page, label, next);
  }
  await choose(page, "World size", "Large");
  await choose(page, "Players", "10");
  await choose(page, "Start position", "Balanced");
}

function assertAcknowledged(receipt: RunInGameOperationStatus | undefined, requestId: string) {
  assert(receipt);
  assert.partialDeepStrictEqual(receipt, {
    requestId,
    status: "acknowledged",
    phase: "acknowledged",
    settled: true,
    setupWrites: "observed",
    host: "returned-true",
  });
  assert.deepEqual(receipt.recoveryActions, []);
  assert(!("safeFailureCategory" in receipt));
}

function checkConfiguredDraft(invalid: RunAttempt, attempt: RunAttempt) {
  assert.notEqual(attempt.requestId, invalid.requestId);
  assert.deepEqual(invalid, {
    ...attempt,
    requestId: invalid.requestId,
    setupConfig: {
      ...attempt.setupConfig,
      mapOptions: { StartPosition: "START_POSITION_BALANCED" },
    },
  });
  assert.equal(attempt.canonicalConfig.recipe, "orison-heartlands");
  assert.equal(attempt.seed, -1486618096);
  assert.equal(attempt.gameSeed, -1486618097);
  assert.equal(attempt.worldSettings.mapSize, "MAPSIZE_LARGE");
  assert.equal(attempt.worldSettings.playerCount, 10);
  assert.deepEqual(attempt.setupConfig, {
    savedConfig: {
      id: "river-trial",
      displayName: "River Trial",
      fileName: "River Trial.Civ7Cfg",
    },
    gameOptions: { Difficulty: "DIFFICULTY_DEITY", GameSpeeds: "GAMESPEED_STANDARD" },
    mapOptions: { StartPosition: "START_POSITION_STANDARD" },
    playerOptions: [
      {
        playerId: 0,
        options: { PlayerLeader: "LEADER_AUGUSTUS", PlayerCivilization: "CIVILIZATION_ROME" },
      },
    ],
  });
}

async function verifySharedHost(host: Host, page: Page, reopen: () => Promise<Page>) {
  const { origin } = host;
  await host.arm("accepted", true);
  await page.setViewportSize(1440, 900);
  await page.addInitScript(observeStudioRequests);
  await page.addInitScript(observePreview);
  await page.goto(origin);
  assert(await page.waitForSelector('button[aria-label="Game setup"]', { timeout: 30000 }));
  await page.getByRole("button", { name: "Theme: Auto", exact: true }).click();
  await edit(page, "123");
  await previewDraft(page, "123", "-456", STANDARD_RECIPE_CONFIG, 16);
  await openBar(page, "123");
  await start(page, previous);
  const [attempt] = await page.evaluate(() => window.studioTrial.plays);
  assert(attempt);
  assert.equal(attempt.gameSeed, 123);
  const counts = await host.counts(attempt.requestId, true);
  assert.equal(counts.admissions, 1);
  assert.equal(counts.hostCalls, 1);
  await host.checkInstalled(attempt);
  await page.keyPress("Escape");
  await edit(page, "789");
  await host.transition("restart");
  assert(
    await page.waitForFunction(
      (issuer) => {
        const current = window.studioTrial.current;
        return current && current.serverInstanceId !== issuer;
      },
      attempt.origin.serverInstanceId,
      { timeout: 30000 }
    )
  );
  const first = await readEditor(page, origin);
  assert.deepEqual(first.plays, [attempt]);
  assert.deepEqual(first.checks, []);
  assert.deepEqual(first.play, attempt);

  // The same tab can recover its submission after navigation. Current alone
  // cannot associate the previous daemon's result with the edited draft.
  await page.reload();
  await openBar(page, "789");
  await visible(page, previous, "Check this attempt for its outcome.");
  await check(page, true, attempt, acknowledged);
  await visible(page, previous, "Differs from the current draft.");
  await page.keyPress("Escape");
  const confirm = await prepareSaveAs(page, "River Trial");
  await confirm.click();
  assert(
    await page.waitForFunction(
      () => {
        const { current, saves } = window.studioTrial;
        return current?.saveDeploy.recent.some(
          (row) => row.requestId === saves[0]?.requestId && row.status === "complete"
        );
      },
      undefined,
      { timeout: 30000 }
    )
  );
  const submitted = await readEditor(page, origin);
  assert.deepEqual(submitted.checks, [attempt]);
  assert.deepEqual(submitted.plays, []);
  const [save] = submitted.saves;
  assert(save && save.intent === "create");
  assert.equal(save.canonicalConfig.id, "river-trial");
  assert.equal(save.origin.serverInstanceId, first.current?.serverInstanceId);
  assert.deepEqual(submitted.saves, [save]);
  assert.deepEqual(submitted.save, save);

  // Reopening the same editor can see the draft, never this tab's pending requests.
  const other = await reopen();
  try {
    await other.addInitScript(observeStudioRequests);
    await other.goto(origin + "/maps/draft");
    assert(
      await other.waitForFunction(() => !!window.studioTrial.current, undefined, { timeout: 30000 })
    );
    const reopened = await readEditor(other, origin);
    assert.equal(reopened.current?.serverInstanceId, save.origin.serverInstanceId);
    assert.equal(reopened.save, null);
    assert.equal(reopened.play, null);
    assert.deepEqual(
      [...reopened.checks, ...reopened.saveChecks, ...reopened.plays, ...reopened.saves],
      []
    );
  } finally {
    await other.close();
  }

  await page.reload();
  await visible(page, '[aria-label="Previous Save"]', "Saved and deployed.");
  const recovered = await readEditor(page, origin);
  assert.deepEqual(recovered.play, attempt);
  assert.deepEqual(recovered.save, save);
  const { requestId, ...expected } = save;
  assert.deepEqual(recovered.saveChecks, [{ requestId, expected }]);
  assert.deepEqual([...recovered.plays, ...recovered.saves, ...recovered.checks], []);
  await host.saved(requestId);
  console.log(
    "Studio matched the shared editor after restart, reopened and recovered Play and Save without replay"
  );
}

async function withDesktop(check: (page: Page, reopen: () => Promise<Page>) => Promise<void>) {
  const browser = await localBrowser.launch({ headless: true });
  try {
    const stagehand = await Stagehand.create({ browser, logging: { level: "off" } });
    try {
      await browser.context.setDomainPolicy({ allowedDomains: ["127.0.0.1"] });
      const page = await browser.context.newPage();
      try {
        await check(page, () => browser.context.newPage());
      } finally {
        await page.close();
      }
    } finally {
      await stagehand.close();
    }
  } finally {
    await browser.close();
  }
}

async function verify(host: Host, trial: Trial) {
  if (trial === "shared-host") {
    await verifyStudioArtifacts(host.origin, buildRoot);
    return withDesktop((page, reopen) => verifySharedHost(host, page, reopen));
  }
  const scenario = trial;
  const proxy = studioProxy({
    CIV7_LOCAL_API_URL: host.origin + "/rpc",
    CIV7_LOCAL_API_TOKEN: host.token,
  });
  const starts: RunAttempt[] = [];
  const deliveries: number[] = [];
  const admissions: RunInGameOperationStatus[] = [];
  let checked: RunInGameOperationStatus | undefined;
  const withdrawals: unknown[] = [];
  let recent: string[] | undefined;
  let issuer: RunAttempt["origin"] | undefined;
  const lookups: RunAttempt[] = [];
  const unexpected: string[] = [];
  const reads: SeedRead[] = [];
  let release: (() => Promise<void>) | undefined;
  const authenticate = proxy.bypass!;
  // Drop fault-case replies. The delayed request survives navigation
  // independently of the browser socket, so reload cannot cancel its later admission.
  proxy.bypass = async (req, res, options) => {
    assert(!req.headers.authorization, "Studio sent a browser credential");
    const result = await authenticate(req, res, options);
    if (result !== undefined || !res) return result;
    const route = req.url;
    // Only fault cases lose replies. Real responses travel through the authenticated proxy.
    if (
      route === startRoute &&
      (scenario === "configured" || (scenario === "accepted" && starts.length === 1))
    )
      return;
    const withdrawing = scenario === "withdraw" && route === "/rpc/runInGame/cancel";
    if (route === startRoute || withdrawing) {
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
      (req.url?.startsWith("/rpc/runInGame/") && req.url !== statusRoute) ||
      req.url === "/rpc/saveDeploy/start" ||
      req.url?.startsWith("/rpc/autoplay/")
    )
      unexpected.push(req.url);
  };
  proxy.configure = (server) => {
    server.on("proxyRes", (res, req) => {
      const start = req.url === startRoute;
      const status = req.url === statusRoute;
      if (res.statusCode !== 200 || (req.url !== "/rpc/operations/current" && !start && !status))
        return;
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.once("end", () => {
        const { json } = JSON.parse(Buffer.concat(chunks).toString());
        if (start) {
          deliveries.push(200);
          admissions.push(json);
          return;
        }
        if (status) {
          checked = json;
          return;
        }
        const { serverInstanceId, serverStartedAt, runInGame } = json;
        issuer = { serverInstanceId, serverStartedAt };
        recent = runInGame.recent.map(({ requestId }: { requestId: string }) => requestId);
      });
    });
    server.on("start", (req) => {
      if (req.url !== startRoute && req.url !== statusRoute && req.url !== seedsRoute) return;
      const requests = req.url === startRoute ? starts : req.url === seedsRoute ? reads : lookups;
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.once("end", () => requests.push(JSON.parse(Buffer.concat(chunks).toString()).json));
    });
  };
  async function exerciseConfigured(page: Page, url: string) {
    await host.arm("accepted", true);
    await page.setViewportSize(1440, 900);
    await page.addInitScript(observePreview);
    await page.goto(url);
    await configureHeartlands(page);
    const watchOff = 'button[aria-label="Watch Civ VII"][aria-pressed="false"]';
    assert.equal(await page.locator(watchOff).count(), 1);
    assert.equal(starts.length, 0);
    await start(page, previous, "The game start was withheld.");
    assert.deepEqual(lookups, []);
    const [invalid] = starts;
    assert(invalid);
    assert.deepEqual(starts, [invalid]);
    assert.deepEqual(deliveries, [200]);
    const refused = await host.counts(invalid.requestId, true);
    const withheld = { admissions: 1, deployments: 1, promotions: 1, setupCalls: 10, hostCalls: 0 };
    assert.deepEqual(refused, { ...withheld, totals: withheld });
    await check(page, true, invalid, "The game start was withheld.");
    const conflict = "Start Position cannot use the selected value (Balanced)";
    await visible(page, previous + ' [role="status"]', conflict, "Setup commands ran.");
    const refusal = checked;
    assert.partialDeepStrictEqual(checked, {
      requestId: invalid.requestId,
      status: "uncertain",
      settled: true,
      setupWrites: "observed",
      host: "withheld",
      setupIssue: { check: "option-choice", parameter: "StartPosition" },
    });
    // Replace the menu so the correction cannot pass by inheriting the first setup's writes.
    await host.arm("accepted", true);
    await page.keyPress("Escape");
    await choose(page, "Start position", "Standard");
    assert.deepEqual(starts, [invalid]);
    await start(page, latest, acknowledged);
    assert.deepEqual(lookups, [invalid]);
    assert.equal(await page.locator(latest + " details").count(), 0);
    const attempt = starts[1];
    assert(attempt);
    assert.deepEqual(deliveries, [200, 200]);
    assert.deepEqual(attempt.origin, issuer);
    checkConfiguredDraft(invalid, attempt);
    const counts = await host.counts(attempt.requestId, true);
    assert.deepEqual(counts, {
      admissions: 1,
      deployments: 1,
      promotions: 1,
      setupCalls: 15,
      hostCalls: 1,
      totals: { admissions: 2, deployments: 2, promotions: 2, setupCalls: 25, hostCalls: 1 },
    });
    await host.checkInstalled(attempt);
    await check(page, false, attempt, acknowledged);
    const sample = latest + " details";
    await visible(page, sample + " summary", "Setup confirmed before Start");
    await page.locator(sample + " > summary").click();
    await visible(
      page,
      sample + " ul",
      "DIFFICULTY_DEITY",
      "GAMESPEED_STANDARD",
      "START_POSITION_STANDARD",
      "LEADER_AUGUSTUS",
      "CIVILIZATION_ROME"
    );
    await visible(page, sample, "10 players", "-1486618096", "-1486618097");
    const confirmation = checked;
    assertAcknowledged(confirmation, attempt.requestId);
    assert.partialDeepStrictEqual(checked, {
      preHostSetup: {
        mapSize: "MAPSIZE_LARGE",
        playerCount: 10,
        mapSeed: -1486618096,
        gameSeed: -1486618097,
        choices: [
          { parameter: "Difficulty", value: "DIFFICULTY_DEITY" },
          { parameter: "GameSpeeds", value: "GAMESPEED_STANDARD" },
          { parameter: "StartPosition", value: "START_POSITION_STANDARD" },
          { parameter: "PlayerLeader", playerId: 0, value: "LEADER_AUGUSTUS" },
          { parameter: "PlayerCivilization", playerId: 0, value: "CIVILIZATION_ROME" },
        ],
      },
    });
    assert.deepEqual(starts, [invalid, attempt]);
    assert.deepEqual(lookups, [invalid, attempt]);
    assert.equal(await page.locator(watchOff).count(), 1);
    assert.equal(
      await page.evaluate(() => "previewRequested" in document.documentElement.dataset),
      false,
      "Play required or triggered a browser preview"
    );
    // Recover each exact attempt after reload without adopting its settings or replaying it.
    await page.reload();
    await openBar(page, "-1486618097", "-1486618096");
    await check(page, true, invalid, conflict);
    assert.deepEqual(checked, refusal);
    await visible(page, previous, "Differs from the current draft.");
    assert.equal(await page.locator(previous + " details").count(), 0);
    await check(page, false, attempt, acknowledged);
    assert.deepEqual(checked, confirmation);
    await visible(page, latest, "Matches the current draft.", "Setup confirmed before Start");
    assert.deepEqual(lookups, [invalid, attempt, invalid, attempt]);
    assert.deepEqual(starts, [invalid, attempt]);
    assert.deepEqual(await host.counts(attempt.requestId, false), counts);
    assert.deepEqual(unexpected, []);
    assert.deepEqual(reads, []);
    console.log(
      "Studio: one unsaved Large Heartlands draft reached the simulated main menu with ten players and all overrides."
    );
  }

  async function exercise(page: Page, url: string) {
    if (scenario === "configured") return exerciseConfigured(page, url);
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
    if (fresh) {
      await page.addInitScript(observePreview);
      await page.addInitScript(observeSeedReads);
    }
    await page.goto(url);
    assert(await page.waitForSelector('button[aria-label="Game setup"]', { timeout: 30000 }));
    await edit(page, "123");
    if (fresh) await previewDraft(page, "123", "-456", STANDARD_RECIPE_CONFIG, 16);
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
    if (fresh) {
      assert.deepEqual(await host.counts(a.requestId, true), { ...sent, totals: sent });
      await host.checkInstalled(a);
      await host.transition("turn");
      await page.getByRole("button", { name: "Watch Civ VII", exact: true }).click();
      await visible(page, trigger, "Turn 1");
      await page.locator(trigger).click();
      await visible(page, panel, "Map unverified");
      await visible(page, previous, lostReply);
      assert.equal(await page.locator(playButton).count(), 0);
      assert.deepEqual(await host.counts(a.requestId, true), { ...sent, totals: sent });
      await page.getByRole("button", { name: "Check original attempt", exact: true }).click();
      assert(
        await page.waitForFunction(
          (selector) => Boolean(document.querySelector(selector)),
          panel + " details:not([open]) " + previous,
          { timeout: 15000 }
        )
      );
      await visible(page, editing, "Keep editing", "main menu");
      assert.doesNotMatch(await page.locator(panel).innerText(), /may have started|Retry/i);
      assert.doesNotMatch(
        await page.evaluate(
          (selector) => document.querySelector(selector)?.getAttribute("aria-label") ?? "",
          trigger
        ),
        /may have started|uncertain/i
      );
      await inspectAttempt(page, previous, a, lostHost);
      assert.deepEqual(lookups, [a]);
      await page.keyPress("Escape");
    }
    const revised = scenario === "accepted" ? "654" : "-456";
    await edit(page, "789", revised);
    const expectedConfig = structuredClone(a.canonicalConfig);
    if (fresh) {
      assert.deepEqual(a.canonicalConfig.config, STANDARD_RECIPE_CONFIG);
      await editPlates(page, 8, 9);
      // Only the mantle mesh changes. Its two cells per plate predict 16 then 18 sites.
      const mantle = structuredClone(STANDARD_RECIPE_CONFIG)["foundation-mantle"];
      mantle.mesh.computeMesh.config.plateCount = 9;
      expectedConfig.config["foundation-mantle"] = mantle;
      await previewDraft(page, "789", revised, expectedConfig.config, 18);
      await page.locator(trigger).click();
      await visible(page, editing, "Draft changed", "main menu");
      assert.equal(await page.locator(playButton).count(), 0);
      await checkReportedSeeds(page, host, reads, a.origin.serverInstanceId);
      await host.transition("leave");
      await visible(page, previous, lostHost);
      await visible(page, editing, "Check Civ before starting", "Map seed 654", "Game seed 789");
      await visible(page, panel, "Game observation unavailable.");
      assert.doesNotMatch(await page.locator(panel).innerText(), /Turn \d+|main menu|Retry/i);
      assert.deepEqual(starts, [a]);
      console.log(
        "The turn kept the map unverified through preview B. Losing the turn restored the warning."
      );
    }
    await page.reload();
    await openBar(page, "789", revised);
    await inspectAttempt(page, previous, a, "Differs from the current draft.");
    // Tab history can render before the selected daemon's authenticated hello.
    assert(await page.waitForSelector(playButton, { timeout: 15000 }));
    assert.equal(await page.locator(playButton + ":disabled").count(), 1);
    if (scenario === "withdraw") {
      assert(release);
      await check(page, true, a, "No matching Run in Game receipt");
      assert.equal(await page.locator(playButton + ":disabled").count(), 1);
      assert.deepEqual(withdrawals, []);
      await page.getByRole("button", { name: "Withdraw pending request", exact: true }).click();
      await visible(page, previous, "Run in Game status unknown");
      assert.deepEqual(withdrawals, [{ ...a, condition: "only-if-unadmitted" }]);
      assert.equal(await page.locator(playButton + ":disabled").count(), 1);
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
      const failed = "No setup commands ran. The game start was withheld.";
      await check(page, false, b, failed);
      const disabled = "Check that Civ VII Controller is enabled in Additional Content > Add-ons.";
      await visible(page, latest, "Start failed.", disabled);
      await page.keyPress("Escape");
      await edit(page, "321");
      await host.advance();
      recent = undefined;
      await page.reload();
      await openBar(page, "321");
      await check(page, false, b, failed);
      await visible(page, latest, disabled);
      assert.deepEqual(recent, []);
      assert.equal(await page.locator(playButton + ":disabled").count(), 1);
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
      assert.equal(await page.locator(playButton + ":disabled").count(), 1);
      assert.deepEqual(await host.counts(a.requestId, false), { ...zero, totals: zero });
      await release();
    }
    assert.deepEqual(await host.counts(a.requestId, true), { ...sent, totals: sent });
    await host.checkInstalled(a);
    await check(page, true, a, lostHost);
    const originalReceipt = checked;
    assert.partialDeepStrictEqual(originalReceipt, {
      requestId: a.requestId,
      status: "uncertain",
      settled: true,
      setupWrites: "observed",
      host: "unknown",
    });
    await host.arm(scenario, fresh);
    if (scenario === "accepted") {
      await page.keyPress("Escape");
      // Same document, seeds and players. Only the recipe changes after preview.
      await editPlates(page, 9, 8);
      await previewDraft(page, "789", revised, STANDARD_RECIPE_CONFIG, 16);
      await openBar(page, "789", revised);
      assert.doesNotMatch(await page.locator(editing).innerText(), /Draft changed since preview/);
      await page.keyPress("Escape");
      await editPlates(page, 8, 9);
      await openBar(page, "789", revised);
      assert.match(
        await page.locator(editing).innerText(),
        /Draft changed since preview\. Play uses your edits\./
      );
    }
    await inspectAttempt(page, previous, a, lostHost);
    assert.deepEqual(await host.counts(a.requestId, false), { ...sent, totals: sent });
    assert.deepEqual(starts, [a]);
    assert.equal(admissions.length, 0);
    await start(page, latest, fresh ? acknowledged : lostReply);
    if (fresh) {
      const last = await page.evaluate(() => document.documentElement.dataset.preview);
      assert(last, "Start triggered another preview");
      assert.equal(JSON.parse(last).sites, 16);
    }
    assert.equal(starts.length, 2);
    const b = starts[1]!;
    assert.notEqual(b.requestId, a.requestId);
    assert.deepEqual(b, {
      ...a,
      canonicalConfig: expectedConfig,
      origin: issuer,
      seed: Number(revised),
      gameSeed: 789,
      requestId: b.requestId,
    });
    assert.deepEqual(deliveries, [200, 200]);
    await visible(page, latest, "Matches the current draft.");
    // Extra capacity is legal. Only the six selected seats may participate.
    const refused = scenario === "unready";
    // Both retained menus change only the game seed. A roster change at the guard withholds Host.
    const effects = refused
      ? { ...zero, admissions: 1 }
      : fresh
        ? sent
        : { ...sent, setupCalls: 2, hostCalls: scenario === "roster-drift" ? 0 : 1 };
    const totals = {
      admissions: 2,
      deployments: 1 + effects.deployments,
      promotions: 1 + effects.promotions,
      setupCalls: sent.setupCalls + effects.setupCalls,
      hostCalls: sent.hostCalls + effects.hostCalls,
    };
    assert.deepEqual(await host.counts(b.requestId, true), { ...effects, totals });
    await host.checkInstalled(refused ? a : b);
    const priorChecks = fresh || scenario === "unready" ? [a, a] : [a];
    if (fresh) {
      assert.equal(admissions.length, 1);
      const [admission] = admissions;
      assert(admission?.diagnosticsId);
      // Admission describes initial exposure. It cannot predict the host outcome.
      assert.deepEqual(admission, {
        requestId: b.requestId,
        diagnosticsId: admission.diagnosticsId,
        status: "running",
        phase: "admitting-config",
        setupWrites: "none",
        host: "withheld",
        canCancel: true,
        recoveryActions: [],
      });
      await inspectAttempt(page, latest, b, acknowledged);
      await inspectAttempt(page, previous, a, lostHost);
      assert.deepEqual(lookups, priorChecks);
      await check(page, false, b, acknowledged);
      assertAcknowledged(checked, b.requestId);
      assert.equal(checked?.diagnosticsId, admission.diagnosticsId);
      priorChecks.push(b);
      assert.deepEqual(lookups, priorChecks);
    }
    const latestReceipt = checked;
    await page.keyPress("Escape");
    await edit(page, "321", revised);
    if (fresh) {
      // Same URL, different daemon. The third draft and both receipts must survive
      // while the authority to offer another Start disappears.
      await openBar(page, "321", revised);
      assert(await page.waitForSelector(playButton + ":enabled", { timeout: 15000 }));
      await host.transition("ordinary");
      await visible(
        page,
        editing,
        "This Studio connection does not offer Play.",
        "Game seed 321",
        "Map seed 654"
      );
      assert(issuer && issuer.serverInstanceId !== b.origin.serverInstanceId);
      assert.equal(await page.locator(playButton).count(), 0);
      await inspectAttempt(page, latest, b, acknowledged);
      assert.deepEqual(starts, [a, b]);
    }
    await page.reload();
    await openBar(page, "321", revised);
    if (fresh) await inspectAttempt(page, latest, b, "Check this attempt for its outcome.");
    await check(page, true, a, lostHost);
    if (fresh) assert.deepEqual(checked, originalReceipt);
    await check(
      page,
      false,
      b,
      {
        accepted: acknowledged,
        "roster-drift": "Setup commands ran. The game start was withheld.",
        unready: "No setup commands ran. The game start was withheld.",
        "spare-capacity": acknowledged,
      }[scenario]
    );
    await inspectAttempt(page, previous, a, lostHost);
    await inspectAttempt(page, latest, b, "Differs from the current draft.");
    await visible(page, editing, "Game seed 321");
    if (fresh) {
      assert.deepEqual(checked, latestReceipt);
      await visible(page, editing, "This Studio connection does not offer Play.");
      assert.equal(await page.locator(playButton).count(), 0);
      console.log("Ordinary daemon recovered both Starts and kept draft 321 without a new Start.");
    }
    assert.deepEqual(lookups, [...priorChecks, a, b]);
    assert.equal(reads.length, fresh ? 3 : 0);
    assert.deepEqual(starts, [a, b]);
    assert.deepEqual(unexpected, []);
    assert.deepEqual(await host.counts(a.requestId, false), { ...sent, totals });
    await host.checkInstalled(refused ? a : b);
    console.log("Studio recovered both attempts and kept editing 321", scenario, totals);
  }

  const vite = await preview({
    configFile: false,
    envFile: false,
    mode: "authoring",
    logLevel: "error",
    plugins: [studioHost(proxy)],
    build: { outDir: buildRoot },
    preview: { host: "127.0.0.1", port: 0, strictPort: true, open: false, cors: false },
  });
  try {
    const address = vite.httpServer.address();
    assert(address && typeof address !== "string");
    assert.equal(address.address, "127.0.0.1");
    assert(address.port > 0 && address.port !== 5173);
    await withDesktop((page) => exercise(page, "http://127.0.0.1:" + address.port));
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
  if (scenario === "shared-host") args.push("--shared-host", buildRoot);
  if (scenario === "configured") args.push("--configured");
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
  let exitCode: number | null;
  try {
    const { origin } = await read();
    assert.equal(new URL(origin).hostname, "127.0.0.1");
    assert.equal(new URL(origin).origin, origin);
    await verify(
      {
        origin,
        token,
        async transition(phase) {
          fixture.stdin.write(JSON.stringify({ phase }) + "\n");
          assert.deepEqual(await read(), { phase });
        },
        async saved(requestId) {
          fixture.stdin.write(JSON.stringify({ phase: "saved", requestId }) + "\n");
          assert.deepEqual(await read(), { phase: "saved", requestId });
        },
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
      exitCode = await bounded(exit, "Studio Run fixture did not shut down.");
    } finally {
      if (fixture.exitCode === null) fixture.kill("SIGTERM");
    }
  }
  // A partial trial also fails its trace count. Keep the original browser failure visible.
  assert.equal(exitCode, 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  assert.equal(process.env.CIV7_LOCAL_API_TOKEN, undefined);
  for (const scenario of [
    "shared-host",
    "configured",
    "withdraw",
    "accepted",
    "spare-capacity",
    "roster-drift",
    "unready",
    "socket-loss",
  ] as const)
    await main(scenario);
}
