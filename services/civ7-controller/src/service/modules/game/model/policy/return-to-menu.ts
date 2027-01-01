import { type LifecycleDispatch, ReturnToMenuEvidence } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { loadingState } from "./map-summary.js";
import { participant } from "./map-viewer.js";
import { field, lifecycleReturn, matches, method } from "./native.js";

type Current = () => Document | undefined;
type Binding = ReturnType<NonNullable<Document["returnToMenu"]>>;
const transitions = ["UIGameLoadingStateChanged", "BeforeUnload", "GameStarted"];

function sample(document: Document, binding: Binding, configuration: unknown) {
  const viewer = participant(document);
  const { engine, online, automation, benchmark } = binding;
  const game = method(configuration, "getGame")?.();
  const bench = field(benchmark, "Game");
  if (
    !viewer ||
    field(engine, "isAttached") !== true ||
    !method(engine, "call") ||
    !binding.timer ||
    !binding.cancel ||
    method(document.ui, "isInGame")?.() !== true ||
    method(document.ui, "isInLoading")?.() !== false ||
    method(document.ui, "isMultiplayer")?.() !== false ||
    field(game, "isHotseat") !== false ||
    field(game, "isNetworkMultiplayer") !== false ||
    field(automation, "isActive") !== false ||
    (bench != null && method(bench, "isRunning")?.() !== false) ||
    method(field(online, "LiveEvent"), "getLiveEventGameFlag")?.() !== false ||
    method(field(online, "Metaprogression"), "isPlayingActiveEvent")?.() !== false
  )
    return;
  const { playerId, observerId, turn } = viewer;
  const evidence = {
    playerId,
    observerId,
    turn,
    loadingState: loadingState(document.ui, document.loadingStates?.()),
  };
  if (Check(ReturnToMenuEvidence, evidence)) return evidence;
}

// One passive guard per reviewed document. A transition can return to the
// same player and turn. It never restores authority to the earlier review.
function watch(document: Document, binding: Binding, configuration: unknown) {
  const { engine, attempt } = binding;
  const on = method(engine, "on");
  const off = method(engine, "off");
  if (!on || !off) return;
  const invalidate = () => {
    if (attempt.retired) return;
    attempt.retired = true;
    // Cohtml dispatches over a mutable handler array. Detach after dispatch.
    void Promise.resolve().then(() => {
      for (const event of transitions) {
        try {
          off(event, invalidate);
        } catch {
          /* Document already closing. */
        }
      }
    });
  };
  try {
    for (const event of transitions) on(event, invalidate);
  } catch {
    invalidate();
    return;
  }
  attempt.session = { engine, game: document.game, ui: document.ui, configuration };
}

export function returnToMenuState(document: Document, current: Current) {
  try {
    const binding = document.returnToMenu?.();
    if (!binding) return;
    const { attempt } = binding;
    if (attempt.retired || attempt.requestId !== undefined) return;
    const configuration = document.configuration?.();
    const before = sample(document, binding, configuration);
    if (!before) return;
    if (!attempt.session) watch(document, binding, configuration);
    const session = attempt.session;
    if (!session) return;
    const next = current();
    if (next?.realm !== "game" || next.boot !== document.boot) return;
    const fresh = next.returnToMenu?.();
    if (
      !fresh ||
      fresh.attempt !== attempt ||
      session.engine !== fresh.engine ||
      session.engine !== binding.engine ||
      session.game !== next.game ||
      session.game !== document.game ||
      session.ui !== next.ui ||
      session.ui !== document.ui ||
      session.configuration !== configuration ||
      configuration !== next.configuration?.()
    ) {
      attempt.retired = true;
      return;
    }
    const after = sample(next, fresh, configuration);
    if (after && matches(before, after) && current()?.boot === document.boot && !attempt.retired)
      return after;
  } catch {
    return;
  }
}

export async function sendReturnToMenu(
  document: Document,
  requestId: string,
  expected: ReturnToMenuEvidence,
  current: Current
): Promise<LifecycleDispatch | "blocked" | "changed" | undefined> {
  let attempted = false;
  try {
    const binding = document.returnToMenu?.();
    if (!binding) return;
    const { attempt, engine, timer, cancel } = binding;
    if (attempt.requestId !== undefined)
      return attempt.requestId === requestId ? { kind: "indeterminate" } : "blocked";
    if (!attempt.session || attempt.retired || !timer || !cancel) return;
    const call = method(engine, "call");
    if (!call || attempt.session.engine !== engine) return;
    const now = returnToMenuState(document, current);
    if (!now) return;
    if (!matches(expected, now)) return "changed";
    attempt.requestId = requestId;
    attempted = true;
    // Cohtml sends in the Promise executor. Only observe its result here.
    // A missing handler or closing document can reject or never answer.
    const unknown = { kind: "indeterminate" } as const;
    let timeout: number | undefined;
    try {
      const receipt = await new Promise<LifecycleDispatch>((resolve) => {
        const response = call("exitToMainMenu");
        Promise.prototype.then.call(
          response,
          (value: unknown) => resolve(lifecycleReturn(value)),
          () => resolve(unknown)
        );
        timeout = timer(() => resolve(unknown), 800);
      });
      return current()?.boot === document.boot && !attempt.retired ? receipt : unknown;
    } finally {
      if (timeout !== undefined) cancel(timeout);
    }
  } catch {
    if (attempted) return { kind: "indeterminate" };
  }
}
