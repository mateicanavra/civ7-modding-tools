// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BrowserRunEvent, BrowserRunRequest } from "@/browser-runner/protocol";
import { useBrowserRunner } from "@/features/browserRunner/useBrowserRunner";
import { createWorkerClient } from "@/features/browserRunner/workerClient";
import { getRecipeDefaultCanonicalConfig } from "@/features/configAuthoring/canonicalConfig";
import { getVizStore } from "@/features/viz/vizStore";
import { getRecipeArtifacts } from "@/recipes/catalog";
import { TEST_BROWSER_RUN_INITIAL_SETUP } from "../setup";

const inputs = {
  canonicalConfig: getRecipeDefaultCanonicalConfig("standard"),
  initialSetup: TEST_BROWSER_RUN_INITIAL_SETUP,
};

class Pipeline {
  postMessage = vi.fn<(request: BrowserRunRequest) => void>();
  terminate = vi.fn();
  onmessage?: (event: { data: BrowserRunEvent }) => void;
  onerror?: (error: unknown) => void;
  onmessageerror?: (error: unknown) => void;

  identity(index = 0) {
    const call = this.postMessage.mock.calls[index];
    if (!call) throw new Error("Missing preview request");
    const [{ runToken, generation }] = call;
    return { runToken, generation };
  }
}

describe("preview worker lifetime", () => {
  let pipeline: Pipeline;
  const handlers = () => ({ onEvent: vi.fn(), onError: vi.fn() });

  beforeEach(() => {
    pipeline = new Pipeline();
    vi.stubGlobal(
      "Worker",
      vi.fn(function () {
        return pipeline;
      })
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("compares only accepted finishes, even when a canceled preview posts a late result", async () => {
    const canonicalConfig = getRecipeDefaultCanonicalConfig("orison-heartlands");
    const request = { ...inputs, canonicalConfig };
    const graph = await getRecipeArtifacts(canonicalConfig.recipe).loadDag();
    const { result, unmount } = renderHook(() =>
      useBrowserRunner({ enabled: true, onVizEvent: vi.fn() })
    );
    const start = (mapSeed: number = request.initialSetup.mapSeed) =>
      act(() =>
        result.current.actions.start({
          ...request,
          initialSetup: { ...request.initialSetup, mapSeed },
        })
      );
    const finish = (index: number) =>
      act(() =>
        pipeline.onmessage?.({
          data: {
            ...pipeline.identity(index),
            type: "run.finished",
            evidence: { source: "headless", unavailable: [] },
            inspection: {
              grid: {
                width: 1,
                height: 1,
                wrap: false,
                cells: [{ ground: "flat", biome: "grassland" }],
              },
              defaultLensId: "rain",
              lenses: [
                {
                  id: "rain",
                  name: "Rain",
                  note: "",
                  legend: [],
                  options: {},
                  readings: { values: [String(index)], indices: new Uint32Array([0]) },
                },
              ],
            },
            inputs: { graph, settings: canonicalConfig.config, steps: [] },
          },
        })
      );
    start();
    finish(0);
    expect(result.current.state.impact?.generation).toBe(1);
    act(() => result.current.baselines!.pin());
    start();
    act(() => result.current.actions.cancel());
    finish(1);
    expect(result.current.state.impact).toBeUndefined();
    start();
    finish(1);
    finish(3);
    expect(result.current.state.impact).toMatchObject({
      generation: 3,
      comparison: { generation: 1, edits: [] },
    });
    start();
    finish(4);
    expect(result.current.state.impact?.comparison?.generation).toBe(1);
    act(() => result.current.baselines!.pin());
    expect(result.current.baselines?.pins.map((pin) => pin.generation)).toEqual([1, 4]);
    expect(result.current.state.impact?.comparison).toBeUndefined();
    start();
    finish(5);
    expect(result.current.state.impact?.comparison?.generation).toBe(4);
    act(() => result.current.baselines!.choose(1));
    expect(result.current.state.impact?.comparison?.generation).toBe(1);
    expect(pipeline.postMessage).toHaveBeenCalledTimes(6);
    act(() => result.current.baselines!.remove());
    expect(result.current.state.impact?.comparison?.generation).toBe(4);
    start(request.initialSetup.mapSeed + 1);
    finish(6);
    expect(result.current.baselines?.reference?.lenses[0].readings.values).toEqual(["4"]);
    expect(result.current.state.impact?.comparison).toBeUndefined();
    act(() => result.current.baselines!.pin());
    start();
    finish(7);
    expect(result.current.state.impact?.comparison).toBeUndefined();
    act(() => result.current.baselines!.choose(4));
    expect(result.current.state.impact?.comparison?.generation).toBe(4);
    act(() => result.current.baselines!.pin());
    start();
    finish(8);
    act(() => result.current.baselines!.pin());
    expect(result.current.baselines?.atLimit).toBe(true);
    start();
    finish(9);
    act(() => result.current.baselines!.pin());
    expect(result.current.baselines?.pins.map((pin) => pin.generation)).toEqual([4, 6, 7, 8]);
    act(() => result.current.actions.start({ ...request, documentGeneration: 42 }));
    finish(10);
    expect(result.current.state.impact?.comparison).toBeUndefined();
    expect(result.current.baselines?.pins).toEqual([]);
    unmount();
  });

  it("discards partial and queued frames on interruption and flushes the retry on finish", () => {
    vi.useFakeTimers();
    const viz = getVizStore();
    const { result, unmount } = renderHook(() =>
      useBrowserRunner({ enabled: true, onVizEvent: viz.ingest })
    );
    function start(index: number) {
      result.current.actions.start(inputs);
      const id = pipeline.identity(index);
      pipeline.onmessage?.({
        data: { type: "run.started", ...id, runId: String(index), planFingerprint: "plan" },
      });
      return id;
    }
    try {
      act(() => {
        const id = start(0);
        vi.runAllTimers();
        expect(viz.getSnapshot().streamManifest?.runId).toBe("0");
        pipeline.onmessage?.({ data: { type: "run.canceled", ...id } });
      });
      expect(viz.getSnapshot().streamManifest).toBeNull();
      act(() => {
        const id = start(1);
        pipeline.onmessage?.({ data: { type: "run.error", ...id, message: "failed" } });
        vi.runAllTimers();
      });
      expect(viz.getSnapshot().streamManifest).toBeNull();
      act(() => {
        const id = start(2);
        pipeline.onmessage?.({
          data: { type: "run.finished", ...id, evidence: { source: "headless", unavailable: [] } },
        });
      });
      expect(viz.getSnapshot().streamManifest?.runId).toBe("2");
    } finally {
      unmount();
      viz.clearStream();
      vi.useRealTimers();
    }
  });

  it("keeps only the current preview's unavailable operations in the editor", () => {
    const onVizEvent = vi.fn();
    const { result, unmount } = renderHook(() => useBrowserRunner({ enabled: true, onVizEvent }));
    const start = () =>
      act(() => {
        result.current.actions.start(inputs);
      });
    const finish = (index: number, unavailable: readonly ("generateLakes" | "addFeatures")[]) =>
      act(() => {
        pipeline.onmessage?.({
          data: {
            type: "run.finished",
            ...pipeline.identity(index),
            evidence: { source: "headless", unavailable },
          },
        });
      });

    expect(result.current.state.status).toBe("idle");
    start();
    expect(result.current.state.status).toBe("running");
    finish(0, ["generateLakes", "addFeatures"]);
    expect(result.current.state.status).toBe("finished");
    const evidence = { source: "headless", unavailable: ["generateLakes", "addFeatures"] };
    expect(result.current.state.evidence).toEqual(evidence);
    expect(onVizEvent).toHaveBeenCalledWith({ type: "run.finished", evidence });

    start();
    expect(result.current.state.evidence).toBeNull();
    finish(0, ["generateLakes"]);
    expect(result.current.state.running).toBe(true);
    expect(result.current.state.evidence).toBeNull();
    finish(1, []);
    finish(0, ["addFeatures"]);
    expect(result.current.state.evidence).toEqual({ source: "headless", unavailable: [] });
    expect(onVizEvent).toHaveBeenCalledTimes(2);
    start();
    act(() =>
      pipeline.onmessage?.({
        data: { type: "run.error", message: "failed", ...pipeline.identity(2) },
      })
    );
    finish(2, []);
    expect(result.current.state).toMatchObject({ status: "error", evidence: null });
    start();
    act(() => result.current.actions.cancel());
    finish(3, []);
    expect(result.current.state).toMatchObject({ status: "idle", evidence: null });
    unmount();
  });

  it("ignores an old generation, another editor and messages after completion", () => {
    const client = createWorkerClient();
    const old = handlers();
    const current = handlers();
    client.start(inputs, old);
    client.start(inputs, current);
    expect(Worker).toHaveBeenCalledTimes(1);
    const finish = {
      type: "run.finished",
      evidence: { source: "headless", unavailable: [] },
      ...pipeline.identity(1),
    } as const;
    pipeline.onmessage?.({ data: { type: "run.error", message: "stale", ...pipeline.identity() } });
    pipeline.onmessage?.({ data: { ...finish, runToken: "another" } });
    expect(old.onEvent).not.toHaveBeenCalled();
    expect(current.onEvent).not.toHaveBeenCalled();
    pipeline.onmessage?.({ data: finish });
    pipeline.onmessage?.({ data: finish });
    client.cancel();
    expect(current.onEvent).toHaveBeenCalledExactlyOnceWith(finish);
    expect(pipeline.postMessage).toHaveBeenCalledTimes(2);
  });

  it("cancels once without acquiring a worker or accepting any late result", () => {
    const client = createWorkerClient();
    client.cancel();
    expect(Worker).not.toHaveBeenCalled();
    const old = handlers();
    client.start(inputs, old);
    const id = pipeline.identity();
    client.cancel();
    client.cancel();
    expect(pipeline.postMessage).toHaveBeenCalledTimes(2);
    expect(pipeline.postMessage).toHaveBeenLastCalledWith({ type: "run.cancel", ...id });
    pipeline.onmessage?.({
      data: { type: "run.finished", evidence: { source: "headless", unavailable: [] }, ...id },
    });
    const current = handlers();
    client.start(inputs, current);
    pipeline.onmessage?.({ data: { type: "run.canceled", ...id } });
    expect(old.onEvent).not.toHaveBeenCalled();
    expect(current.onEvent).not.toHaveBeenCalled();
    client.terminate();
    pipeline.onmessage?.({
      data: {
        type: "run.finished",
        evidence: { source: "headless", unavailable: [] },
        ...pipeline.identity(2),
      },
    });
    expect(current.onEvent).not.toHaveBeenCalled();
    expect(pipeline.terminate).toHaveBeenCalledTimes(1);
  });

  it("retires a broken worker without letting its errors fail the replacement", () => {
    const client = createWorkerClient();
    const old = handlers();
    client.start(inputs, old);
    const retired = pipeline;
    retired.onmessageerror?.("bad message");
    expect(old.onError).toHaveBeenCalledExactlyOnceWith("bad message");
    expect(retired.terminate).toHaveBeenCalledTimes(1);
    pipeline = new Pipeline();
    const current = handlers();
    client.start(inputs, current);
    retired.onerror?.("late");
    const error = { type: "run.error", message: "rejected", ...pipeline.identity() } as const;
    pipeline.onmessage?.({ data: error });
    pipeline.onerror?.("already rejected");
    expect(current.onError).not.toHaveBeenCalled();
    expect(current.onEvent).toHaveBeenCalledExactlyOnceWith(error);
  });

  it("surfaces construction and clone failures and drops an undeliverable cancellation", () => {
    const client = createWorkerClient();
    const run = handlers();
    const failure = new Error("worker unavailable");
    vi.mocked(Worker).mockImplementationOnce(function () {
      throw failure;
    });
    client.start(inputs, run);
    expect(run.onError).toHaveBeenCalledExactlyOnceWith(failure);
    pipeline.postMessage.mockImplementationOnce(() => {
      throw new DOMException("bad input", "DataCloneError");
    });
    client.start(inputs, run);
    expect(run.onError).toHaveBeenCalledTimes(2);
    expect(pipeline.terminate).toHaveBeenCalledTimes(1);
    pipeline = new Pipeline();
    client.start(inputs, run);
    pipeline.postMessage.mockImplementationOnce(() => {
      throw failure;
    });
    client.cancel();
    expect(pipeline.terminate).toHaveBeenCalledTimes(1);
    expect(run.onError).toHaveBeenCalledTimes(2);
  });
});
