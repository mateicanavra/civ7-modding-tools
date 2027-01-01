import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { localBrowser, type Page, Stagehand } from "@browserbasehq/stagehand";
import { preview } from "vite";
import type { BrowserRunEvent, BrowserRunRequest } from "@/browser-runner/protocol";
import { studioHost, studioProxy } from "../proxy.ts";

// Never borrow the dev server: its /rpc proxy can reach a running game.
async function inspect(
  directory: string,
  check: (origin: string) => Promise<void>,
  host: "static" | "unavailable" = "static"
) {
  const server = await preview({
    configFile: false,
    envFile: false,
    appType: "mpa",
    // The real proxy rejects the empty credential locally before forwarding.
    plugins: host === "unavailable" ? [studioHost(studioProxy({}))] : [],
    build: { outDir: resolve(directory) },
    preview: { host: "127.0.0.1", port: 0, open: false },
  });
  try {
    const address = server.httpServer.address();
    assert(address && typeof address !== "string");
    // The missing-route probe below is a GET. The Local API client sends POSTs.
    const rpcPosts: string[] = [];
    server.httpServer.on("request", (req) => {
      if (req.method === "POST" && req.url?.startsWith("/rpc/")) rpcPosts.push(req.url);
    });
    await check(`http://127.0.0.1:${address.port}`);
    if (host === "static") {
      assert.deepEqual(rpcPosts, [], "The static preview tried to contact a daemon");
    } else {
      assert.deepEqual([...new Set(rpcPosts)].sort(), [
        "/rpc/control/savedConfigs",
        "/rpc/control/setupCatalog",
        "/rpc/studio/eventsWatch",
      ]);
    }
  } finally {
    await server.close();
  }
}

async function checkGameBar(page: Page) {
  const chip = 'button[aria-label*="expand game status"]';
  assert(await page.waitForSelector(chip, { timeout: 15000 }));
  await page.locator(chip).click();
  const panel = '[role="dialog"][aria-label="Expanded game status"]';
  assert(await page.waitForSelector(panel, { timeout: 5000 }));
  const disclosure = page.locator(panel + " details > summary");
  if (await disclosure.count()) {
    assert.doesNotMatch(await page.locator(panel).innerText(), /Diagnostics:|run-sent|save-new/);
    await disclosure.click();
  }
  const status = await page.evaluate((selector) => {
    const dialog = document.querySelector<HTMLElement>(selector);
    const actions = Array.from(document.querySelectorAll("button"), (button) => [
      button.textContent?.trim(),
      button.getAttribute("aria-label"),
      button.title,
    ]).flat();
    return {
      panel: dialog?.innerText ?? "",
      canCopy: Boolean(
        dialog?.querySelector('button[aria-label="Copy Run in Game diagnostics"]:enabled')
      ),
      launch: actions.find((label) =>
        /^(?:Play|Run in Game|Run Current|Retry Run)(?:\n|$)|Launches the current config/i.test(
          label ?? ""
        )
      ),
    };
  }, panel);
  assert.equal(status.launch, undefined, "Unexpected Run in Game action");
  assert.match(status.panel, /Run in Game\s*Unavailable/i);
  await page.keyPress("Escape");
  return status;
}

async function checkStory(page: Page) {
  await inspect("../../packages/mapgen-studio-ui/dist/storybook", async (origin) => {
    await page.goto(`${origin}/iframe.html?id=primitives-switch--with-label&viewMode=story`);
    const toggle = page.getByRole("switch", { name: "Show grid", exact: true });
    assert(await page.waitForSelector('[role="switch"]', { timeout: 15000 }));
    assert.equal(await toggle.count(), 1);
    for (const checked of [true, false]) {
      assert.equal(await toggle.isChecked(), checked);
      await toggle.click();
      assert.equal(await toggle.isChecked(), !checked);
    }
    console.log("Storybook: Show grid toggled and restored");
    await page.goto(`${origin}/iframe.html?id=panels-gameconsole--live-ready&viewMode=story`);
    assert(
      await page.waitForSelector('button[aria-label="Stop watching Civ VII"]', {
        timeout: 15000,
      })
    );
    await checkGameBar(page);
    console.log("Storybook: connected Game bar shows Run in Game as unavailable");

    await page.goto(`${origin}/iframe.html?id=panels-gameconsole--uncertain-run&viewMode=story`);
    const { panel, canCopy } = await checkGameBar(page);
    assert.match(panel, /Turn 42/);
    assert.match(panel, /Run outcome uncertain/);
    assert.match(panel, /Draft edited/i);
    assert.match(panel, /run-sent/);
    assert.match(panel, /Diagnostics: details-sent/);
    assert.equal(canCopy, true);
    assert.match(panel, /Saved/);
    assert.match(panel, /Save & Deploy · save-new/);
    assert.doesNotMatch(panel, /\bComplete\b|Retry Run|Run Current/i);
    console.log("Storybook: uncertain Run retains diagnostics alongside a separate Save");
  });
}

async function checkRiverDensity(page: Page) {
  const workers = readdirSync("dist/assets").filter((file) =>
    /^pipeline\.worker-.+\.js$/.test(file)
  );
  assert.equal(workers.length, 1);
  const request = JSON.parse(
    execFileSync("bun", ["--no-env-file", "test/acceptance/river-fixture.ts"], {
      encoding: "utf8",
      env: { ...process.env, MAPGEN_STUDIO_TEST_MAP_SIZE: "MAPSIZE_TINY" },
    })
  ) as Extract<BrowserRunRequest, { type: "run.start" }>;
  const layers = ["hydrology.hydrography.riverClass", "map.rivers.projectedRiverMask"];
  const grids: Record<string, number[]>[] = [];
  for (const density of ["normal", "dense", "normal"]) {
    const result = await page.evaluate(
      async ({ url, request, density, layers }) => {
        const worker = new Worker(url, { type: "module" });
        const fields: Record<string, number[]> = {};
        try {
          const config = request.canonicalConfig.config as {
            "hydrology-hydrography": { knobs: { riverDensity: string } };
          };
          config["hydrology-hydrography"].knobs.riverDensity = density;
          return await new Promise<Record<string, number[]>>((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error("Preview timed out")), 90000);
            worker.onerror = (error) => reject(new Error(error.message));
            worker.onmessage = ({ data }: MessageEvent<BrowserRunEvent>) => {
              if (data.runToken !== request.runToken || data.generation !== request.generation)
                return;
              if (data.type === "run.error") reject(new Error(data.message));
              if (
                data.type === "viz.layer.upsert" &&
                data.layer.kind === "grid" &&
                layers.includes(data.layer.dataTypeKey)
              ) {
                fields[data.layer.dataTypeKey] = Array.from(
                  new Uint8Array(data.layer.field.data.buffer)
                );
              }
              if (data.type === "run.finished") {
                clearTimeout(timeout);
                if (data.evidence?.source !== "headless")
                  reject(new Error("Missing headless evidence"));
                else resolve(fields);
              }
            };
            worker.postMessage(request);
          });
        } finally {
          worker.terminate();
        }
      },
      {
        url: "/assets/" + workers[0],
        request: { ...request, generation: grids.length + 1 },
        density,
        layers,
      }
    );
    grids.push(result);
  }
  for (const layer of layers) {
    const original = grids[0]![layer]!;
    const dense = grids[1]![layer]!;
    assert.equal(original.length, 60 * 38, layer);
    assert.equal(dense.length, original.length, layer);
    assert.deepEqual(grids[2]![layer], original, layer + " did not restore");
    const changes = original.filter((cell, index) => cell !== dense[index]).length;
    assert(changes > 0, layer + " did not respond to river density");
    console.log(`Preview: ${layer} changed ${changes} cells and restored exactly`);
  }
}

// A clear center before a click does not prove that a moving notification will
// leave it clear. Observe the real hit targets until the last notification leaves.
async function runDuringExportFeedback(page: Page) {
  await page.evaluate(() => {
    const run = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Run current map generation"]'
    );
    if (!run) throw new Error("Missing Run button");
    const probe = document.documentElement.dataset;
    const notifications = () =>
      Array.from(document.querySelectorAll<HTMLElement>("[data-sonner-toast]")).filter((item) =>
        item.textContent?.includes("Config exported")
      );
    const center = (el: Element) => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    };
    const frontVisible = (messages: HTMLElement[]) => {
      const front = messages.find((item) => item.dataset.front === "true");
      if (!front?.closest('[aria-live="polite"]') || !front.getClientRects().length) return false;
      const style = getComputedStyle(front);
      return style.visibility === "visible" && Number(style.opacity) > 0;
    };
    let peak = 0;
    const sample = () => {
      const messages = notifications();
      peak = Math.max(peak, messages.length);
      // Sonner mounts the newest toast at zero opacity. Wait for visible
      // feedback before Run, but sample interception throughout the transition.
      probe.exportsReady = String(messages.length === 3 && frontVisible(messages));
      if (messages.length) {
        if (center(run)?.closest("[data-sonner-toast]")) probe.runCovered = "true";
        if (messages.some((item) => item.contains(center(item)))) probe.exportIntercepted = "true";
      } else if (peak > 0) {
        probe.exportsCleared = String(peak);
        return;
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    const observe = (event: Event) => {
      if (event.isTrusted && run.contains(center(run)) && frontVisible(notifications()))
        probe[event.type] = "trusted";
    };
    run.addEventListener("pointerdown", observe, { once: true });
    run.addEventListener("click", observe, { once: true });
  });
  for (const count of [1, 2, 3]) {
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: "Export…", exact: true }).click();
    assert(
      await page.waitForFunction(
        (expected) =>
          !document.querySelector('[role="menu"]') &&
          getComputedStyle(document.body).pointerEvents !== "none" &&
          document.querySelectorAll("[data-sonner-toast]").length >= expected &&
          (expected !== 3 || document.documentElement.dataset.exportsReady === "true"),
        count,
        { timeout: 5000, polling: 25 }
      )
    );
  }
  await page.getByRole("button", { name: "Run current map generation", exact: true }).click();
  const result = await page.waitForFunction(
    () => {
      const { exportsCleared, runCovered, exportIntercepted, pointerdown, click } =
        document.documentElement.dataset;
      return exportsCleared
        ? { exportsCleared, runCovered, exportIntercepted, pointerdown, click }
        : null;
    },
    undefined,
    { timeout: 15000 }
  );
  assert.equal(result?.exportsCleared, "3");
  assert.equal(result?.runCovered, undefined, "Export feedback intercepted the Run center");
  assert.equal(result?.exportIntercepted, undefined, "Export intercepted a pointer");
  assert.equal(result?.pointerdown, "trusted", "Run missed pointerdown during Export");
  assert.equal(result?.click, "trusted", "Run missed click during visible Export feedback");
}

async function checkPipeline(page: Page) {
  const chunks = () =>
    page.evaluate(
      () =>
        performance
          .getEntriesByType("resource")
          .filter(({ name }) => /\/standard-dag-.+\.js$/.test(name)).length
    );
  assert.equal(await chunks(), 0, "Map eagerly loaded the recipe graph");
  const seed = page.locator('input[aria-label^="Generation seed"]');
  const original = await seed.inputValue();
  const draft = original === "5432" ? "5433" : "5432";
  await seed.fill(draft);
  await page.keyPress("Tab");
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#map-preview canvas");
    if (!canvas) throw new Error("Missing preview canvas");
    canvas.dataset.beforePipeline = "true";
  });
  const tab = (name: string) =>
    page.locator(`[aria-label="Stage view"] button[aria-label="${name}"]`);
  const graph = '[aria-label="Recipe dependency graph for mod-swooper-maps/standard"]';
  const stage = graph + ' [data-stage-id="hydrology-hydrography"]';
  const expanded = stage + '[data-stage-expanded="true"][data-stage-selected="true"]';
  for (const first of [true, false]) {
    await tab("Pipeline").click();
    assert(await page.waitForSelector(stage, { timeout: 10000 }));
    if (first) {
      await page.evaluate((selector) => {
        document.querySelector(selector)?.scrollIntoView({ block: "center", inline: "center" });
      }, stage);
      await page.locator(stage + " button[aria-expanded]").click();
    }
    assert(await page.waitForSelector(expanded, { timeout: 5000 }));
    assert.equal(await chunks(), 1, "Expected one graph load across both activations");
    await tab("Map").click();
    assert(
      await page.waitForSelector('[aria-label="Map preview"] canvas[data-before-pipeline]', {
        timeout: 5000,
      })
    );
    assert.equal(await seed.inputValue(), draft, "Switching views changed the draft");
  }
  await seed.fill(original);
  await page.keyPress("Tab");
  console.log("Studio: Pipeline loaded once and kept the draft, map canvas and expanded selection");
}

async function checkGameSeed(page: Page) {
  await page.setViewportSize(800, 600);
  const setup = page.getByRole("button", { name: "Game setup", exact: true });
  const game = page.getByRole("textbox", { name: "GAME SEED", exact: true });
  const map = page.locator('input[aria-label^="Generation seed"]');
  await setup.click();
  assert.equal(await game.inputValue(), "123");
  await map.fill("-456");
  await game.fill("-");
  assert(await page.waitForSelector('input[aria-invalid="true"]', { timeout: 5000 }));
  for (const name of ["Run current map generation", "Re-roll: New seed and run"]) {
    assert.equal(await page.locator(`button[aria-label="${name}"]:disabled`).count(), 1);
  }
  assert(
    await page.evaluate(() => {
      const field = document.querySelector('header input[aria-invalid="true"]');
      const dock = document.querySelector("footer > div");
      return [field, dock].every((element) => {
        if (!element) return false;
        const box = element.getBoundingClientRect();
        return (
          box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight
        );
      });
    }),
    "Game seed or World controls clipped after editing at 800px"
  );
  await game.fill("789");
  assert.equal(await map.inputValue(), "-456");
  await page.reload();
  assert(await page.waitForSelector('button[aria-label="Game setup"]', { timeout: 15000 }));
  await setup.click();
  assert.equal(await game.inputValue(), "789");
  assert.equal(await map.inputValue(), "-456");
  await page.getByRole("button", { name: "Run current map generation", exact: true }).click();
  assert(
    await page.waitForSelector('button[aria-label="Preview inputs and limits"]', { timeout: 90000 })
  );
  await page.getByRole("button", { name: "Preview inputs and limits", exact: true }).click();
  const values = '[role="dialog"][aria-label="Preview inputs and limits"] dd';
  assert(await page.waitForSelector(values, { timeout: 5000 }));
  assert.deepEqual(
    await page.evaluate(
      (selector) => Array.from(document.querySelectorAll(selector), (dd) => dd.textContent),
      values
    ),
    ["studio-current", "-456", "789", "MAPSIZE_STANDARD", "0,1,2,3,4,5"]
  );
  await page.keyPress("Escape");
  console.log(
    "Studio: edited the game seed independently and previewed the restored setup at 800px"
  );
}

async function checkHeartlands(page: Page) {
  await page.setViewportSize(1440, 900);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  async function choose(label: string, option: string) {
    const selector = `[role="combobox"][aria-label="${label}"]`;
    // The previous popover still intercepts clicks during its closing animation.
    await page.waitForFunction(
      (target) => {
        const trigger = document.querySelector(target);
        if (!trigger) return false;
        const rect = trigger.getBoundingClientRect();
        return trigger.contains(
          document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
        );
      },
      selector,
      { timeout: 5000 }
    );
    await page.locator(selector).click();
    assert(await page.waitForSelector('[role="option"]', { timeout: 5000 }));
    await page.getByRole("option", { name: option }).click();
    await page.waitForFunction(() => !document.querySelector('[role="listbox"]'), undefined, {
      timeout: 5000,
    });
  }
  await choose("Recipe", "Orison / Heartlands");
  assert(await page.waitForSelector('[role="dialog"]', { timeout: 5000 }));
  await button("Replace draft").click();
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'), undefined, {
    timeout: 5000,
  });
  await choose("World size", "Large");
  const seed = page.locator('input[aria-label^="Generation seed"]');
  await seed.fill("-1486618096");
  await page.keyPress("Tab");
  const generation = () =>
    page.evaluate(() => Number(document.documentElement.dataset.previewFinished));
  const before = await generation();
  await button("Run current map generation").click();
  const terrain = 'canvas[aria-label="Orison / Heartlands · Terrain"]';
  assert(await page.waitForSelector(terrain, { timeout: 30000 }));
  const { point, lake } = await page.evaluate((selector) => {
    const canvas = document.querySelector<HTMLCanvasElement>(selector)!;
    const rect = canvas.getBoundingClientRect();
    // South-origin even rows on the 96 × 60 Large grid.
    const rise = Math.sqrt(3) / 2;
    const scale = Math.max(rect.width / 96, rect.height / (60 * rise));
    const center = (x: number, y: number) => ({
      x: rect.left + rect.width / 2 + (x + 0.25 - 48) * scale,
      y: rect.top + rect.height / 2 + (29.5 - y) * rise * scale,
    });
    return { point: center(53, 32), lake: center(39, 38) };
  }, terrain);
  await page.click(point.x, point.y);
  const read = () =>
    page.evaluate(
      () =>
        document.querySelector('[aria-label="Explore Orison / Heartlands"] [aria-live]')
          ?.textContent ?? ""
    );
  const pixels = () =>
    page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(
        'canvas[aria-label^="Orison / Heartlands"]'
      )!;
      // Read a copy. Repeated getImageData on the displayed canvas can switch
      // its rasterizer during the test and change anti-aliasing on return.
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(canvas, 0, 0);
      const rgba = ctx.getImageData(0, 0, copy.width, copy.height).data;
      // Sample RGB across the frame, including both continents and oceans.
      const samples: number[] = [];
      for (let i = 0; i < rgba.length; i += 4 * 127) {
        samples.push(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
      }
      return samples;
    });
  assert.match(await read(), /53:32.*3125.*Minor river.*Savanna woodland/);
  const original = await pixels();
  assert(new Set(original).size > 100);
  const colorDifference = async (reference = original) => {
    const frame = await pixels();
    assert.equal(frame.length, reference.length);
    return frame.reduce((sum, value, i) => sum + Math.abs(value - reference[i]!), 0) / frame.length;
  };
  await choose("Map layer", "Woodland");
  assert.match(await read(), /53:32.*3125.*Minor river.*222\/255/);
  assert((await colorDifference()) > 10, "Woodland did not repaint the terrain");
  // The atlas groups lakes and sea together in the marine biome.
  await page.click(lake.x, lake.y);
  assert.match(await read(), /39:38.*Marine.*Water/);
  await page.click(point.x, point.y);
  await button("Zoom in").click();
  const zoomed = await pixels();
  await page.dragAndDrop(point.x, point.y, point.x + 115, point.y + 44, { steps: 12 });
  assert.match(await read(), /53:32.*3125.*222\/255/);
  assert((await colorDifference(zoomed)) > 5, "Dragging did not pan the map");
  const panned = await pixels();
  await button("Layers").click();
  await page.waitForFunction(() => /sediment/i.test(document.body.innerText), undefined, {
    timeout: 5000,
  });
  await button("Pipeline").click();
  assert(await page.waitForSelector('[data-stage-id="watersheds"]', { timeout: 5000 }));
  await button("Explore").click();
  await choose("Map layer", "Terrain");
  assert.match(await read(), /53:32.*3125.*Minor river.*Savanna woodland/);
  await choose("Map layer", "Woodland");
  assert((await colorDifference(panned)) < 3, "Switching views lost the active camera");
  await choose("Map layer", "Terrain");
  await button("Fit to view").click();
  assert((await colorDifference()) < 3, "Fit did not restore the original view");
  assert.equal(await generation(), before + 1);
  assert.equal(await seed.inputValue(), "-1486618096");
  const sea = page.locator('input[name="sea"]');
  await sea.fill("0.6");
  await page.keyPress("Tab");
  assert.match(await page.evaluate(() => document.body.innerText), /Previous preview/);
  await button("Re-roll: New seed and run").click();
  await page.waitForFunction(
    (n) => Number(document.documentElement.dataset.previewFinished) > n,
    before + 1,
    { timeout: 30000 }
  );
  assert.equal(await generation(), before + 2);
  assert.equal(await sea.inputValue(), "0.6");
  assert.notEqual(await seed.inputValue(), "-1486618096");
  console.log(
    "Studio: Heartlands retained the hex and viewport across views, then rerolled the edited draft once"
  );
}

async function checkUnavailableProxy(page: Page) {
  await inspect(
    "dist",
    async (origin) => {
      await page.goto(origin);
      assert(await page.waitForSelector('[role="alert"]', { timeout: 15000 }));
      await page.setViewportSize(800, 600);
      assert(
        await page.waitForFunction(
          () => {
            const left = document.querySelector('aside[aria-label="Recipe and configuration"]');
            const right = document.querySelector('aside[aria-label="Explore and inspect"]');
            const tabs = document.querySelector('[aria-label="Stage view"]');
            if (!left || !right || !tabs || !left.textContent?.includes("Modified")) return false;
            const box = tabs.getBoundingClientRect();
            return (
              left.getBoundingClientRect().right <= box.left &&
              box.right <= right.getBoundingClientRect().left
            );
          },
          undefined,
          { timeout: 5000 }
        ),
        "Stage tabs obscured a dock at 800px"
      );
      await checkPipeline(page);
      await page.setViewportSize(1440, 1000);
      await checkGameBar(page);
      console.log("Studio: both tabs remained usable during a proxy outage");
    },
    "unavailable"
  );
}

async function checkStudio(page: Page) {
  await inspect("dist", async (origin) => {
    // This isolated preview has neither an RPC host nor a missing-asset fallback.
    for (const path of ["/rpc/read", "/assets/missing.worker.js"]) {
      const response = await fetch(new URL(path, origin), {
        headers: { accept: "text/html,*/*" },
        redirect: "error",
      });
      assert.equal(response.status, 404, `Unexpected handler for ${path}`);
      await response.body?.cancel();
    }
    // Observe the real module worker without changing the messages, transfer list or UI.
    await page.addInitScript(() => {
      window.Worker = class extends Worker {
        constructor(...args: ConstructorParameters<typeof Worker>) {
          super(...args);
          this.addEventListener("message", ({ data }: MessageEvent<BrowserRunEvent>) => {
            const probe = document.documentElement.dataset;
            if (data.type === "run.started") {
              probe.previewStarted = String(data.generation);
              delete probe.previewGridBytes;
              delete probe.previewFinished;
              delete probe.previewUnavailable;
            }
            if (
              data.type === "viz.layer.upsert" &&
              data.layer.kind === "grid" &&
              probe.previewStarted === String(data.generation)
            ) {
              const bytes = data.layer.field.data.buffer;
              if (bytes instanceof ArrayBuffer && bytes.byteLength > 0)
                probe.previewGridBytes = String(bytes.byteLength);
            }
            if (data.type === "run.error") probe.previewError = data.message;
            if (data.type === "run.finished" && probe.previewStarted === String(data.generation)) {
              if (data.evidence?.source !== "headless")
                probe.previewError = "Missing headless evidence";
              else probe.previewUnavailable = JSON.stringify(data.evidence.unavailable);
              probe.previewFinished = String(data.generation);
            }
          });
          this.addEventListener("error", (event) => {
            document.documentElement.dataset.previewError = event.message || "Worker failed";
          });
        }
      };
    });
    await page.goto(origin);
    const selector = 'input[aria-label^="Generation seed"]';
    assert(await page.waitForSelector(selector, { timeout: 20000 }));
    const seed = page.locator(selector);
    assert.equal(await seed.count(), 1);
    const original = await seed.inputValue();
    const next = original === "1234" ? "1235" : "1234";
    await seed.fill(next);
    await page.keyPress("Tab");
    assert.equal(await seed.inputValue(), next);
    await seed.fill(original);
    assert.equal(await seed.inputValue(), original);
    await page.keyPress("Tab");
    const details = page.getByRole("button", { name: "Preview inputs and limits", exact: true });
    assert.equal(await details.count(), 0);
    await runDuringExportFeedback(page);
    const result = await page.waitForFunction(
      () => {
        const { previewFinished, previewStarted, previewGridBytes, previewError } =
          document.documentElement.dataset;
        if (previewFinished || previewError)
          return { previewFinished, previewStarted, previewGridBytes, previewError };
        return null;
      },
      undefined,
      { timeout: 90000, polling: 100 }
    );
    assert(result, "No reply from the preview worker");
    assert(!result.previewError, result.previewError);
    assert(
      result.previewStarted && result.previewStarted === result.previewFinished,
      "Preview did not run to completion"
    );
    assert(Number(result.previewGridBytes) > 0, "No usable binary grid arrived from preview");
    await page.waitForFunction(
      () =>
        Array.from(document.querySelectorAll("footer span")).some(
          (item) => item.textContent === "Ready"
        ),
      undefined,
      { timeout: 10000 }
    );
    const unavailable: unknown = await page.evaluate(() =>
      JSON.parse(document.documentElement.dataset.previewUnavailable ?? "[]")
    );
    assert(Array.isArray(unavailable) && unavailable.length > 0, "Expected preview limits");
    await details.click();
    const dialog = '[role="dialog"][aria-label="Preview inputs and limits"]';
    const limits = dialog + " li";
    assert(await page.waitForSelector(limits, { timeout: 10000 }));
    assert.deepEqual(
      await page.evaluate(
        (selector) => Array.from(document.querySelectorAll(selector), (dd) => dd.textContent),
        dialog + " dd"
      ),
      ["studio-current", original, "123", "MAPSIZE_STANDARD", "0,1,2,3,4,5"],
      "Finished preview inputs do not match the fresh Studio draft"
    );
    assert.deepEqual(
      await page.evaluate(
        (selector) => Array.from(document.querySelectorAll(selector), (li) => li.textContent),
        limits
      ),
      unavailable,
      "Displayed preview limits differ from worker evidence"
    );
    await page.keyPress("Escape");
    assert.match(
      await page.evaluate(() => document.body.innerText),
      /Standalone preview · Open local Studio to play/
    );
    for (const name of ["Watch Civ VII", "Save & Deploy", "Play"]) {
      assert.equal(await page.getByRole("button", { name, exact: true }).count(), 0);
    }
    await checkPipeline(page);
    // Restoring the seed text after editing still requires a fresh preview.
    await details.click();
    assert(await page.waitForSelector(dialog, { timeout: 5000 }));
    assert.equal(await page.locator(dialog + " dd").count(), 0);
    assert.match(
      await page.evaluate(
        (selector) => document.querySelector(selector)?.textContent ?? "",
        dialog
      ),
      /Run again/
    );
    await page.keyPress("Escape");
    await checkRiverDensity(page);
    await checkGameSeed(page);
    await checkHeartlands(page);
    // Import the Standard draft exported earlier over the now-different Heartlands draft.
    const file = resolve(downloadsPath, "studio-current.config.json");
    const exported = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(exported.recipe, "standard");
    await page.locator('input[type="file"][accept="application/json"]').setInputFiles(file);
    const restored = await page.waitForFunction(
      (expected) => {
        const draft = JSON.parse(
          localStorage.getItem("mapgen-studio.authoring-state.v6") ?? "null"
        );
        return draft?.canonicalConfig?.recipe === expected ? draft.canonicalConfig : null;
      },
      exported.recipe,
      { timeout: 10000 }
    );
    assert.deepEqual(restored, exported);
    console.log("Studio imported its exported Standard draft after editing Heartlands");
    console.log(
      `Studio: edited and restored the seed, ran offline and received a ${result.previewGridBytes}-byte grid`
    );
  });
}

const downloadsPath = mkdtempSync(resolve(tmpdir(), "studio-export-"));
try {
  const browser = await localBrowser.launch({
    headless: true,
    acceptDownloads: true,
    downloadsPath,
  });
  try {
    const stagehand = await Stagehand.create({ browser, logging: { level: "off" } });
    try {
      await browser.context.setDomainPolicy({ allowedDomains: ["127.0.0.1"] });
      for (const check of [checkStory, checkStudio, checkUnavailableProxy]) {
        const page = await browser.context.newPage();
        try {
          await page.setViewportSize(1440, 1000);
          await check(page);
        } finally {
          await page.close();
        }
      }
    } finally {
      await stagehand.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  rmSync(downloadsPath, { recursive: true, force: true });
}
