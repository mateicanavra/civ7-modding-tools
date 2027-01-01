import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { localBrowser, type Page, Stagehand } from "@browserbasehq/stagehand";
import { preview } from "vite";
import { studioHost, studioProxy } from "../../src/proxy.ts";

interface SharedSession {
  origin: string;
  token: string;
  checkpoint(
    phase: "deploying" | "saved" | "reviewed" | "active",
    requestId?: string
  ): Promise<string | undefined>;
}

async function visibleReceipt(page: Page, phase: "Deploying" | "Saved") {
  const chip = `button[aria-label*="Save/Deploy: ${phase}"]`;
  assert(await page.waitForSelector(chip, { timeout: 30000 }));
  // Dismissing the name dialog leaves the admitted Save running.
  if (phase === "Deploying") {
    await page.keyPress("Escape");
    assert(
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'), undefined, {
        timeout: 5000,
      })
    );
  }
  assert.equal(await page.locator(chip + '[aria-label*="studio-save-deploy-"]').count(), 0);
  await page.locator(chip).click();
  const panel = page.locator('[aria-label="Expanded game status"]');
  assert(
    await page.waitForSelector('[aria-label="Expanded game status"] details > summary', {
      timeout: 5000,
    })
  );
  assert.doesNotMatch(await panel.innerText(), /studio-save-deploy-/);
  await panel.locator("details > summary").click();
  const text = await panel.innerText();
  assert.match(text, new RegExp(`Save & Deploy\\s*${phase}\\b`, "i"));
  const id = text.match(/Save & Deploy · (studio-save-deploy-[a-z0-9-]+)/i)?.[1];
  assert(id, "Missing Save request in History and diagnostics");
  await page.keyPress("Escape");
  return id;
}

async function reviewStart(page: Page, message: string) {
  assert(
    await page.waitForSelector('button[aria-label="Review autoplay start"]:enabled', {
      timeout: 15000,
    })
  );
  await page.getByRole("button", { name: "Review autoplay start", exact: true }).click();
  assert(
    await page.waitForFunction(
      (expected: string) => {
        const dialog = document.querySelector('[aria-label="Expanded game status"]');
        const status = dialog?.querySelector('[role="status"]');
        return Boolean(status?.getClientRects().length && status.textContent?.includes(expected));
      },
      message,
      { timeout: 15000, polling: 100 }
    ),
    `Missing autoplay review: ${message}`
  );
}

// Observe the original bytes alongside Vite's proxy pipe. Never replace an RPC response.
function capture(message: IncomingMessage, bodies: string[]) {
  const chunks: Buffer[] = [];
  message.on("data", (chunk: Buffer) => chunks.push(chunk));
  message.once("end", () => bodies.push(Buffer.concat(chunks).toString("utf8")));
}

async function readyConfig(page: Page, expected?: string) {
  return page.waitForFunction(
    (name: string | null) => {
      const trigger = document.querySelector('button[aria-label^="Open map: "]');
      const selected = trigger?.textContent?.trim();
      const save = Array.from(document.querySelectorAll<HTMLButtonElement>("button:enabled")).find(
        (button) => button.textContent?.trim() === "Save & Deploy"
      );
      if (
        !trigger?.getClientRects().length ||
        !save?.getClientRects().length ||
        document.querySelector('[role="dialog"]')
      )
        return null;
      return name === null || selected === name ? selected : null;
    },
    expected ?? null,
    { timeout: 15000, polling: 100 }
  );
}

/** Run the production editor through the same loopback proxy as development. */
async function verifyStudio({ origin, token, checkpoint }: SharedSession) {
  assert.equal(new URL(origin).origin, origin);
  const proxy = studioProxy({ CIV7_LOCAL_API_URL: origin + "/rpc", CIV7_LOCAL_API_TOKEN: token });
  let writes = 0;
  let live = 0;
  const autoplay: string[] = [];
  const starts: string[] = [];
  const lookups: string[] = [];
  const snapshots: string[] = [];
  let ready!: () => void;
  const recovered = new Promise<void>((resolve) => {
    ready = resolve;
  });
  let checking!: () => void;
  const lookupRequested = new Promise<void>((resolve) => {
    checking = resolve;
  });
  let release!: () => void;
  const allowLookup = new Promise<void>((resolve) => {
    release = resolve;
  });
  const authenticate = proxy.bypass!;
  proxy.bypass = async (request, response, options) => {
    const result = await authenticate(request, response, options);
    if (result === undefined && request.url === "/rpc/saveDeploy/status") {
      checking();
      await allowLookup;
    }
    return result;
  };
  proxy.configure = (server) => {
    server.on("start", (request) => {
      if (request.url === "/rpc/saveDeploy/start") {
        writes++;
        capture(request, starts);
      }
      if (request.url === "/rpc/saveDeploy/status") capture(request, lookups);
      if (request.url === "/rpc/studio/liveWatch") live++;
      if (request.url?.startsWith("/rpc/autoplay/")) autoplay.push(request.url);
    });
    server.on("proxyRes", (response, request) => {
      if (request.url === "/rpc/operations/current" && response.statusCode === 200) {
        capture(response, snapshots);
        response.once("end", ready);
      }
    });
  };
  const host = await preview({
    configFile: false,
    envFile: false,
    appType: "mpa",
    plugins: [studioHost(proxy)],
    build: { outDir: fileURLToPath(new URL("../../dist", import.meta.url)) },
    preview: {
      host: "127.0.0.1",
      port: 0,
      open: false,
      cors: false,
    },
  });
  try {
    const address = host.httpServer.address();
    assert(address && typeof address !== "string");
    const browser = await localBrowser.launch({ headless: true });
    try {
      const stagehand = await Stagehand.create({ browser, logging: { level: "off" } });
      try {
        await browser.context.setDomainPolicy({ allowedDomains: ["127.0.0.1"] });
        const page = await browser.context.newPage();
        try {
          await page.setViewportSize(1440, 1000);
          const editor = "http://127.0.0.1:" + address.port;
          await page.goto(editor);
          await bounded(recovered, "Studio did not receive its initial operation snapshot.");
          const { serverInstanceId, serverStartedAt } = JSON.parse(snapshots[0]!).json;
          assert(serverInstanceId && serverStartedAt);
          const issuer = { serverInstanceId, serverStartedAt };
          const name = "River Trial";
          const original = await readyConfig(page);
          assert(original && original !== name, "Expected the original draft name");
          // The built editor has an authenticated daemon but no draft launch control.
          await page.locator('button[aria-label*="Click to expand game status"]').click();
          const panel = page.locator('[aria-label="Expanded game status"]');
          assert(
            await page.waitForSelector('[aria-label="Expanded game status"]', { timeout: 5000 })
          );
          assert.match(await panel.innerText(), /Run in Game\s*Unavailable/i);
          assert.equal(await page.getByRole("button", { name: "Play", exact: true }).count(), 0);
          await page.keyPress("Escape");
          await page.getByRole("button", { name: "Save & Deploy", exact: true }).click();
          assert(await page.waitForSelector('[role="menuitem"]', { timeout: 5000 }));
          assert.equal(
            await page.getByRole("menuitem", { name: "Save & Deploy", exact: true }).count(),
            0
          );
          const create = page.getByRole("menuitem", { name: "Save & Deploy As…", exact: true });
          assert.equal(await create.count(), 1, "Missing Save & Deploy As menu item");
          await create.click();
          assert(await page.waitForSelector('[role="dialog"] input', { timeout: 5000 }));
          const nameSelector = await page.evaluate(() => {
            const label = Array.from(
              document.querySelectorAll<HTMLLabelElement>('[role="dialog"] label')
            ).find((element) => element.textContent?.trim() === "Name");
            return label?.control ? "#" + CSS.escape(label.control.id) : null;
          });
          assert(nameSelector, "Save Config has no input labeled Name");
          const field = page.locator(nameSelector);
          assert.equal(await field.inputValue(), "");
          assert.equal(await page.locator('[role="dialog"] button:disabled').count(), 1);
          assert.equal(writes, 0);
          await field.fill(name);
          assert.equal(await field.inputValue(), name);
          const confirm = page.getByRole("button", { name: "Save", exact: true });
          assert.equal(await confirm.count(), 1, "Missing Save confirmation button");
          await confirm.click();
          const requestId = await visibleReceipt(page, "Deploying");
          assert.equal(writes, 1);
          const submission = JSON.parse(starts[0]!).json;
          assert.equal(submission.requestId, requestId);
          assert.deepEqual(submission.origin, issuer);
          assert.equal(submission.intent, "create");
          assert(!("startingCopy" in submission));
          assert.equal(submission.canonicalConfig.id, "river-trial");
          assert.equal(submission.canonicalConfig.name, name);
          // Reopen without an opener. History is shared, the submitting tab's
          // recovery key and authority to adopt the saved baseline are not.
          const another = await browser.context.newPage();
          try {
            await another.setViewportSize(1440, 1000);
            await another.goto(editor);
            assert.equal(await visibleReceipt(another, "Deploying"), requestId);
            assert.equal(await another.evaluate(() => window.opener === null), true);
            assert.equal(
              await another.evaluate(() => sessionStorage.getItem("mapgen-studio.save-deploy.v1")),
              null
            );
            assert.equal(await another.locator('[aria-label="Previous Save"]').count(), 0);
            const shared = JSON.parse(snapshots.at(-1)!).json;
            assert.equal(shared.serverInstanceId, issuer.serverInstanceId);
            assert.equal(shared.serverStartedAt, issuer.serverStartedAt);
            assert.equal(shared.saveDeploy.active.requestId, requestId);
            assert.equal(shared.saveDeploy.active.phase, "deploying");
            assert(!snapshots.some((snapshot) => snapshot.includes(token)));
          } finally {
            await another.close();
          }
          assert.deepEqual(
            await page.evaluate(() =>
              JSON.parse(sessionStorage.getItem("mapgen-studio.save-deploy.v1") ?? "null")
            ),
            submission
          );
          assert.equal(writes, 1);
          // The original daemon closes its stream before the producer finishes.
          // The mounted editor must verify its draft against the replacement daemon.
          assert.equal(await checkpoint("deploying", requestId), requestId);
          await bounded(lookupRequested, "Studio did not check the pending Save after reconnect.");
          const replacement = JSON.parse(snapshots.at(-1)!).json;
          assert(replacement.serverInstanceId && replacement.serverInstanceId !== serverInstanceId);
          assert(
            replacement.saveDeploy.recent.some(
              (row: { requestId: string; status: string }) =>
                row.requestId === requestId && row.status === "complete"
            )
          );
          assert.equal(
            await page.evaluate(() => {
              const trigger = document.querySelector('button[aria-label^="Open map: "]');
              return trigger?.getClientRects().length ? trigger.textContent?.trim() : null;
            }),
            original,
            "Adopted the new name from current alone"
          );
          assert.equal(
            await page.evaluate(() =>
              Boolean(document.querySelector('button[aria-label*="Save/Deploy: Saved"]'))
            ),
            false,
            "Reported Saved before confirming the original submission"
          );
          release();
          assert.equal(await visibleReceipt(page, "Saved"), requestId);
          assert.deepEqual(
            lookups.map((body) => JSON.parse(body).json),
            [
              {
                requestId,
                expected: {
                  intent: "create",
                  canonicalConfig: submission.canonicalConfig,
                  origin: issuer,
                },
              },
            ]
          );
          assert.equal(
            await readyConfig(page, name),
            name,
            "Studio did not adopt the saved config and re-enable Save"
          );
          await page.getByRole("button", { name: "Save & Deploy", exact: true }).click();
          assert(await page.waitForSelector('[role="menuitem"]', { timeout: 5000 }));
          assert.equal(
            await page.getByRole("menuitem", { name: "Save & Deploy", exact: true }).count(),
            1
          );
          await page.keyPress("Escape");
          await checkpoint("saved");
          assert.equal(writes, 1, "Studio repeated the Save");
          assert.equal(live, 0, "Save opened a live game subscription");

          const connect = page.getByRole("button", { name: "Watch Civ VII", exact: true });
          await connect.click();
          await reviewStart(page, "No previous start was found for this game.");
          assert.deepEqual(autoplay, ["/rpc/autoplay/startReceipt"]);
          await checkpoint("reviewed");
          await page.getByRole("button", { name: "Start new autoplay", exact: true }).click();
          const stop = 'button[aria-label="Stop Civ7 autoplay"]:enabled';
          assert(await page.waitForSelector(stop, { timeout: 15000 }));

          // Discard the Start response. A fresh subscription must observe active autoplay
          // while controllerPeer has no turn action panel.
          await page.getByRole("button", { name: "Stop watching Civ VII", exact: true }).click();
          assert(
            await page.waitForSelector('button[aria-label*="Live: Live idle"]', { timeout: 15000 })
          );
          await connect.click();
          assert(await page.waitForSelector(stop, { timeout: 15000 }));
          assert(live >= 2);
          const startId = await checkpoint("active");
          assert(startId, "CLI did not return the Studio Start receipt");
          await reviewStart(page, `Previous start ${startId} was confirmed (sent).`);
          assert.deepEqual(autoplay, [
            "/rpc/autoplay/startReceipt",
            "/rpc/autoplay/start",
            "/rpc/autoplay/startReceipt",
          ]);
          assert.equal(writes, 1);
          return { requestId, startId };
        } finally {
          release();
          await page.close();
        }
      } finally {
        await stagehand.close();
      }
    } finally {
      await browser.close();
    }
  } finally {
    if ("closeAllConnections" in host.httpServer) host.httpServer.closeAllConnections();
    await host.close();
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

async function main() {
  const token = randomUUID();
  const fixture = spawn(
    "bun",
    ["--no-env-file", "apps/civ7-daemon/test/runtime/browser-session.ts"],
    {
      cwd: fileURLToPath(new URL("../../../../", import.meta.url)),
      env: { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, CIV7_LOCAL_API_TOKEN: token },
      stdio: ["pipe", "pipe", "inherit"],
    }
  );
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
  let result: { requestId: string; startId: string };
  let exitCode: number | null;
  try {
    const { origin } = await read();
    assert.equal(typeof origin, "string");
    result = await verifyStudio({
      origin,
      token,
      async checkpoint(phase, requestId) {
        fixture.stdin.write(JSON.stringify({ phase, requestId }) + "\n");
        const receipt = await read();
        assert.equal(receipt.phase, phase);
        return receipt.requestId;
      },
    });
  } finally {
    fixture.stdin.end();
    try {
      exitCode = await bounded(exit, "Fixture did not shut down.", 30000);
    } finally {
      if (fixture.exitCode === null) fixture.kill("SIGTERM");
    }
  }
  assert.equal(exitCode, 0, "CLI terminal verification or fixture cleanup failed");
  console.log(
    "Studio and CLI confirmed one named Save across restart and one autoplay Start/Stop",
    result
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
