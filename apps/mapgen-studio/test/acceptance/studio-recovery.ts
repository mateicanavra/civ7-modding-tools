import assert from "node:assert/strict";
import type { Page } from "@browserbasehq/stagehand";
import type { SaveSubmission } from "@/features/mapConfigSave/api";
import type { RunAttempt } from "@/features/runInGame/session";
import type { StudioOperationsCurrent } from "@/lib/orpc";

declare global {
  interface Window {
    studioTrial: {
      current?: StudioOperationsCurrent;
      plays: RunAttempt[];
      saves: SaveSubmission[];
      checks: RunAttempt[];
      saveChecks: unknown[];
    };
  }
}

// One observer per document. Let the real host admit both writes. Lose the Play
// reply and navigate away before Save or its automatic status read can settle in the UI.
export function observeStudioRequests() {
  const trial: Window["studioTrial"] = { plays: [], saves: [], checks: [], saveChecks: [] };
  window.studioTrial = trial;
  const send = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const request = args[0] instanceof Request ? args[0] : new Request(...args);
    const { origin, pathname } = new URL(request.url);
    if (!pathname.startsWith("/rpc/")) return send(...args);
    if (origin !== location.origin || request.headers.has("authorization"))
      throw new Error("Unexpected browser RPC authority");
    const body = () =>
      request
        .clone()
        .json()
        .then(({ json }) => json);
    if (pathname === "/rpc/runInGame/start") trial.plays.push(await body());
    if (pathname === "/rpc/runInGame/status") trial.checks.push(await body());
    if (pathname === "/rpc/saveDeploy/start") trial.saves.push(await body());
    if (pathname === "/rpc/saveDeploy/status") trial.saveChecks.push(await body());
    const response = await send(...args);
    if (response.ok) {
      if (pathname === "/rpc/operations/current")
        trial.current = (await response.clone().json()).json;
      if (pathname === "/rpc/runInGame/start") {
        await response.arrayBuffer();
        throw new TypeError("Lost Start response");
      }
      if (trial.saves.length && pathname.startsWith("/rpc/saveDeploy/")) {
        await response.arrayBuffer();
        return new Promise<Response>(() => {});
      }
    }
    return response;
  };
}

export async function readEditor(page: Page, origin: string) {
  const snapshot = await page.evaluate(() => ({
    origin: location.origin,
    theme: localStorage.getItem("theme-preference"),
    draft: JSON.parse(localStorage.getItem("mapgen-studio.authoring-state.v6") ?? "null"),
    play: JSON.parse(sessionStorage.getItem("mapgen-studio.run-in-game.v1") ?? "null"),
    save: JSON.parse(sessionStorage.getItem("mapgen-studio.save-deploy.v1") ?? "null"),
    ...window.studioTrial,
  }));
  assert.equal(snapshot.origin, origin);
  assert.equal(snapshot.theme, "light");
  assert.equal(snapshot.draft.seed, "-456");
  assert.equal(snapshot.draft.gameSeed, "789");
  assert.equal(snapshot.draft.canonicalConfig.id, "studio-current");
  return snapshot;
}
