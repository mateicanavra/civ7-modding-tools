import {
  AutoplayEvidence,
  type AutoplayOptions,
  type BeginEvidence,
  type LifecycleDispatch,
  type NativeCall,
  type RestartEvidence,
  type ReturnToMenuEvidence,
  TurnEvidence,
} from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";

// The runtime surface is discovered in the UI document. No member name comes from the wire.
export function field(receiver: unknown, key: string): unknown {
  return receiver !== null && typeof receiver === "object" ? Reflect.get(receiver, key) : undefined;
}
export function method(receiver: unknown, key: string) {
  const value = field(receiver, key);
  return typeof value === "function"
    ? (...args: unknown[]) => Reflect.apply(value, receiver, args)
    : undefined;
}

/** A normal lifecycle return says nothing about the resulting game. */
export function lifecycleReturn(value: unknown): LifecycleDispatch {
  if (value === undefined) return { kind: "dispatched" };
  if (value === true) return { kind: "dispatched", returned: true };
  return { kind: "indeterminate" };
}

export function turnState(document: Document) {
  try {
    const panel = document.actionPanel?.();
    const evidence = {
      playerId: field(document.gameContext, "localPlayerID"),
      turn: field(document.game, "turn"),
      hasSentTurnComplete: method(document.gameContext, "hasSentTurnComplete")?.(),
      canEndTurn: method(panel?.component, "canEndTurn")?.(),
      canUnreadyTurn: method(panel?.component, "canUnreadyTurn")?.(),
      endTurnDisabled: panel?.disabled,
      autoplayActive: field(document.autoplay, "isActive"),
    };
    if (!Check(TurnEvidence, evidence)) return;
    return evidence;
  } catch {
    return;
  }
}

export function autoplayState(document: Document) {
  try {
    const receiver = document.autoplay;
    const evidence = {
      playerId: field(document.gameContext, "localPlayerID"),
      turn: field(document.game, "turn"),
      isActive: field(receiver, "isActive"),
      turns: field(receiver, "turns"),
      isPaused: field(receiver, "isPaused"),
      isPausedOrPending: field(receiver, "isPausedOrPending"),
      observeAsPlayer: field(receiver, "observeAsPlayer"),
      returnAsPlayer: field(receiver, "returnAsPlayer"),
    };
    if (Check(AutoplayEvidence, evidence)) return evidence;
  } catch {
    return;
  }
}

export function matches<
  T extends
    | TurnEvidence
    | AutoplayEvidence
    | RestartEvidence
    | BeginEvidence
    | ReturnToMenuEvidence,
>(expected: T, actual: T) {
  return Object.keys(expected).every(
    (key) => Reflect.get(expected, key) === Reflect.get(actual, key)
  );
}

type Call = { operand: NativeCall; invoke: () => unknown };
function plan(document: Document, options: AutoplayOptions, active: boolean | undefined) {
  const calls: Call[] = [];
  function add(key: string, operand: NativeCall) {
    const setter = method(document.autoplay, key);
    if (!setter) throw new Error("Missing autoplay setter");
    calls.push({ operand, invoke: () => setter(operand.value) });
  }
  if (options.turns !== undefined) add("setTurns", { field: "turns", value: options.turns });
  if (options.observeAsPlayer !== undefined)
    add("setObserveAsPlayer", { field: "observeAsPlayer", value: options.observeAsPlayer });
  if (options.returnAsPlayer !== undefined)
    add("setReturnAsPlayer", { field: "returnAsPlayer", value: options.returnAsPlayer });
  if (options.pause !== undefined) add("setPause", { field: "pause", value: options.pause });
  if (active !== undefined) add("setActive", { field: "active", value: active });
  return calls;
}

export function changeAutoplay(
  current: () => Document | undefined,
  document: Document,
  before: AutoplayEvidence,
  options: AutoplayOptions,
  active: boolean | undefined
) {
  const { boot, autoplay } = document;
  const next = { ...before };
  let calls: Call[];
  try {
    calls = plan(document, options, active);
  } catch {
    return;
  }
  if (calls.length === 0) return;
  const applied: NativeCall[] = [];
  function target() {
    const fresh = current();
    if (fresh?.realm === "game" && fresh.boot === boot && fresh.autoplay === autoplay) return fresh;
  }
  function readTarget() {
    try {
      // Setter lookup and the last state getter can each replace the document or receiver.
      const fresh = target();
      if (!fresh) return;
      const observed = autoplayState(fresh);
      if (observed && target()) return observed;
    } catch {
      return;
    }
  }
  const checked = readTarget();
  if (!checked || !matches(before, checked)) return;
  let lastRead = checked;
  for (const { operand, invoke } of calls) {
    const activation =
      operand.field === "active" && operand.value ? { preActivation: lastRead } : {};
    try {
      const returned = invoke();
      // No asynchronous setter is qualified. Its eventual effect cannot be inferred here.
      if (
        returned !== null &&
        (typeof returned === "object" || typeof returned === "function") &&
        typeof Reflect.get(returned, "then") === "function"
      ) {
        return {
          kind: "indeterminate" as const,
          before,
          applied,
          attempted: operand,
          ...activation,
        };
      }
    } catch {
      return { kind: "indeterminate" as const, before, applied, attempted: operand, ...activation };
    }
    applied.push(operand);
    if (operand.field === "active")
      return { kind: "dispatched" as const, before, applied, ...activation };
    if (operand.field === "pause") {
      next.isPaused = operand.value;
      next.isPausedOrPending = operand.value;
    } else if (typeof operand.value === "number") {
      next[operand.field] = operand.value;
    }
    // A returned setter may have silently done nothing. Never activate on an unverified limit.
    const observed = readTarget();
    if (!observed || !matches(next, observed))
      return {
        kind: "partial" as const,
        before,
        applied,
        reason: observed ? ("changed" as const) : ("unavailable" as const),
        observed: observed ?? null,
      };
    lastRead = observed;
  }
  return { kind: "dispatched" as const, before, applied };
}
