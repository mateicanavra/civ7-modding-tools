// @vitest-environment jsdom

import { type GameConsoleProps, TooltipProvider } from "@civ7/mapgen-studio-ui";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import "./_setup";

const request = vi.hoisted(() => {
  const fetch = vi.fn<(request: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { DraftGameConsole } from "@/app/DraftGameConsole";
import { type RunLaunchArgs, useRunInGameLaunch } from "@/app/hooks/useRunInGameLaunch";
import { useStudioEvents } from "@/app/hooks/useStudioEvents";
import {
  getRecipeDefaultCanonicalConfig,
  isPlainObject,
  replaceCanonicalConfig,
} from "@/features/configAuthoring/canonicalConfig";
import { type RunAttempt, readRunSession } from "@/features/runInGame/session";
import { type RunInGameOperationStatus, runDisplay } from "@/features/runInGame/status";
import { parseStudioAuthoringState } from "@/features/studioState/persistence";
import { DEFAULT_WORLD_SETTINGS } from "@/ui/constants/defaults";
import { uncertainRun } from "../runInGame/fixtures";

const key = "mapgen-studio.run-in-game.v1";
afterEach(() => {
  vi.restoreAllMocks();
  request.mockReset();
  sessionStorage.clear();
});
afterAll(() => vi.unstubAllGlobals());

function editor() {
  return {
    origin: { serverInstanceId: "original", serverStartedAt: "first" },
    studioStart: true,
    seed: "123",
    gameSeed: "-456",
    worldSettings: { ...DEFAULT_WORLD_SETTINGS },
    canonicalConfig: getRecipeDefaultCanonicalConfig("standard"),
    authoringRevision: 2,
    setupConfig: { gameOptions: {}, mapOptions: {}, playerOptions: [{ playerId: 0, options: {} }] },
    runInGameOperation: null,
    setRunInGameOperation: vi.fn(),
    runInGameRunning: false,
    saveDeployRunning: false,
    setRunInGameSnapshot: vi.fn(),
    setLocalError: vi.fn(),
    toast: vi.fn(),
  } satisfies RunLaunchArgs;
}

function mount(props: RunLaunchArgs = editor()) {
  return renderHook(useRunInGameLaunch, { initialProps: props });
}

function running(requestId: string) {
  return {
    status: "running",
    canCancel: true,
    phase: "deploying",
    requestId,
    diagnosticsId: "details",
    recoveryActions: [],
  };
}

async function sent(index: number, action: string): Promise<RunAttempt> {
  const call = request.mock.calls[index]?.[0];
  if (!call) throw new Error("Missing request");
  expect(call.url).toContain("/rpc/runInGame/" + action);
  return (await call.clone().json()).json;
}

const review = (
  input: RunLaunchArgs,
  shared: RunInGameOperationStatus | null = null,
  liveRuntime?: GameConsoleProps["liveRuntime"]
) => (
  <TooltipProvider>
    <DraftGameConsole
      draft={{ ...input, runInGameOperation: shared }}
      liveRuntime={liveRuntime}
      runInGameStatus={runDisplay(shared)}
      defaultStatusOpen
      operationControlsDisabled={false}
      isRunInGameRunning={false}
    />
  </TooltipProvider>
);

it("offers Start only on a matched selected hello and clears it on loss or replacement", async () => {
  const origin = { serverInstanceId: "studio", serverStartedAt: "first" };
  const hello = { type: "hello", ...origin, observedAt: "now" };
  const current = {
    ...origin,
    ok: true,
    observedAt: "now",
    runInGame: { active: null, recent: [] },
    saveDeploy: { active: null, recent: [] },
  };
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const emit = (event: object) =>
    stream.enqueue(
      new TextEncoder().encode("event: message\ndata: " + JSON.stringify({ json: event }) + "\n\n")
    );
  request.mockResolvedValueOnce(
    new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          stream = controller;
        },
      }),
      { headers: { "content-type": "text/event-stream" } }
    )
  );
  const args = {
    enabled: true,
    setRunInGameOperation: vi.fn(),
    setSaveDeployOperation: vi.fn(),
    markRunInGameToastHandled: vi.fn(),
    setLocalError: vi.fn(),
    clearLocalError: vi.fn(),
    onInstallationContext: vi.fn(),
  };
  const { result, unmount } = renderHook(() => useStudioEvents(args));
  const release = holdReply();
  emit({ ...hello, studioStart: true });
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(result.current).toBe(false);
  release(Response.json({ json: current }));
  await waitFor(() => expect(result.current).toBe(true));
  expect(args.onInstallationContext).toHaveBeenLastCalledWith(origin);
  const refresh = holdReply();
  emit({ type: "operation", observedAt: "now" });
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  expect(args.onInstallationContext).toHaveBeenLastCalledWith(null);
  expect(result.current).toBe(true);
  refresh(Response.json({ json: current }));
  await waitFor(() => expect(args.onInstallationContext).toHaveBeenLastCalledWith(origin));
  const replacement = { ...origin, serverStartedAt: "later" };
  request.mockResolvedValueOnce(Response.json({ json: { ...current, ...replacement } }));
  emit({ ...hello, ...replacement });
  await waitFor(() => expect(args.onInstallationContext).toHaveBeenLastCalledWith(replacement));
  expect(result.current).toBe(false);
  request.mockResolvedValueOnce(Response.json({ json: current }));
  emit({ ...hello, studioStart: true });
  await waitFor(() => expect(result.current).toBe(true));
  request.mockResolvedValueOnce(Response.json({ json: current }));
  emit({ ...hello, ...replacement, studioStart: true });
  await waitFor(() => expect(args.setLocalError).toHaveBeenCalled());
  expect(result.current).toBe(false);
  unmount();
});

it("sends the selected Heartlands draft through Start without requiring a preview", async () => {
  const map = getRecipeDefaultCanonicalConfig("orison-heartlands");
  const canonicalConfig = { ...map, config: { ...map.config, sea: 0.6 } };
  const input = { ...editor(), canonicalConfig };
  request.mockRejectedValueOnce(new Error("lost"));
  render(review(input));
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  await screen.findByText(/Run in Game status unknown/);
  expect((await sent(0, "start")).canonicalConfig).toEqual(canonicalConfig);
  expect(request).toHaveBeenCalledOnce();
});

it("plays a configured unsaved Large draft once and checks the submitted inputs after edits", async () => {
  const props = editor();
  const map = getRecipeDefaultCanonicalConfig("orison-heartlands");
  const input = {
    ...props,
    canonicalConfig: { ...map, config: { ...map.config, sea: 0.6 } },
    worldSettings: { ...props.worldSettings, mapSize: "MAPSIZE_LARGE" as const, playerCount: 10 },
    seed: "-1486618096",
    gameSeed: "-1486618097",
    setupConfig: {
      savedConfig: { id: "alpha", fileName: "alpha.Civ7Cfg", displayName: "Alpha" },
      gameOptions: { Difficulty: "DIFFICULTY_SOVEREIGN", GameSpeeds: "GAMESPEED_STANDARD" },
      mapOptions: { StartPosition: "START_POSITION_BALANCED" },
      playerOptions: [
        {
          playerId: 0,
          options: { PlayerLeader: "LEADER_AMINA", PlayerCivilization: "CIVILIZATION_EGYPT" },
        },
        { playerId: 9, options: { PlayerTeam: 1 } },
      ],
    },
  };
  request.mockRejectedValueOnce(new Error("lost"));
  const view = render(review(input));
  const play = screen.getByRole("button", { name: "Play" });
  fireEvent.click(play);
  fireEvent.click(play);
  await screen.findByText(/Run in Game status unknown/);
  const attempt = await sent(0, "start");
  expect(attempt).toMatchObject({
    canonicalConfig: input.canonicalConfig,
    setupConfig: input.setupConfig,
    worldSettings: input.worldSettings,
    seed: -1486618096,
    gameSeed: -1486618097,
  });
  view.rerender(review({ ...input, seed: "42", authoringRevision: 3 }));
  expect(screen.getByRole("button", { name: "Play" }).hasAttribute("disabled")).toBe(true);
  expect(request).toHaveBeenCalledOnce();
  request.mockRejectedValueOnce(new Error("offline"));
  fireEvent.click(screen.getByRole("button", { name: "Check original attempt" }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(await sent(1, "status")).toEqual(attempt);
  expect(readRunSession()).toEqual(attempt);
});

it("rejects a roster above the selected size capacity without recording an attempt", async () => {
  const props = editor();
  const { result } = mount({ ...props, worldSettings: { ...props.worldSettings, playerCount: 9 } });
  expect(result.current.startProblem).toContain("8");
  expect(result.current.canStart).toBe(false);
  await act(async () => result.current.handleRunInGame());
  expect(request).not.toHaveBeenCalled();
  expect(readRunSession()).toBeNull();
});

it("rejects foreign settings before recording or sending a fresh Start", async () => {
  const props = editor();
  const { result } = mount({
    ...props,
    canonicalConfig: { ...props.canonicalConfig, recipe: "orison-heartlands" },
  });
  expect(result.current.canStart).toBe(false);
  await act(async () => result.current.handleRunInGame());
  expect(request).not.toHaveBeenCalled();
  expect(readRunSession()).toBeNull();
});

it("checks only the lost Standard request after a same-ID recipe change", async () => {
  const standard = editor();
  const map = getRecipeDefaultCanonicalConfig("orison-heartlands");
  const heartlands = {
    ...standard,
    authoringRevision: 3,
    canonicalConfig: {
      ...map,
      id: standard.canonicalConfig.id,
      config: { ...map.config, sea: 0.6 },
    },
  };
  const { result, rerender } = mount(standard);
  request.mockRejectedValueOnce(new Error("lost"));
  await act(async () => result.current.handleRunInGame());
  const original = await sent(0, "start");
  rerender({ ...heartlands, worldSettings: { ...heartlands.worldSettings, playerCount: 4 } });
  expect(result.current.latestRelation).toBe("different");
  expect(result.current.canStart).toBe(false);
  await act(async () => result.current.handleRunInGame());
  expect(request).toHaveBeenCalledOnce();
  request.mockResolvedValueOnce(Response.json({ json: hostUnknown(original.requestId) }));
  await act(async () => result.current.checkRunInGame());
  expect(await sent(1, "status")).toEqual(original);
  expect(request).toHaveBeenCalledTimes(2);
});

it("retains exact Check and edited inputs after the authoring daemon is replaced", async () => {
  const props = editor();
  const view = render(review(props));
  const start = "Play";
  request.mockRejectedValueOnce(new Error("lost"));
  fireEvent.click(screen.getByRole("button", { name: start }));
  await screen.findByText(/Run in Game status unknown/);
  const original = await sent(0, "start");
  expect(original.origin).toEqual(props.origin);
  const updated = { ...props, studioStart: false, gameSeed: "789", authoringRevision: 3 };
  view.rerender(review({ ...updated, origin: null }));
  expect(screen.queryByText(start)).toBeNull();
  view.rerender(review({ ...updated, origin: { ...props.origin, serverInstanceId: "ordinary" } }));
  expect(screen.getByText(/This Studio connection does not offer Play.*Mods folder/)).toBeTruthy();
  request.mockResolvedValueOnce(Response.json({ json: hostUnknown(original.requestId) }));
  fireEvent.click(screen.getByRole("button", { name: "Check original attempt" }));
  await screen.findByText(/The game may have started/);
  expect(await sent(1, "status")).toEqual(original);
  expect(screen.getByLabelText("Current draft").textContent).toContain("Game seed 789");
  expect(screen.queryByText(start)).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
});

it("keeps a restored Strategic draft and refuses a player outside the roster", async () => {
  const props = editor();
  const restore = (resources: string) =>
    parseStudioAuthoringState(
      JSON.stringify({
        schemaVersion: 6,
        savedAt: "now",
        worldSettings: { ...props.worldSettings, resources },
        seed: props.seed,
        gameSeed: props.gameSeed,
        setupConfig: props.setupConfig,
        canonicalConfig: props.canonicalConfig,
        projectCopy: "standalone",
      })
    );
  expect(restore("unknown")).toBeNull();
  const restored = restore("strategic");
  if (!restored) throw new Error("Missing Strategic draft");
  const draft = { ...props, ...restored };
  const view = render(
    review({
      ...draft,
      setupConfig: {
        ...draft.setupConfig,
        playerOptions: [{ playerId: 6, options: { PlayerLeader: "LEADER_AMINA" } }],
      },
    })
  );
  const start = () => screen.getByRole("button", { name: "Play" });
  expect(start().hasAttribute("disabled")).toBe(true);
  expect(screen.getByText(/Player 7/)).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
  view.rerender(review(draft));
  expect(start().hasAttribute("disabled")).toBe(false);
  request.mockRejectedValueOnce(new Error("lost reply"));
  fireEvent.click(start());
  await waitFor(() =>
    expect(props.setLocalError).toHaveBeenCalledWith(expect.stringContaining("status unknown"))
  );
  const attempt = await sent(0, "start");
  expect(attempt.worldSettings.resources).toBe("strategic");
  expect(screen.getByText("Matches the current draft.")).toBeTruthy();
  view.rerender(
    review({ ...draft, worldSettings: { ...draft.worldSettings, resources: "balanced" } })
  );
  expect(screen.getByText("Differs from the current draft.")).toBeTruthy();
  expect(readRunSession()).toEqual(attempt);
  expect(request).toHaveBeenCalledOnce();
});

async function lostLaunch() {
  request.mockRejectedValueOnce(new Error("private-sentinel"));
  const props = editor();
  const view = mount(props);
  await act(async () => view.result.current.handleRunInGame());
  expect(request).toHaveBeenCalledOnce();
  expect(props.setLocalError).toHaveBeenLastCalledWith(expect.stringContaining("status unknown"));
  expect(JSON.stringify(props.toast.mock.calls)).not.toContain("private-sentinel");
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(props.setRunInGameOperation).not.toHaveBeenCalled();
  const attempt = await sent(0, "start");
  expect(attempt).toMatchObject({ origin: props.origin, seed: 123, gameSeed: -456 });
  expect(readRunSession()).toEqual(attempt);
  return { view, props, attempt };
}

function holdReply() {
  let reply!: (response: Response) => void;
  request.mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      reply = resolve;
    })
  );
  return reply;
}

async function reviseAfterUncertainty() {
  const { view, attempt: a, props } = await lostLaunch();
  const revised = { ...props, gameSeed: "789", authoringRevision: 3 };
  view.rerender(revised);
  const settled = hostUnknown(a.requestId);
  request.mockResolvedValueOnce(Response.json({ json: settled }));
  await act(async () => view.result.current.checkRunInGame());
  expect(await sent(1, "status")).toEqual(a);
  return { view, a, settled, revised };
}

function withheld(requestId: string) {
  return {
    requestId,
    diagnosticsId: "details",
    status: "failed",
    phase: "failed",
    safeFailureCategory: "runtime-control",
    setupWrites: "none",
    host: "withheld",
    settled: true,
    recoveryActions: ["copy-diagnostics"],
  };
}

it.each([
  [
    { check: "option-choice", parameter: "PlayerLeader", playerId: 9 },
    /Player 10 · Leader cannot use the selected value/,
  ],
  [{ check: "option-read-only", parameter: "StartPosition" }, /Start Position is locked/],
  [{ check: "controller-mismatch" }, /Keep the existing folder/],
  [{ check: "controller-missing" }, /Install Civ VII Controller in the selected Mods folder/],
  [
    { check: "module-civ7-controller" },
    /Civ VII Controller is enabled in Additional Content > Add-ons/,
  ],
  [{ check: "modules" }, /Civ could not report its add-ons/],
  [{ check: "map-eligibility" }, /Check the draft map registration in Civ VII Controller/],
] as const)(
  "shows a specific setup refusal on the submitted attempt without retrying (%o)",
  async (setupIssue, message) => {
    request.mockImplementationOnce(async (call) => {
      const { json } = await call.clone().json();
      return Response.json({
        json: {
          ...withheld(json.requestId),
          safeFailureCategory: setupIssue.check.startsWith("controller-")
            ? "deployment"
            : "runtime-control",
          setupIssue,
        },
      });
    });
    render(review(editor()));
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    const reason = await screen.findByText(message);
    expect(reason.closest("details")).toBeNull();
    expect(reason.textContent).toContain("No setup commands ran. The game start was withheld.");
    expect(request).toHaveBeenCalledOnce();
  }
);

it.each([
  ["saved-mod-incompatible", "none", /cannot use an add-on required by this saved setup/],
  ["saved-unverified", "none", /could not verify the saved setup/],
  ["saved-unverified", "observed", /could not verify the saved setup/],
  ["module-civ7-controller", "none", /Check that Civ VII Controller is enabled/],
  [
    "module-civ7-controller",
    "observed",
    /after loading the saved setup.*add-ons required by that file/,
  ],
  ["module-civ7-controller", "possible", /could not verify Civ VII Controller for this setup/],
  ["module-civ7-controller", undefined, /could not verify Civ VII Controller for this setup/],
] as const)(
  "explains the submitted saved setup's %s check with %s setup writes",
  async (check, setupWrites, reason) => {
    const draft = editor();
    const savedConfig = { id: "alpha", fileName: "alpha.Civ7Cfg", displayName: "Alpha" };
    request.mockImplementationOnce(async (call) => {
      const { json } = await call.clone().json();
      return Response.json({
        json: {
          ...(setupWrites === "none" ? withheld(json.requestId) : uncertainRun(json.requestId)),
          settled: true,
          safeFailureCategory: "runtime-control",
          host: "withheld",
          setupWrites,
          setupIssue: { check },
        },
      });
    });
    const view = render(review({ ...draft, setupConfig: { ...draft.setupConfig, savedConfig } }));
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    await screen.findByText(reason);
    view.rerender(review({ ...draft, authoringRevision: 3 }));
    const message = screen.getByText(reason).textContent;
    expect(message).toContain("The game start was withheld.");
    if (setupWrites === "none") expect(message).toContain("No setup commands ran.");
    if (setupWrites === "observed") expect(message).toContain("Setup commands ran.");
    if (check !== "module-civ7-controller" || setupWrites !== "none")
      expect(message).not.toContain("Additional Content");
    if (check !== "module-civ7-controller" || setupWrites !== "observed")
      expect(message).not.toContain("after loading");
    expect(request).toHaveBeenCalledOnce();
  }
);

it("explains a partial setup refusal with the submitted value after a correction", async () => {
  const input = editor();
  const withStartPosition = (StartPosition: string) => ({
    ...input,
    setupConfig: { ...input.setupConfig, mapOptions: { StartPosition } },
  });
  request.mockImplementationOnce(async (call) => {
    const { json } = await call.clone().json();
    return Response.json({
      json: {
        ...uncertainRun(json.requestId),
        settled: true,
        safeFailureCategory: "runtime-control",
        host: "withheld",
        setupWrites: "observed",
        setupIssue: { check: "option-choice", parameter: "StartPosition" },
      },
    });
  });
  const view = render(review(withStartPosition("START_POSITION_BALANCED")));
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  await screen.findByText(/Start Position cannot use the selected value/);
  view.rerender(review(withStartPosition("START_POSITION_STANDARD")));
  const message = screen.getByText(/Start Position cannot use the selected value/);
  expect(message.textContent).toContain("(Balanced)");
  expect(message.textContent).toContain("Setup commands ran.");
  expect(message.textContent).toContain("The game start was withheld.");
  expect(request).toHaveBeenCalledOnce();
});

it("keeps confirmed setup with its own attempt after the draft changes", async () => {
  const input = {
    ...editor(),
    seed: "123",
    gameSeed: "456",
    worldSettings: {
      ...DEFAULT_WORLD_SETTINGS,
      mapSize: "MAPSIZE_LARGE" as const,
      playerCount: 10,
    },
    setupConfig: {
      gameOptions: {},
      mapOptions: {},
      playerOptions: [{ playerId: 9, options: { PlayerLeader: "LEADER_AUGUSTUS" } }],
    },
  };
  request.mockImplementationOnce(async (call) => {
    const { json } = await call.clone().json();
    return Response.json({
      json: {
        ...uncertainRun(json.requestId),
        host: "returned-true",
        settled: true,
        preHostSetup: {
          mapSeed: 123,
          gameSeed: 456,
          mapSize: "MAPSIZE_LARGE",
          playerCount: 10,
          choices: [{ playerId: 9, parameter: "PlayerLeader", value: "LEADER_AUGUSTUS" }],
        },
      },
    });
  });
  const view = render(review(input));
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  await screen.findByText("Setup confirmed before Start");
  view.rerender(review({ ...input, seed: "42" }));
  const readback = screen.getByText("Setup confirmed before Start").closest("details");
  expect(readback?.textContent).toContain("Large · 10 players");
  expect(readback?.textContent).toContain("Map seed 123 · Game seed 456");
  expect(readback?.textContent).toContain("Player 10 · Leader · LEADER_AUGUSTUS");
  expect(screen.getByText(/Draft changed since Start was acknowledged/)).toBeTruthy();
  expect(request).toHaveBeenCalledOnce();
});

it.each(["acknowledged", "attribution", "cleanup", "ownership", "runtime-observation"])(
  "recovers a positive Host reply after reload without replay (%s)",
  async (category) => {
    const input = editor();
    request.mockRejectedValueOnce(new Error("lost"));
    const view = render(review(input));
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    await screen.findByText(/Run in Game status unknown/);
    const attempt = await sent(0, "start");
    view.unmount();
    const recovered = render(review({ ...input, seed: "9123" }));
    expect(request).toHaveBeenCalledOnce();
    request.mockResolvedValueOnce(
      Response.json({
        json: {
          requestId: attempt.requestId,
          diagnosticsId: "one",
          settled: true,
          host: "returned-true",
          ...(category === "acknowledged"
            ? { status: "acknowledged", phase: "acknowledged", recoveryActions: [] }
            : {
                status: "uncertain",
                phase: "uncertain",
                safeFailureCategory: category,
                recoveryActions: ["copy-diagnostics"],
              }),
        },
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Check original attempt" }));
    await screen.findByText("Draft changed since Start was acknowledged. Map unverified.");
    expect(
      screen.getByText("The game acknowledged Start. The loaded map is unverified.")
    ).toBeTruthy();
    if (category === "cleanup")
      expect(screen.getByText(/cleanup could not be confirmed/).closest("details")).toBeNull();
    if (category === "ownership")
      expect(screen.getByText(/lost track of the operation/).closest("details")).toBeNull();
    if (category === "runtime-observation")
      expect(screen.getByText(/could not read the game/).closest("details")).toBeNull();
    expect(await sent(1, "status")).toEqual(attempt);
    expect(request).toHaveBeenCalledTimes(2);
    expect(input.setRunInGameSnapshot).not.toHaveBeenCalled();
    recovered.unmount();
  }
);

it("never treats an inconsistent acknowledgement as permission for another Play", async () => {
  request.mockImplementationOnce(async (call) => {
    const { json } = await call.clone().json();
    return Response.json({
      json: {
        requestId: json.requestId,
        diagnosticsId: "one",
        settled: true,
        status: "acknowledged",
        phase: "acknowledged",
        host: "unknown",
        recoveryActions: [],
      },
    });
  });
  render(review(editor()));
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  await screen.findByText(/Run in Game status unknown/);
  expect(screen.getByRole("button", { name: "Play" }).hasAttribute("disabled")).toBe(true);
  expect(request).toHaveBeenCalledOnce();
});

it("checks a lost Start during play and submits the edited draft only on a new click", async () => {
  const input = editor();
  const game = { status: "ok", turn: 41 } as const;
  const start = "Play";
  const view = render(review(input, null, game));
  expect(screen.queryByText(start)).toBeNull();
  expect(request).not.toHaveBeenCalled();

  view.rerender(review(input));
  request.mockRejectedValueOnce(new Error("lost"));
  fireEvent.click(screen.getByRole("button", { name: start }));
  await screen.findByText(/Run in Game status unknown/);
  const first = await sent(0, "start");
  const edited = { ...input, gameSeed: "789", authoringRevision: 3 };
  view.rerender(review(edited, null, game));
  expect(screen.queryByText(start)).toBeNull();
  const check = screen.getByRole("button", { name: "Check original attempt" });
  expect(check.closest("details")).toBeNull();
  const confirmed = {
    ...uncertainRun(first.requestId),
    settled: true,
    host: "returned-true",
  } as const;
  request.mockResolvedValueOnce(Response.json({ json: confirmed }));
  fireEvent.click(check);
  await screen.findByText("Draft changed since Start was acknowledged.");
  expect(await sent(1, "status")).toEqual(first);
  expect(screen.queryByText(start)).toBeNull();

  for (const status of ["error", "idle"] as const) {
    view.rerender(review(edited, confirmed, { status, turn: 41 }));
    const panel = screen.getByLabelText("Expanded game status");
    expect(panel.textContent).not.toMatch(/Turn 41|single-player setup|shell/i);
    expect(panel.textContent).toContain(status === "error" ? "Live unavailable" : "Live idle");
    expect(panel.textContent).toContain("Game seed 789");
    expect(screen.getByRole("button", { name: start }).hasAttribute("disabled")).toBe(false);
  }
  expect(request).toHaveBeenCalledTimes(2);
  expect(readRunSession()).toEqual(first);
  request.mockRejectedValueOnce(new Error("lost"));
  fireEvent.click(screen.getByRole("button", { name: start }));
  await screen.findByText(/Run in Game status unknown/);
  const next = await sent(2, "start");
  expect(next.requestId).not.toBe(first.requestId);
  expect(next).toEqual({ ...first, gameSeed: 789, requestId: next.requestId });
  expect(request).toHaveBeenCalledTimes(3);
});

it("separates an active turn from a settled missing Host reply and restores recovery on loss", async () => {
  const input = editor();
  const view = render(review(input));
  const start = "Play";
  request.mockRejectedValueOnce(new Error("lost"));
  fireEvent.click(screen.getByRole("button", { name: start }));
  await screen.findByText(/Run in Game status unknown/);
  const a = await sent(0, "start");
  const receipt = {
    ...uncertainRun(a.requestId),
    safeFailureCategory: "runtime-control",
    host: "unknown",
    setupWrites: "observed",
    settled: true,
  } as const;
  const game = { status: "ok", turn: 1 } as const;
  const check = () => screen.getByText("Check original attempt");
  const chip = () => screen.getByRole("button", { name: /expand game status/ });
  const draft = () => screen.getByLabelText("Current draft");
  // Shared Current is not the result of checking our saved request.
  view.rerender(review(input, receipt, game));
  expect(check().closest("details")).toBeNull();
  expect(screen.queryByText(start)).toBeNull();
  for (const partial of [
    { settled: false },
    { host: undefined },
    { safeFailureCategory: "cleanup" },
  ]) {
    request.mockResolvedValueOnce(Response.json({ json: { ...receipt, ...partial } }));
    await act(async () => fireEvent.click(check()));
    expect(check().closest("details")).toBeNull();
  }
  request.mockResolvedValueOnce(Response.json({ json: receipt }));
  await act(async () => fireEvent.click(check()));
  expect(check().closest("details")?.open).toBe(false);
  expect(chip().getAttribute("aria-label")).not.toMatch(/may have started|uncertain/i);
  expect(screen.getByText("Map unverified")).toBeTruthy();
  expect(draft().textContent).toContain("main menu");
  expect(screen.queryByText(start)).toBeNull();

  const edited = { ...input, gameSeed: "789", authoringRevision: 3 };
  view.rerender(review(edited, receipt, game));
  expect(draft().textContent).toContain("Draft changed");
  expect(
    screen
      .getByText(/The game may have started\./, { selector: "p[role=status]" })
      .closest("details")
  ).toBeTruthy();
  view.rerender(review(edited, { ...receipt, diagnosticsId: "different" }, game));
  expect(chip().getAttribute("aria-label")).toContain("Run outcome uncertain");
  view.rerender(review(edited, { ...receipt, requestId: "other" }, game));
  expect(chip().getAttribute("aria-label")).toContain("Run outcome uncertain");
  expect(screen.getByText("Other request")).toBeTruthy();

  for (const state of [
    { status: "idle", turn: 1 },
    { status: "error", turn: 1 },
    { status: "ok" },
  ] as const) {
    view.rerender(review(edited, receipt, state));
    expect(check().closest("details")).toBeNull();
    expect(chip().getAttribute("aria-label")).toContain("The game may have started.");
    expect(draft().textContent).toContain("Game seed 789");
    expect(draft().textContent).toContain("Check Civ before starting a new game.");
    expect(draft().textContent).not.toContain("main menu");
  }
  view.rerender(review(edited, receipt, game));
  fireEvent.click(screen.getByText("History and diagnostics"));
  const release = holdReply();
  fireEvent.click(check());
  expect(screen.getByText("Waiting for a response…").closest("details")).toBeNull();
  await act(async () => release(new Response(null, { status: 503 })));
  expect(check().closest("details")).toBeNull();
  expect(await sent(5, "status")).toEqual(a);
  expect(request).toHaveBeenCalledTimes(6);
  expect(readRunSession()).toEqual(a);
});

it("keeps a different shared request separate from the checked draft attempt", async () => {
  const props = editor();
  const other = { ...uncertainRun("other"), host: "returned-true", settled: true } as const;
  const view = render(review(props, other));
  request.mockImplementationOnce(async (call) => {
    const { json } = await call.clone().json();
    return Response.json({
      json: { ...uncertainRun(json.requestId), setupWrites: "none", host: "withheld" },
    });
  });
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  const local = await screen.findByText(/^Check again to confirm/);
  expect(local.textContent).toBe("Check again to confirm the work has finished.");
  expect(screen.getByText("Other request")).toBeTruthy();
  expect(
    screen.getByText("The game acknowledged Start. The loaded map is unverified.")
  ).toBeTruthy();
  expect(screen.queryByText("attribution")).toBeNull();
  const attempt = await sent(0, "start");
  const own = { ...uncertainRun(attempt.requestId), settled: true, host: "returned-true" } as const;
  view.rerender(review(props, own));
  expect(screen.queryByText("Other request")).toBeNull();
  expect(local.textContent).not.toContain("acknowledged");
  request.mockResolvedValueOnce(Response.json({ json: own }));
  fireEvent.click(screen.getByRole("button", { name: "Check original attempt" }));
  const summary = await screen.findByText("Start acknowledged for this draft. Map unverified.");
  expect(summary.closest("details")).toBeNull();
  const history = screen.getByText("History and diagnostics");
  expect(history.closest("details")?.open).toBe(false);
  fireEvent.click(history);
  const original = screen.getByRole("region", { name: "Previous attempt" });
  expect(original.closest("details")?.open).toBe(true);
  expect(within(original).getByRole("status").textContent).toBe(
    "The game acknowledged Start. The loaded map is unverified."
  );
  expect(within(original).getByRole("button", { name: "Check original attempt" })).toBeTruthy();
  expect(await sent(1, "status")).toEqual(attempt);
  expect(request).toHaveBeenCalledTimes(2);
});

it("follows only the admitted pair to settlement and keeps uncertainty separate from a live turn", async () => {
  const input = editor();
  request.mockImplementationOnce(async (call) => {
    const { json } = await call.clone().json();
    return Response.json({ json: running(json.requestId) });
  });
  const view = render(review(input));
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  await screen.findByText(/^In progress/);
  const attempt = await sent(0, "start");
  const edited = { ...input, gameSeed: "789", authoringRevision: 3 };
  const game = { status: "ok", turn: 1 } as const;
  const terminal = hostUnknown(attempt.requestId);
  const check = () => screen.getByText("Check original attempt");
  for (const props of [
    review(edited, null, game),
    review(edited, { ...terminal, requestId: "other" }, game),
    review(edited, { ...terminal, diagnosticsId: "other" }, game),
    review(edited, { ...terminal, settled: undefined }, game),
    review({ ...edited, origin: null }, terminal, game),
    review({ ...edited, origin: { ...input.origin, serverStartedAt: "later" } }, terminal, game),
  ]) {
    view.rerender(props);
    expect(screen.getByText(/^In progress/)).toBeTruthy();
    expect(check().closest("details")).toBeNull();
  }
  view.rerender(review({ ...edited, origin: { ...input.origin } }, terminal, game));
  expect(screen.queryByText(/^In progress/)).toBeNull();
  expect(check().closest("details")?.open).toBe(false);
  expect(screen.getByText("Map unverified")).toBeTruthy();
  expect(screen.getByLabelText("Current draft").textContent).toContain("Draft changed");
  expect(screen.queryByRole("button", { name: "Play" })).toBeNull();

  // An absent shared row cannot erase the result or turn it into a successful Start.
  view.rerender(review(edited));
  expect(
    screen.getByText("Outcome uncertain. Setup commands ran. The game may have started.")
  ).toBeTruthy();
  expect(screen.getByLabelText("Current draft").textContent).toContain("Game seed 789");
  expect(screen.getByRole("button", { name: "Play" }).hasAttribute("disabled")).toBe(false);
  expect(readRunSession()).toEqual(attempt);
  expect(request).toHaveBeenCalledOnce();
  expect(input.setRunInGameOperation).toHaveBeenCalledOnce();
});

it("waits for the direct running receipt if settlement reaches Studio before the Start reply", async () => {
  const release = holdReply();
  const input = editor();
  const view = mount(input);
  let start!: Promise<void>;
  await act(async () => {
    start = view.result.current.handleRunInGame();
  });
  const attempt = await sent(0, "start");
  const terminal = hostUnknown(attempt.requestId);
  view.rerender({ ...input, runInGameOperation: terminal });
  expect(view.result.current.local.latest?.receipt).toBeUndefined();
  expect(view.result.current.canStart).toBe(false);
  await act(async () => {
    release(Response.json({ json: running(attempt.requestId) }));
    await start;
  });
  expect(view.result.current.local.latest?.receipt).toEqual(terminal);
  expect(view.result.current.canCancel).toBe(false);
  expect(view.result.current.canStart).toBe(true);
  view.rerender({
    ...input,
    runInGameRunning: true,
    runInGameOperation: { ...terminal, requestId: "other" },
  });
  expect(view.result.current.local.latest?.receipt).toEqual(terminal);
  expect(view.result.current.canStart).toBe(false);
  expect(request).toHaveBeenCalledOnce();
});

it("keeps an admitted Start in progress without a matching shared settlement until Check returns an outcome", async () => {
  request.mockImplementationOnce(async (call) => {
    const { json } = await call.clone().json();
    return Response.json({
      json: {
        ...running(json.requestId),
        phase: "admitting-config",
        setupWrites: "none",
        host: "withheld",
      },
    });
  });
  render(review(editor()));
  const start = screen.getByRole("button", { name: "Play" });
  fireEvent.click(start);
  const message = await screen.findByText(/^In progress\./);
  expect(message.textContent).toBe("In progress. Check this attempt again for an update.");
  expect(start.hasAttribute("disabled")).toBe(true);
  const attempt = await sent(0, "start");
  const check = screen.getByRole("button", { name: "Check original attempt" });
  request.mockResolvedValueOnce(
    Response.json({
      json: {
        ...running(attempt.requestId),
        phase: "starting-game",
        canCancel: false,
        setupWrites: "possible",
        host: "withheld",
      },
    })
  );
  fireEvent.click(check);
  const partial = await screen.findByText(/Setup may have changed/);
  expect(partial.textContent).toContain("In progress.");
  expect(partial.textContent).not.toContain("withheld");
  request.mockResolvedValueOnce(
    Response.json({
      json: {
        ...running(attempt.requestId),
        phase: "starting-game",
        canCancel: false,
        setupWrites: "observed",
        host: "unknown",
      },
    })
  );
  fireEvent.click(check);
  await screen.findByText(
    "In progress. Setup commands ran. The game may have started. Check this attempt again for an update."
  );
  request.mockResolvedValueOnce(Response.json({ json: hostUnknown(attempt.requestId) }));
  fireEvent.click(check);
  await screen.findByText("Outcome uncertain. Setup commands ran. The game may have started.");
  expect(
    screen.queryByText(/Install Civ VII Controller|Check that Civ VII Controller is enabled/)
  ).toBeNull();
  expect(await sent(1, "status")).toEqual(attempt);
  expect(await sent(2, "status")).toEqual(attempt);
  expect(await sent(3, "status")).toEqual(attempt);
  expect(request).toHaveBeenCalledTimes(4);
});

const withheldSummary = "Last Start withheld. No setup commands ran.";

it("keeps a missing Play after replacement and checks both restored attempts without replay", async () => {
  const { view, a, settled, revised } = await reviseAfterUncertainty();
  request.mockRejectedValueOnce(new Error("lost"));
  await act(async () => view.result.current.handleRunInGame());
  const b = await sent(2, "start");
  view.unmount();

  const edited = {
    ...revised,
    gameSeed: "321",
    origin: { ...revised.origin, serverStartedAt: "later" },
  };
  render(review(edited));
  const play = screen.getByRole("button", { name: "Play" });
  const check = screen.getByRole("button", { name: "Check latest attempt" });
  expect(play.getAttribute("aria-description")).toContain("Check latest attempt");
  expect(request).toHaveBeenCalledTimes(3);
  request.mockResolvedValueOnce(missingReceipt());
  fireEvent.click(check);
  await screen.findByText(/Only the original Studio session can withdraw/);
  expect(play.getAttribute("aria-description")).toContain("outcome is unknown");
  expect(screen.queryByRole("button", { name: "Withdraw pending request" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Cancel start" })).toBeNull();
  fireEvent.click(play);
  expect(await sent(3, "status")).toEqual(b);
  expect(request).toHaveBeenCalledTimes(4);
  expect(readRunSession()).toEqual({ previous: a, latest: b });

  // A missing receipt can still appear. An interrupted writer is not settlement either.
  request.mockResolvedValueOnce(
    Response.json({ json: { ...uncertainRun(b.requestId), safeFailureCategory: "ownership" } })
  );
  fireEvent.click(check);
  await screen.findByText(/If the original session stopped/);
  expect(play.hasAttribute("disabled")).toBe(true);
  expect(play.getAttribute("aria-description")).toContain("outcome is unknown");
  const found = { ...hostUnknown(b.requestId), diagnosticsId: `details-${b.requestId}` };
  request.mockResolvedValueOnce(Response.json({ json: found }));
  fireEvent.click(check);
  await screen.findByText(/The game may have started/);
  expect(await sent(4, "status")).toEqual(b);
  expect(await sent(5, "status")).toEqual(b);
  expect(play.hasAttribute("disabled")).toBe(true);
  expect(play.getAttribute("aria-description")).toContain("History and diagnostics");
  fireEvent.click(screen.getByText(/History and diagnostics/, { selector: "summary" }));
  request.mockResolvedValueOnce(Response.json({ json: settled }));
  fireEvent.click(screen.getByRole("button", { name: "Check original attempt" }));
  await waitFor(() => expect(play.hasAttribute("disabled")).toBe(false));
  expect(await sent(6, "status")).toEqual(a);
  expect(request).toHaveBeenCalledTimes(7);
  expect(screen.getByLabelText("Current draft").textContent).toContain("Game seed 321");
  expect(readRunSession()).toEqual({ previous: a, latest: b });
});

it("moves only the recovered refusal to History and starts the new draft on an explicit click", async () => {
  const { view, a, settled } = await reviseAfterUncertainty();
  request.mockRejectedValueOnce(new Error("lost reply"));
  await act(async () => view.result.current.handleRunInGame());
  const b = await sent(2, "start");
  view.unmount();

  const current = { ...editor(), gameSeed: "321" };
  const menu = render(review(current));
  const history = screen.getByText(/History and diagnostics · Check earlier attempt/);
  const details = history.closest("details");
  expect(details?.open).toBe(false);
  const check = screen.getByRole("button", { name: "Check latest attempt" });
  expect(check.closest("details")).toBeNull();
  expect(request).toHaveBeenCalledTimes(3);
  request.mockResolvedValueOnce(Response.json({ json: withheld(b.requestId) }));
  fireEvent.click(check);
  const summary = await screen.findByText(withheldSummary);
  expect(summary.closest("details")).toBeNull();
  expect(screen.getByText("Check latest attempt").closest("details")).toBe(details);
  expect(details?.open).toBe(false);
  const panel = screen.getByLabelText("Expanded game status");
  expect(panel.textContent).not.toMatch(/six slots|Add-Ons|setup is editable|ready/i);
  const start = "Play";
  expect(screen.getByRole("button", { name: start }).hasAttribute("disabled")).toBe(true);

  fireEvent.click(history);
  const latest = screen.getByRole("region", { name: "Latest attempt" });
  expect(latest.closest("details")).toBe(details);
  expect(within(latest).getByRole("status").textContent).toBe(
    "Start failed. No setup commands ran. The game start was withheld."
  );
  request.mockResolvedValueOnce(Response.json({ json: withheld(b.requestId) }));
  fireEvent.click(within(latest).getByRole("button", { name: "Check latest attempt" }));
  await within(latest).findByText(/Start failed/);
  expect(await sent(3, "status")).toEqual(b);
  expect(await sent(4, "status")).toEqual(b);
  expect(screen.getByRole("button", { name: start }).hasAttribute("disabled")).toBe(true);

  const previous = within(screen.getByRole("region", { name: "Previous attempt" }));
  request.mockResolvedValueOnce(Response.json({ json: settled }));
  fireEvent.click(previous.getByRole("button", { name: "Check original attempt" }));
  await previous.findByText(/The game may have started/);
  expect(await sent(5, "status")).toEqual(a);
  expect(readRunSession()).toEqual({ previous: a, latest: b });
  fireEvent.click(history);
  menu.rerender(review(current, null, { status: "ok", turn: 41 }));
  expect(screen.queryByText(withheldSummary)).toBeNull();
  expect(screen.getByText(/return to Civ’s main menu/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: start })).toBeNull();
  menu.rerender(review(current, null, { status: "error", turn: 41 }));
  expect(screen.getByText(withheldSummary)).toBeTruthy();
  expect(screen.getByRole("region", { name: "Current draft" }).textContent).toContain(
    "Game seed 321"
  );
  expect(request).toHaveBeenCalledTimes(6);
  request.mockRejectedValueOnce(new Error("lost reply"));
  fireEvent.click(screen.getByRole("button", { name: start }));
  await screen.findByText(/Run in Game status unknown/);
  const c = await sent(6, "start");
  expect([a.requestId, b.requestId]).not.toContain(c.requestId);
  expect(c).toEqual({ ...b, gameSeed: 321, requestId: c.requestId });
  expect(request).toHaveBeenCalledTimes(7);
});

it.each([
  { settled: undefined },
  { setupWrites: undefined },
  { host: undefined },
  { setupWrites: "possible" },
  { setupWrites: "observed" },
  { host: "unknown" },
  { status: "uncertain", phase: "uncertain" },
  {
    status: "cancelled",
    phase: "cancelled",
    safeFailureCategory: "operation-cancelled",
    recoveryActions: [],
  },
  { safeFailureCategory: undefined },
  { safeFailureCategory: "deployment" },
])("keeps the original check in front for %j", async (change) => {
  request.mockImplementationOnce(async (call) => {
    const { json } = await call.clone().json();
    return Response.json({ json: { ...withheld(json.requestId), ...change } });
  });
  render(review(editor()));
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  const message = await screen.findByText(/Start failed|Cancelled|Outcome uncertain/);
  expect(message.closest("details")).toBeNull();
  expect(screen.queryByText(withheldSummary)).toBeNull();
  expect(
    screen.getByRole("button", { name: "Check original attempt" }).closest("details")
  ).toBeNull();
  expect(request).toHaveBeenCalledOnce();
});

it("keeps both requests recoverable when A's second status arrives during B and the author edits C", async () => {
  const { view, a, settled, revised } = await reviseAfterUncertainty();
  const replyA = holdReply();
  let checking!: Promise<void>;
  await act(async () => {
    checking = view.result.current.checkRunInGame();
  });
  expect(await sent(2, "status")).toEqual(a);
  const replyB = holdReply();
  let starting!: Promise<void>;
  await act(async () => {
    starting = view.result.current.handleRunInGame();
  });
  const b = await sent(3, "start");
  expect(b.requestId).not.toBe(a.requestId);
  expect(b).toEqual({ ...a, requestId: b.requestId, gameSeed: 789 });
  const editing = { ...revised, gameSeed: "901", authoringRevision: 4 };
  view.rerender(editing);
  await act(async () => {
    replyA(Response.json({ json: settled }));
    await checking;
  });
  expect(view.result.current.canStart).toBe(false);
  expect(view.result.current.local.previous).toMatchObject({ attempt: a, receipt: settled });
  expect(view.result.current.local.latest?.attempt).toEqual(b);
  expect(view.result.current.local.latest?.receipt).toBeUndefined();
  await act(async () => view.result.current.handleRunInGame());
  expect(request).toHaveBeenCalledTimes(4);
  view.unmount();
  const { result } = mount({
    ...editing,
    origin: { serverInstanceId: "second", serverStartedAt: "later" },
  });
  const statusB = {
    ...settled,
    requestId: b.requestId,
    diagnosticsId: "details-b",
    safeFailureCategory: "attribution",
    host: "returned-true",
  };
  await act(async () => {
    replyB(Response.json({ json: statusB }));
    await starting;
  });
  expect(result.current.local.latest?.receipt).toBeUndefined();
  expect(request).toHaveBeenCalledTimes(4);
  request.mockResolvedValueOnce(Response.json({ json: statusB }));
  await act(async () => result.current.checkRunInGame());
  expect(await sent(4, "status")).toEqual(b);
  expect(result.current.canStart).toBe(false);
  request.mockResolvedValueOnce(Response.json({ json: settled }));
  await act(async () => result.current.checkPreviousRun());
  expect(await sent(5, "status")).toEqual(a);
  expect(result.current.local.previous).toMatchObject({ attempt: a, receipt: settled });
  expect(result.current.local.latest).toMatchObject({ attempt: b, receipt: statusB });
  expect(result.current.canStart).toBe(true);
  expect(request).toHaveBeenCalledTimes(6);
});

it("recovers late B after another writer refused one delivery and the first lookup missed", async () => {
  const { view, a, revised, settled } = await reviseAfterUncertainty();
  // One delivery raced another writer. A copy of the same Start can still be in transit.
  request.mockImplementationOnce(async (call) => {
    const { json } = await call.clone().json();
    return Response.json(
      {
        json: {
          defined: true,
          code: "CONFLICT",
          message: "writer busy",
          data: {
            requestId: json.requestId,
            beforeWrite: true,
            safeFailureCategory: "ownership",
            recoveryActions: [],
          },
        },
      },
      { status: 409 }
    );
  });
  await act(async () => view.result.current.handleRunInGame());
  const b = await sent(2, "start");
  expect(b.requestId).not.toBe(a.requestId);
  expect(revised.setLocalError).toHaveBeenLastCalledWith(
    expect.stringContaining("Another operation")
  );
  expect(view.result.current.canStart).toBe(false);
  view.unmount();

  const editing = { ...revised, gameSeed: "901", authoringRevision: 4 };
  const reloaded = mount(editing);
  request.mockResolvedValueOnce(
    Response.json(
      { json: { defined: true, code: "NOT_FOUND", message: "missing" } },
      { status: 404 }
    )
  );
  await act(async () => reloaded.result.current.checkRunInGame());
  expect(await sent(3, "status")).toEqual(b);
  expect(editing.setLocalError).toHaveBeenLastCalledWith(expect.stringContaining("No matching"));
  expect(reloaded.result.current.canCancel).toBe(false);
  await act(async () => reloaded.result.current.cancelRunInGame());
  // Even after recovering A, the miss for B cannot authorize C.
  request.mockResolvedValueOnce(Response.json({ json: settled }));
  await act(async () => reloaded.result.current.checkPreviousRun());
  expect(await sent(4, "status")).toEqual(a);
  expect(reloaded.result.current.canStart).toBe(false);
  await act(async () => reloaded.result.current.handleRunInGame());
  expect(request).toHaveBeenCalledTimes(5);

  const late = { ...hostUnknown(b.requestId), diagnosticsId: "details-b" };
  request.mockResolvedValueOnce(Response.json({ json: late }));
  await act(async () => reloaded.result.current.checkRunInGame());
  expect(await sent(5, "status")).toEqual(b);
  expect(reloaded.result.current.local.latest).toMatchObject({ attempt: b, receipt: late });
  expect(reloaded.result.current.local.previous).toMatchObject({ attempt: a, receipt: settled });
  expect(reloaded.result.current.canStart).toBe(true);
  expect(request).toHaveBeenCalledTimes(6);
});

it("restores only the original request across reload and daemon restart, then checks before exact cancel", async () => {
  const { view, attempt } = await lostLaunch();
  view.unmount();
  const other = {
    ...editor(),
    seed: "789",
    origin: { serverInstanceId: "replacement", serverStartedAt: "later" },
  };
  const { result } = mount(other);
  expect(result.current.runAttempt).toEqual(attempt);
  expect(result.current.runReceipt).toBeUndefined();
  expect(request).toHaveBeenCalledOnce();
  await act(async () => result.current.handleRunInGame());
  await act(async () => result.current.cancelRunInGame());
  expect(request).toHaveBeenCalledOnce();
  request.mockResolvedValueOnce(Response.json({ json: running(attempt.requestId) }));
  await act(async () => result.current.checkRunInGame());
  expect(await sent(1, "status")).toEqual(attempt);
  expect(result.current.runReceipt).toEqual(running(attempt.requestId));
  expect(other.setRunInGameSnapshot).not.toHaveBeenCalled();
  const active = running("another-operation");
  expect(other.setRunInGameOperation.mock.calls[0]?.[0](active)).toBe(active);
  request.mockResolvedValueOnce(
    Response.json({
      json: {
        ...running(attempt.requestId),
        status: "cancelled",
        phase: "cancelled",
        safeFailureCategory: "operation-cancelled",
      },
    })
  );
  await act(async () => result.current.cancelRunInGame());
  expect(await sent(2, "cancel")).toEqual(attempt);
  expect(result.current.runReceipt?.status).toBe("cancelled");
  await act(async () => result.current.cancelRunInGame());
  expect(request).toHaveBeenCalledTimes(3);
  expect(other.setRunInGameSnapshot).not.toHaveBeenCalled();
});

it("recovers an acknowledgement against the submitted revision after further edits", async () => {
  const { view, props, attempt } = await lostLaunch();
  view.rerender({ ...props, seed: "321", gameSeed: "555", authoringRevision: 3 });
  request.mockResolvedValueOnce(Response.json({ json: running(attempt.requestId) }));
  await act(async () => view.result.current.checkRunInGame());
  expect(await sent(1, "status")).toEqual(attempt);
  const { requestId, origin, ...launchEnvelope } = attempt;
  expect(origin).toEqual(props.origin);
  expect(props.setRunInGameSnapshot).toHaveBeenCalledWith({
    requestId,
    authoringRevision: 2,
    launchEnvelope,
  });
});

it.each([
  [404, "NOT_FOUND", "No matching"],
  [410, "GONE", "expired"],
] as const)("never infers settlement or live cancellation from %s", async (status, code, copy) => {
  const { view, props, attempt } = await lostLaunch();
  request.mockResolvedValueOnce(
    Response.json({ json: { defined: true, code, message: "private-sentinel" } }, { status })
  );
  await act(async () => view.result.current.checkRunInGame());
  expect(props.setLocalError).toHaveBeenLastCalledWith(expect.stringContaining(copy));
  expect(view.result.current.canWithdraw).toBe(status === 404);
  await act(async () => view.result.current.cancelRunInGame());
  await act(async () => view.result.current.handleRunInGame());
  expect(request).toHaveBeenCalledTimes(2);
  expect(readRunSession()).toEqual(attempt);
  expect(props.setRunInGameOperation).not.toHaveBeenCalled();
});

it.each([true, false])(
  "only describes a correlated conflict and retains the slot (matches=%s)",
  async (matches) => {
    request.mockImplementationOnce(async (call) => {
      const { json } = await call.clone().json();
      return Response.json(
        {
          json: {
            defined: true,
            code: "CONFLICT",
            message: "private-sentinel",
            data: {
              requestId: matches ? json.requestId : "different",
              beforeWrite: true,
              safeFailureCategory: "ownership",
              recoveryActions: [],
            },
          },
        },
        { status: 409 }
      );
    });
    const props = editor();
    const { result } = mount(props);
    await act(async () => result.current.handleRunInGame());
    expect(props.setLocalError).toHaveBeenLastCalledWith(
      expect.stringContaining(matches ? "Another operation" : "status unknown")
    );
    expect(readRunSession()).toEqual(await sent(0, "start"));
    expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  }
);

it("refuses a mismatched acknowledgement and never promotes it to a cancellation target", async () => {
  request.mockResolvedValueOnce(Response.json({ json: running("other") }));
  const props = editor();
  const { result } = mount(props);
  await act(async () => result.current.handleRunInGame());
  await act(async () => result.current.cancelRunInGame());
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledOnce();
  expect(readRunSession()).toEqual(await sent(0, "start"));
});

it.each(["invalid", "null", '{"requestId":"forged"}'])(
  "fails closed on malformed session %s",
  async (raw) => {
    sessionStorage.setItem(key, raw);
    const { result } = mount();
    await act(async () => result.current.handleRunInGame());
    await act(async () => result.current.checkRunInGame());
    await act(async () => result.current.cancelRunInGame());
    expect(request).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(key)).toBe(raw);
    expect(result.current.runAttempt).toBe("unavailable");
  }
);

it.each(["read", "quota", "dropped", "disconnected"])(
  "does not dispatch when persistence or identity fails (%s)",
  async (failure) => {
    const deny = () => {
      throw new Error("private-sentinel");
    };
    if (failure === "read") vi.spyOn(Storage.prototype, "getItem").mockImplementation(deny);
    if (failure === "quota") vi.spyOn(Storage.prototype, "setItem").mockImplementation(deny);
    if (failure === "dropped") vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {});
    const props = editor();
    const { result } = mount({
      ...props,
      origin: failure === "disconnected" ? null : props.origin,
    });
    await act(async () => result.current.handleRunInGame());
    expect(request).not.toHaveBeenCalled();
    expect(props.setLocalError).toHaveBeenCalled();
    expect(JSON.stringify(props.toast.mock.calls)).not.toContain("private-sentinel");
  }
);

it("does not adopt a late reply after another submission replaces the session", async () => {
  const { view, props, attempt } = await lostLaunch();
  const replacement = { ...attempt, gameSeed: 42 };
  request.mockImplementationOnce(async () => {
    sessionStorage.setItem(key, JSON.stringify(replacement));
    return Response.json({ json: running(attempt.requestId) });
  });
  await act(async () => view.result.current.checkRunInGame());
  await act(async () => view.result.current.cancelRunInGame());
  expect(readRunSession()).toEqual(replacement);
  expect(request).toHaveBeenCalledTimes(2);
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(props.setRunInGameOperation).not.toHaveBeenCalled();
});

it("keeps indeterminate dispatch read-only even when the draft changes", async () => {
  const { view, props, attempt } = await lostLaunch();
  request.mockResolvedValueOnce(
    Response.json({
      json: {
        ...running(attempt.requestId),
        status: "uncertain",
        phase: "uncertain",
        safeFailureCategory: "runtime-control",
        recoveryActions: ["retry-status"],
      },
    })
  );
  await act(async () => view.result.current.checkRunInGame());
  view.rerender({ ...props, seed: "111", authoringRevision: 5 });
  await act(async () => view.result.current.handleRunInGame());
  await act(async () => view.result.current.cancelRunInGame());
  expect(view.result.current.runReceipt?.status).toBe("uncertain");
  expect(request).toHaveBeenCalledTimes(2);
  expect(readRunSession()).toEqual(attempt);
});

it("requires fresh status after a lost cancellation and ignores stale callbacks", async () => {
  const { view, attempt } = await lostLaunch();
  request.mockResolvedValueOnce(Response.json({ json: running(attempt.requestId) }));
  await act(async () => view.result.current.checkRunInGame());
  const cancel = view.result.current.cancelRunInGame;
  request.mockRejectedValueOnce(new Error("lost cancel"));
  await act(async () => {
    await cancel();
    await cancel();
  });
  await act(async () => cancel());
  await act(async () => view.result.current.cancelRunInGame());
  expect(request).toHaveBeenCalledTimes(3);
  expect(await sent(2, "cancel")).toEqual(attempt);
  expect(view.result.current.runReceipt).toBeUndefined();
  expect(readRunSession()).toEqual(attempt);
});

it("does not let an earlier render launch after the authenticated connection is lost", async () => {
  const view = mount();
  const launch = view.result.current.handleRunInGame;
  view.rerender({ ...editor(), origin: null });
  await act(async () => launch());
  expect(request).not.toHaveBeenCalled();
  expect(readRunSession()).toBeNull();
});

it("refuses an otherwise complete saved attempt carrying extra authority or nonnumeric seeds", async () => {
  const { view, attempt } = await lostLaunch();
  view.unmount();
  for (const altered of [
    { ...attempt, actor: "other" },
    { ...attempt, seed: "123" },
    { ...attempt, requestId: "not-a-uuid" },
  ]) {
    sessionStorage.setItem(key, JSON.stringify(altered));
    const restored = mount();
    expect(restored.result.current.runAttempt).toBe("unavailable");
    await act(async () => restored.result.current.checkRunInGame());
    await act(async () => restored.result.current.handleRunInGame());
    restored.unmount();
  }
  expect(request).toHaveBeenCalledOnce();
});

it("pairs a successful start with the exact numeric attempt stored before the first fetch", async () => {
  let atDispatch;
  request.mockImplementationOnce(async (call) => {
    atDispatch = readRunSession();
    return Response.json({ json: running((await call.clone().json()).json.requestId) });
  });
  const props = editor();
  const { result } = mount(props);
  await act(async () => result.current.handleRunInGame());
  const attempt = await sent(0, "start");
  expect(atDispatch).toEqual(attempt);
  const { origin, requestId, ...launchEnvelope } = attempt;
  expect(origin).toEqual(props.origin);
  expect(result.current.runReceipt).toEqual(running(requestId));
  expect(props.setRunInGameSnapshot).toHaveBeenCalledWith({
    requestId,
    authoringRevision: props.authoringRevision,
    launchEnvelope,
  });
});

it("drops a start response delivered after the submitting editor unmounts", async () => {
  const props = editor();
  const view = mount(props);
  let respond: (value: Response) => void;
  request.mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      respond = resolve;
    })
  );
  let pending: Promise<void> | undefined;
  await act(async () => {
    pending = view.result.current.handleRunInGame();
  });
  const attempt = await sent(0, "start");
  view.unmount();
  const next = mount();
  await act(async () => {
    respond(Response.json({ json: running(attempt.requestId) }));
    await pending;
  });
  expect(next.result.current.runAttempt).toEqual(attempt);
  expect(next.result.current.runReceipt).toBeUndefined();
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(props.setRunInGameOperation).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledOnce();
});

function hostUnknown(requestId: string) {
  return {
    requestId,
    diagnosticsId: "details",
    status: "uncertain",
    phase: "uncertain",
    safeFailureCategory: "runtime-control",
    setupWrites: "observed",
    host: "unknown",
    settled: true,
    recoveryActions: ["retry-status"],
  } satisfies RunInGameOperationStatus;
}

it("requires exact settlement before a fresh game and preserves both submissions across reload", async () => {
  const { view, attempt: a, props } = await lostLaunch();
  const result = view.result;
  view.rerender({ ...props, gameSeed: "789", authoringRevision: 3 });
  const settled = hostUnknown(a.requestId);
  request.mockResolvedValueOnce(
    Response.json({ json: { ...settled, settled: undefined, safeFailureCategory: "ownership" } })
  );
  await act(async () => result.current.checkRunInGame());
  expect(result.current.canStart).toBe(false);
  await act(async () => result.current.handleRunInGame());
  expect(request).toHaveBeenCalledTimes(2);
  request.mockResolvedValueOnce(Response.json({ json: settled }));
  await act(async () => result.current.checkRunInGame());
  expect(result.current.canStart).toBe(true);
  request.mockRejectedValueOnce(new Error("reply dropped"));
  await act(async () => result.current.handleRunInGame());
  const b = await sent(3, "start");
  expect(b).toEqual({ ...a, requestId: b.requestId, gameSeed: 789 });
  expect(b.requestId).not.toEqual(a.requestId);
  expect(readRunSession()).toEqual({ previous: a, latest: b });
  expect(result.current.local.previous?.receipt).toEqual(settled);
  expect(result.current.canStart).toBe(false);
  view.unmount();
  const next = editor();
  const restored = mount({ ...next, gameSeed: "-12" });
  expect(restored.result.current.runAttempt).toEqual(b);
  expect(restored.result.current.canStart).toBe(false);
  request.mockResolvedValueOnce(Response.json({ json: settled }));
  await act(async () => restored.result.current.checkPreviousRun());
  expect(await sent(4, "status")).toEqual(a);
  expect(restored.result.current.local.previous?.receipt).toEqual(settled);
  expect(restored.result.current.runAttempt).toEqual(b);
  expect(restored.result.current.runReceipt).toBeUndefined();
  expect(next.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(next.setRunInGameOperation).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(5);
});

it("keeps settled A when the tab cannot store B", async () => {
  const { view, attempt, props } = await lostLaunch();
  const settled = hostUnknown(attempt.requestId);
  request.mockResolvedValueOnce(Response.json({ json: settled }));
  await act(async () => view.result.current.checkRunInGame());
  view.rerender({ ...props, gameSeed: "789" });
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new Error("quota");
  });
  await act(async () => view.result.current.handleRunInGame());
  expect(readRunSession()).toEqual(attempt);
  expect(view.result.current.local.latest?.receipt).toEqual(settled);
  expect(request).toHaveBeenCalledTimes(2);
});

it.each([
  [409, "CONFLICT", "ownership", false],
  [503, "SERVICE_UNAVAILABLE", "dependency-unavailable", false],
  [400, "BAD_REQUEST", "ownership", false],
  [400, "BAD_REQUEST", "request-validation", true],
] as const)(
  "retains A and only releases B on deterministic validation (%s, %s, %s)",
  async (status, code, safeFailureCategory, invalid) => {
    const { view, attempt, props } = await lostLaunch();
    const settled = hostUnknown(attempt.requestId);
    request.mockResolvedValueOnce(Response.json({ json: settled }));
    await act(async () => view.result.current.checkRunInGame());
    view.rerender({ ...props, gameSeed: "789" });
    request.mockImplementationOnce(async (call) => {
      const { json } = await call.clone().json();
      return Response.json(
        {
          json: {
            defined: true,
            code,
            message: "private",
            data: {
              requestId: json.requestId,
              beforeWrite: true,
              safeFailureCategory,
              recoveryActions: [],
            },
          },
        },
        { status }
      );
    });
    await act(async () => view.result.current.handleRunInGame());
    const b = await sent(2, "start");
    expect(readRunSession()).toEqual(invalid ? attempt : { previous: attempt, latest: b });
    expect(view.result.current.local[invalid ? "latest" : "previous"]?.receipt).toEqual(settled);
    expect(view.result.current.canStart).toBe(invalid);
    expect(view.result.current.canCancel).toBe(false);
    expect(request).toHaveBeenCalledTimes(3);
  }
);

it.each([undefined, false])(
  "blocks cancellation without fresh positive eligibility (%s)",
  async (canCancel) => {
    const { view, attempt, props } = await lostLaunch();
    request.mockResolvedValueOnce(
      Response.json({ json: { ...running(attempt.requestId), canCancel } })
    );
    await act(async () => view.result.current.checkRunInGame());
    await act(async () => view.result.current.cancelRunInGame());
    expect(request).toHaveBeenCalledTimes(2);
    request.mockResolvedValueOnce(Response.json({ json: running(attempt.requestId) }));
    await act(async () => view.result.current.checkRunInGame());
    expect(view.result.current.canCancel).toBe(true);
    view.rerender({ ...props, origin: { serverInstanceId: "new", serverStartedAt: "later" } });
    await act(async () => view.result.current.cancelRunInGame());
    expect(request).toHaveBeenCalledTimes(3);
  }
);

function missingReceipt() {
  return Response.json(
    { json: { defined: true, code: "NOT_FOUND", message: "No receipt" } },
    { status: 404 }
  );
}

it("offers withdrawal only after an exact miss on the original uninterrupted connection", async () => {
  const { view, props, attempt } = await lostLaunch();
  await act(async () => view.result.current.withdrawRunInGame());
  expect(request).toHaveBeenCalledOnce();
  request.mockResolvedValueOnce(missingReceipt());
  await act(async () => view.result.current.checkRunInGame());
  expect(view.result.current.canWithdraw).toBe(true);
  expect(view.result.current.canCancel).toBe(false);
  const stale = view.result.current.withdrawRunInGame;
  for (const origin of [
    null,
    { ...props.origin },
    { ...props.origin, serverStartedAt: "other" },
    { ...props.origin, serverInstanceId: "other" },
  ]) {
    view.rerender({ ...props, origin });
    await act(async () => stale());
    await act(async () => view.result.current.withdrawRunInGame());
    expect(view.result.current.canWithdraw).toBe(false);
  }
  expect(request).toHaveBeenCalledTimes(2);
  request.mockResolvedValueOnce(missingReceipt());
  await act(async () => view.result.current.checkRunInGame());
  await act(async () => view.result.current.withdrawRunInGame());
  expect(request).toHaveBeenCalledTimes(3);
  expect(readRunSession()).toEqual(attempt);
});

it("does not convert conditional withdrawal into a live abort when Start wins", async () => {
  const { view, attempt } = await lostLaunch();
  request.mockResolvedValueOnce(missingReceipt());
  await act(async () => view.result.current.checkRunInGame());
  request.mockResolvedValueOnce(Response.json({ json: running(attempt.requestId) }));
  await act(async () => view.result.current.withdrawRunInGame());
  expect(await sent(2, "cancel")).toEqual({ ...attempt, condition: "only-if-unadmitted" });
  expect(readRunSession()).toEqual(attempt);
  expect(view.result.current.runReceipt?.status).toBe("running");
  await act(async () => view.result.current.withdrawRunInGame());
  await act(async () => view.result.current.cancelRunInGame());
  expect(request).toHaveBeenCalledTimes(3);
  request.mockResolvedValueOnce(Response.json({ json: running(attempt.requestId) }));
  await act(async () => view.result.current.checkRunInGame());
  expect(await sent(3, "status")).toEqual(attempt);
  expect(view.result.current.canCancel).toBe(true);
  request.mockResolvedValueOnce(
    Response.json({ json: { ...running(attempt.requestId), canCancel: false } })
  );
  await act(async () => view.result.current.cancelRunInGame());
  expect(await sent(4, "cancel")).toEqual(attempt);
});

it.each(["lost", "busy", "gone", "wrong", "unsettled"])(
  "keeps B beside A after %s withdrawal evidence",
  async (fault) => {
    const { view, props, attempt: a } = await lostLaunch();
    const original = hostUnknown(a.requestId);
    request.mockResolvedValueOnce(Response.json({ json: original }));
    await act(async () => view.result.current.checkRunInGame());
    view.rerender({ ...props, gameSeed: "789" });
    request.mockRejectedValueOnce(new Error("lost"));
    await act(async () => view.result.current.handleRunInGame());
    const b = await sent(2, "start");
    request.mockResolvedValueOnce(missingReceipt());
    await act(async () => view.result.current.checkRunInGame());
    expect(await sent(3, "status")).toEqual(b);
    const cancelled = {
      ...hostUnknown(b.requestId),
      status: "cancelled",
      phase: "cancelled",
      safeFailureCategory: "operation-cancelled",
      setupWrites: "none",
      host: "withheld",
      recoveryActions: [],
    };
    if (fault === "lost") request.mockRejectedValueOnce(new Error("lost"));
    else
      request.mockResolvedValueOnce(
        fault === "busy"
          ? missingReceipt()
          : fault === "gone"
            ? Response.json(
                { json: { defined: true, code: "GONE", message: "expired" } },
                { status: 410 }
              )
            : Response.json({
                json: fault === "wrong" ? original : { ...cancelled, settled: undefined },
              })
      );
    await act(async () => view.result.current.withdrawRunInGame());
    expect(await sent(4, "cancel")).toEqual({ ...b, condition: "only-if-unadmitted" });
    expect(view.result.current.canWithdraw).toBe(false);
    expect(view.result.current.canStart).toBe(false);
    expect(view.result.current.local.previous?.receipt).toEqual(original);
    expect(readRunSession()).toEqual({ previous: a, latest: b });
    await act(async () => view.result.current.handleRunInGame());
    await act(async () => view.result.current.withdrawRunInGame());
    expect(request).toHaveBeenCalledTimes(5);
    request.mockResolvedValueOnce(Response.json({ json: cancelled }));
    await act(async () => view.result.current.checkRunInGame());
    expect(await sent(5, "status")).toEqual(b);
    expect(view.result.current.canStart).toBe(true);
    expect(request).toHaveBeenCalledTimes(6);
  }
);

it("compares both submitted drafts across a river-density edit, revert and reload without sending", async () => {
  const { view, props, attempt: a } = await lostLaunch();
  expect(view.result.current.latestRelation).toBe("matches");
  const config = props.canonicalConfig.config;
  const stage = config["hydrology-hydrography"];
  if (!isPlainObject(stage)) throw new Error("Expected Standard hydrology");
  const changed = replaceCanonicalConfig(props.canonicalConfig, {
    ...config,
    "hydrology-hydrography": { ...stage, knobs: { riverDensity: "dense" } },
  });
  if (!changed) throw new Error("Expected an admitted river edit");
  const edited = { ...props, canonicalConfig: changed, authoringRevision: 3 };
  view.rerender(edited);
  expect(view.result.current.latestRelation).toBe("different");
  request.mockResolvedValueOnce(Response.json({ json: hostUnknown(a.requestId) }));
  await act(async () => view.result.current.checkRunInGame());
  request.mockRejectedValueOnce(new Error("lost"));
  await act(async () => view.result.current.handleRunInGame());
  const b = await sent(2, "start");
  expect(b).toEqual({ ...a, requestId: b.requestId, canonicalConfig: changed });
  expect(view.result.current.latestRelation).toBe("matches");
  expect(view.result.current.previousRelation).toBe("different");
  const reverted = {
    ...props,
    authoringRevision: 4,
    seed: " 0123 ",
    gameSeed: "-0456",
    canonicalConfig: {
      ...props.canonicalConfig,
      config: Object.fromEntries(Object.entries(config).reverse()),
    },
  };
  view.rerender(reverted);
  expect(view.result.current.latestRelation).toBe("different");
  expect(view.result.current.previousRelation).toBe("matches");
  view.unmount();
  const restored = mount({
    ...edited,
    authoringRevision: 0,
    origin: { serverInstanceId: "new", serverStartedAt: "later" },
  });
  expect(restored.result.current.latestRelation).toBe("matches");
  expect(restored.result.current.previousRelation).toBe("different");
  expect(restored.result.current.canStart).toBe(false);
  for (const invalid of [
    { seed: "" },
    { gameSeed: "-" },
    { canonicalConfig: { ...changed, config: {} } },
  ]) {
    restored.rerender({ ...edited, ...invalid });
    expect(restored.result.current.draftInvalid).toBe(true);
    expect(restored.result.current.latestRelation).toBe("invalid");
    expect(restored.result.current.previousRelation).toBe("invalid");
  }
  restored.rerender({ ...edited, worldSettings: { ...edited.worldSettings, playerCount: 4 } });
  expect(restored.result.current.latestRelation).toBe("different");
  restored.rerender({ ...edited, setupConfig: { ...edited.setupConfig, mapScript: "other.js" } });
  expect(restored.result.current.latestRelation).toBe("different");
  expect(readRunSession()).toEqual({ previous: a, latest: b });
  expect(request).toHaveBeenCalledTimes(3);
});
