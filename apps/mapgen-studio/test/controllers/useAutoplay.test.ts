// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "./_setup";
import { useAutoplay } from "@/app/hooks/useAutoplay";
import { useLiveRuntime } from "@/app/hooks/useLiveRuntime";

const target = {
  serverInstanceId: "daemon",
  target: { realm: "game", boot: "game-A", epoch: 1 },
} as const;

const live = { status: "ok", observedTarget: target, autoplayActive: false, turn: 8 } as const;
const previous = { requestId: "a", status: "uncertain", dispatch: "indeterminate" };
const pair = { requestId: "a", revision: "one" };
const history = { receipt: previous, decisionAfter: pair };
const none = { receipt: null, decisionAfter: null };

type Props = Parameters<typeof useAutoplay>[0];
function editor(overrides: Partial<Props> = {}) {
  const props: Props = {
    liveRuntime: live,
    setLiveRuntime: vi.fn(),
    toast: vi.fn(),
    browserRunning: false,
    runInGameRunning: false,
    saveDeployRunning: false,
    ...overrides,
  };
  return { ...renderHook(useAutoplay, { initialProps: props }), props };
}

const requests: { method: string; input: { requestId?: string } }[] = [];
function delayedResponse() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise<unknown>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function respond(...replies: unknown[]) {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const request = new Request(url, init);
    const input = (await request.json()).json;
    requests.push({ method: new URL(request.url).pathname.split("/").pop()!, input });
    const answer = await replies.shift();
    if (!answer) throw new Error("private connection detail");
    if (answer instanceof Response) return answer;
    return Response.json({ json: { requestId: input.requestId, ...answer } });
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  requests.length = 0;
});

describe("autoplay decisions through the Local API", () => {
  it.each(["displayed", "pending"])(
    "retires a %s review when React batches loss and recovery",
    async (phase) => {
      const delayed = delayedResponse();
      respond(delayed.promise, none);
      const { result } = renderHook(() => {
        const runtime = useLiveRuntime();
        const { autoplayReview } = useAutoplay({
          ...runtime,
          toast: vi.fn(),
          browserRunning: false,
          runInGameRunning: false,
          saveDeployRunning: false,
        });
        return { ...runtime, autoplayReview };
      });
      const observe = result.current.applyLiveGameState;
      act(() => observe(live));
      let read!: Promise<void>;
      act(() => {
        read = result.current.autoplayReview.onCheck();
      });
      await waitFor(() => expect(requests).toHaveLength(1));
      const reply = () =>
        act(async () => {
          delayed.resolve(none);
          await read;
        });
      if (phase === "displayed") {
        await reply();
        expect(result.current.autoplayReview.onStart).toBeDefined();
      }
      act(() => {
        observe({ status: "error" });
        observe(live);
      });
      if (phase === "pending") await reply();
      expect(result.current.liveRuntime.observedTarget).toEqual(target);
      expect(result.current.autoplayReview.onStart).toBeUndefined();
      expect(result.current.autoplayReview.message).not.toMatch(/game (view )?changed/i);
      await act(async () => result.current.autoplayReview.onCheck());
      act(() => observe({ ...live, observedTarget: structuredClone(target) }));
      expect(result.current.autoplayReview.onStart).toBeDefined();
      expect(requests.map((r) => r.method)).toEqual(["startReceipt", "startReceipt"]);
    }
  );

  it.each([
    [{ status: "idle" }, "Disconnected"],
    [{ status: "error" }, "Live status was unavailable"],
    [{ ...live, autoplayActive: true }, "Autoplay became active"],
    [
      { ...live, observedTarget: { ...target, target: { ...target.target, boot: "B" } } },
      "Game view changed",
    ],
  ] as const)("retires the offer on %o and requires a new check", async (interrupted, reason) => {
    respond(none, none);
    const { result, rerender, props } = editor();
    await act(async () => result.current.autoplayReview.onCheck());
    expect(result.current.autoplayReview.onStart).toBeDefined();
    rerender({ ...props, liveRuntime: interrupted });
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    expect(result.current.autoplayReview.message).toContain(reason);
    if (reason !== "Game view changed")
      expect(result.current.autoplayReview.message).not.toMatch(/changed/i);
    rerender(props);
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    await act(async () => result.current.autoplayReview.onCheck());
    expect(result.current.autoplayReview.onStart).toBeDefined();
    expect(requests.map((r) => r.method)).toEqual(["startReceipt", "startReceipt"]);
  });

  it("does not revive a pending review or forget its request ID after a missed read", async () => {
    const key = "mapgen-studio.pending-autoplay-start";
    sessionStorage.setItem(key, previous.requestId);
    const delayed = delayedResponse();
    respond(delayed.promise, history);
    const { result, rerender, props } = editor();
    let read!: Promise<void>;
    act(() => {
      read = result.current.autoplayReview.onCheck();
    });
    await waitFor(() => expect(requests).toHaveLength(1));
    rerender({ ...props, liveRuntime: { status: "error" } });
    rerender(props);
    await act(async () => {
      delayed.resolve(history);
      await read;
    });
    expect(result.current.autoplayReview.message).toContain("Live status was unavailable");
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    expect(sessionStorage.getItem(key)).toBe(previous.requestId);
    await act(async () => result.current.autoplayReview.onCheck());
    expect(result.current.autoplayReview.onStart).toBeDefined();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(requests).toEqual(Array(2).fill({ method: "startReceipt", input: { requestId: "a" } }));
  });

  it("does not offer a revised start from a guarded reply across an observation gap", async () => {
    const delayed = delayedResponse();
    respond(none, delayed.promise);
    const { result, props, rerender } = editor();
    await act(async () => result.current.autoplayReview.onCheck());
    let submission!: Promise<void>;
    act(() => {
      submission = result.current.autoplayReview.onStart!();
    });
    await waitFor(() => expect(requests).toHaveLength(2));
    rerender({ ...props, liveRuntime: { status: "idle" } });
    rerender(props);
    expect(result.current.isAutoplayActionRunning).toBe(true);
    await act(async () => {
      delayed.resolve({
        status: "guarded",
        dispatch: "not-dispatched",
        priorStart: previous,
        decisionAfter: pair,
      });
      await submission;
    });
    expect(result.current.autoplayReview.message).toContain("Previous start a");
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    expect(requests.map((r) => r.method)).toEqual(["startReceipt", "start"]);
  });

  it("reports a refused target check without claiming a new game", async () => {
    respond(none, { status: "refused", dispatch: "not-dispatched", reason: "target-changed" });
    const { result } = editor();
    await act(async () => result.current.autoplayReview.onCheck());
    await act(async () => result.current.autoplayReview.onStart!());
    expect(result.current.autoplayReview.message).toBe(
      "Autoplay start was not sent. Check the live game again."
    );
    expect(result.current.autoplayReview.onStart).toBeUndefined();
  });

  it("retires the reviewed start on disconnect, even if the same target reconnects", async () => {
    respond({
      receipt: { ...previous, status: "confirmed", dispatch: "sent" },
      decisionAfter: pair,
    });
    const { result, props, rerender } = editor();
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    const stale = result.current.autoplayReview.onStart!;
    expect(result.current.autoplayReview.message).toContain("confirmed");
    rerender({ ...props, liveRuntime: { status: "error" } });
    rerender(props);
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    await act(async () => {
      await stale();
    });
    expect(requests.map((r) => r.method)).toEqual(["startReceipt"]);
  });

  it("never starts without a recoverable ID and still permits Stop when the live game becomes active", async () => {
    respond(none, null);
    const { result, props, rerender } = editor();
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    const save = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("private detail");
    });
    try {
      await act(async () => {
        await result.current.autoplayReview.onStart?.();
      });
      expect(save).toHaveBeenCalledExactlyOnceWith(
        "mapgen-studio.pending-autoplay-start",
        expect.stringMatching(/\S/)
      );
      expect(save.mock.contexts[0]).toBe(sessionStorage);
      expect(result.current.autoplayReview.message).toContain("No start was sent");
      expect(requests.map((r) => r.method)).toEqual(["startReceipt"]);

      rerender({ ...props, liveRuntime: { ...live, autoplayActive: true } });
      await act(async () => {
        await result.current.onToggleAutoplay?.();
      });
      expect(save).toHaveBeenCalledOnce();
    } finally {
      save.mockRestore();
    }
    expect(requests.map((r) => r.method)).toEqual(["startReceipt", "stop"]);
    expect(props.toast).toHaveBeenCalledWith("Stop outcome unknown. Check the live game.", {
      variant: "error",
    });
    expect(result.current.isAutoplayActionRunning).toBe(false);
  });

  it("keeps a mismatched response unresolved and never substitutes a newer start", async () => {
    respond(
      none,
      {
        requestId: "other",
        status: "confirmed",
        reason: "activated",
        dispatch: "sent",
        after: { isActive: true },
      },
      history
    );
    const { result, props } = editor();
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    await act(async () => {
      await result.current.autoplayReview.onStart?.();
    });
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    expect(requests[2]).toEqual({
      method: "startReceipt",
      input: { requestId: requests[1]?.input.requestId },
    });
    expect(result.current.autoplayReview.message).toContain("still unresolved");
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    expect(props.setLiveRuntime).not.toHaveBeenCalled();
  });

  it("reviews an earlier effect, then requires a new click for the revised refusal", async () => {
    const next = { ...pair, revision: "two" };
    respond(
      history,
      {
        status: "guarded",
        dispatch: "not-dispatched",
        priorStart: previous,
        decisionAfter: next,
        refusedSuccessor: { requestId: "b", status: "refused", dispatch: "not-dispatched" },
      },
      {
        status: "confirmed",
        reason: "activated",
        dispatch: "sent",
        after: { isActive: true, isPaused: false, turn: 9 },
      }
    );
    const { result, props } = editor();
    expect(requests).toHaveLength(0);
    await act(async () => {
      await result.current.onToggleAutoplay?.();
    });
    expect(requests).toEqual([{ method: "startReceipt", input: {} }]);
    expect(result.current.autoplayReview.message).toContain("uncertain");
    const first = result.current.autoplayReview.onStart!;
    await act(async () => {
      await Promise.all([first(), first()]);
    });
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual({
      method: "start",
      input: { requestId: expect.any(String), expectedTarget: target, newDecisionAfter: pair },
    });
    expect(result.current.autoplayReview.message).toContain("Previous start a");
    expect(result.current.autoplayReview.message).toContain("Later request b");
    await act(async () => {
      await first();
    });
    expect(requests).toHaveLength(2);
    await act(async () => {
      await result.current.autoplayReview.onStart?.();
    });
    expect(requests[2]).toEqual({
      method: "start",
      input: { requestId: expect.any(String), expectedTarget: target, newDecisionAfter: next },
    });
    expect(requests[2]?.input.requestId).not.toEqual(requests[1]?.input.requestId);
    expect(props.setLiveRuntime).toHaveBeenCalledOnce();
    const update = vi.mocked(props.setLiveRuntime).mock.calls[0]?.[0];
    if (typeof update !== "function") throw new Error("Expected a conditional live update");
    expect(update(live)).toMatchObject({ turn: 9, autoplayActive: true });
    const newer = { ...live, turn: 10 };
    expect(update(newer)).toBe(newer);
  });

  it("keeps the exact Start ID through a record error until a matching receipt is readable", async () => {
    const unreadable = () =>
      Response.json(
        {
          json: {
            defined: true,
            code: "INTERNAL_SERVER_ERROR",
            message: "Operation records are unavailable.",
          },
        },
        { status: 500 }
      );
    respond(none, unreadable());
    const tab = editor();
    await act(async () => {
      await tab.result.current.autoplayReview.onCheck();
    });
    await act(async () => {
      await tab.result.current.autoplayReview.onStart!();
    });
    const requestId = requests[1]?.input.requestId;
    expect(requestId).toEqual(expect.any(String));
    expect(tab.result.current.autoplayReview.message).toContain("may have been sent");
    tab.unmount();

    const { result, props } = editor();
    respond(
      unreadable(),
      { receipt: { ...previous, requestId }, decisionAfter: { requestId, revision: "recovered" } },
      history
    );
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    expect(result.current.autoplayReview.message).toContain("outcome is unknown");
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    expect(result.current.autoplayReview.message).toContain(
      `Previous start ${requestId} was uncertain`
    );
    expect(result.current.autoplayReview.onStart).toBeDefined();
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    expect(requests.slice(2)).toEqual([
      { method: "startReceipt", input: { requestId } },
      { method: "startReceipt", input: { requestId } },
      { method: "startReceipt", input: {} },
    ]);
    expect(props.setLiveRuntime).not.toHaveBeenCalled();
  });

  it("keeps a lost start across reload and separates missing, historical and latest results", async () => {
    respond(none, null);
    const tab = editor();
    await act(async () => {
      await tab.result.current.autoplayReview.onCheck();
    });
    await act(async () => {
      await tab.result.current.autoplayReview.onStart?.();
    });
    const id = requests[1]?.input.requestId;
    expect(requests[1]).toEqual({
      method: "start",
      input: { requestId: expect.any(String), expectedTarget: target },
    });
    expect(tab.result.current.autoplayReview.message).toContain("may have been sent");
    tab.unmount();
    const { result } = editor();
    expect(requests).toHaveLength(2);
    respond(null, none, { receipt: { ...previous, requestId: id }, decisionAfter: null }, history);
    for (const message of ["Could not check", "still unresolved", "Check the latest"]) {
      await act(async () => {
        await result.current.autoplayReview.onCheck();
      });
      expect(requests.at(-1)).toEqual({ method: "startReceipt", input: { requestId: id } });
      expect(result.current.autoplayReview.message).toContain(message);
      expect(result.current.autoplayReview.onStart).toBeUndefined();
    }
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    expect(requests.at(-1)).toEqual({ method: "startReceipt", input: {} });
    expect(result.current.autoplayReview.onStart).toBeDefined();
    expect(requests.filter((r) => r.method === "start")).toHaveLength(1);
  });

  it("does not transfer a decision across changed targets, and Stop uses the current target alone", async () => {
    respond(history, {
      status: "confirmed",
      reason: "control-returned",
      dispatch: "sent",
      after: { isActive: false, turn: 10 },
    });
    const { result, rerender, props } = editor();
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    const stale = result.current.autoplayReview.onStart!;
    const replacement = { ...target, target: { ...target.target, epoch: 2 } };
    rerender({ ...props, liveRuntime: { ...live, observedTarget: replacement } });
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    await act(async () => {
      await stale();
    });
    expect(requests).toHaveLength(1);
    rerender({
      ...props,
      liveRuntime: { ...live, observedTarget: replacement, autoplayActive: true },
    });
    await act(async () => {
      await result.current.onToggleAutoplay?.();
    });
    expect(requests[1]).toEqual({
      method: "stop",
      input: { requestId: expect.any(String), expectedTarget: replacement },
    });
    expect(props.toast).toHaveBeenCalledWith("Civ7 control returned", { variant: "success" });
  });

  it("keeps an offline receipt readable, but neither missing evidence nor a busy gate admits a write", async () => {
    respond(history, history);
    const { result, rerender, props } = editor({ liveRuntime: { status: "idle" } });
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    expect(result.current.autoplayReview.message).toContain("uncertain");
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    rerender({ ...props, liveRuntime: live, browserRunning: true });
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    await act(async () => {
      await result.current.autoplayReview.onStart?.();
    });
    expect(requests.map((r) => r.method)).toEqual(["startReceipt", "startReceipt"]);
    expect(props.toast).toHaveBeenCalledWith(expect.stringContaining("paused"), {
      variant: "info",
    });
  });

  it("ignores late reads and distinguishes a refusal from transport uncertainty", async () => {
    const delayed = delayedResponse();
    respond(delayed.promise, history, {
      status: "refused",
      dispatch: "not-dispatched",
      reason: "private",
    });
    const { result } = editor();
    let old!: Promise<void>;
    act(() => {
      old = result.current.autoplayReview.onCheck();
    });
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    await act(async () => {
      await result.current.autoplayReview.onCheck();
    });
    await act(async () => {
      delayed.resolve(none);
      await old;
    });
    expect(result.current.autoplayReview.message).toContain("Previous start a");
    await act(async () => {
      await result.current.autoplayReview.onStart?.();
    });
    expect(result.current.autoplayReview.message).toBe("Autoplay start was not sent.");
    expect(result.current.isAutoplayActionRunning).toBe(false);
    expect(result.current.autoplayReview.onStart).toBeUndefined();
    expect(requests).toHaveLength(3);
  });
});
