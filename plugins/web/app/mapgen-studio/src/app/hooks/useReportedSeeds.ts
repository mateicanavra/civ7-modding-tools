import type { GameConsoleProps } from "@civ7/mapgen-studio-ui";
import { useLayoutEffect, useRef, useState } from "react";
import { type LiveRuntimeStatusState, targetChange } from "../../features/liveRuntime/model";
import { orpcClient, type StudioOutputs } from "../../lib/orpc";
import type { ToastFn } from "./useToast";

type Reading = StudioOutputs["control"]["reportedSeeds"];
type Result = "reading" | "unavailable" | Reading;

function signedSeed(value: number) {
  return Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
}

/** Bind a single explicit read to an uninterrupted view. A later turn can still
 * display the observation, labeled with the turn and time Civ reported. */
export function useReportedSeeds(
  watching: boolean,
  live: LiveRuntimeStatusState,
  toast: ToastFn
): GameConsoleProps["reportedSeeds"] {
  const target =
    watching &&
    live.status === "ok" &&
    live.turn !== undefined &&
    live.observedTarget?.target.realm === "game"
      ? live.observedTarget
      : undefined;
  const [result, setResult] = useState<Result>();
  const active = useRef<{
    generation: number;
    controller: AbortController;
    result?: Result;
  } | null>(null);
  const generation = target ? (live.observationGeneration ?? 0) : undefined;

  useLayoutEffect(() => {
    // A fresh stream must not restore the previous pair, including on A → B → A.
    if (generation === undefined) return;
    const controller = new AbortController();
    active.current = { generation, controller };
    return () => {
      active.current = null;
      controller.abort();
      setResult(undefined);
    };
  }, [generation]);

  if (!target) return undefined;

  async function read() {
    const session = active.current;
    if (!target || !session || generation !== session.generation || session.result === "reading")
      return;
    const { signal } = session.controller;
    const publish = (next: Result) => {
      if (signal.aborted) return;
      session.result = next;
      setResult(next);
    };
    publish("reading");
    try {
      const pair = await orpcClient.control.reportedSeeds({ observedTarget: target }, { signal });
      if (signal.aborted) return;
      if (
        !pair.observedTarget ||
        targetChange(target, pair.observedTarget) ||
        !signedSeed(pair.mapSeed) ||
        !signedSeed(pair.gameSeed) ||
        !Number.isInteger(pair.turn) ||
        pair.turn < 0 ||
        typeof pair.observedAt !== "string" ||
        !Number.isFinite(Date.parse(pair.observedAt))
      ) {
        publish("unavailable");
        return;
      }
      publish(pair);
    } catch {
      if (!signal.aborted) publish("unavailable");
    }
  }

  const pair = typeof result === "object" ? result : undefined;
  return {
    onRead: read,
    reading: result === "reading",
    unavailable: result === "unavailable",
    pair: pair && {
      mapSeed: pair.mapSeed,
      gameSeed: pair.gameSeed,
      turn: pair.turn,
      observedAt: pair.observedAt,
      async onCopy() {
        if (active.current?.result !== pair) return;
        try {
          await navigator.clipboard.writeText(
            [
              "Civ settings · Turn " + pair.turn + " · " + pair.observedAt,
              "Map seed " + pair.mapSeed,
              "Game seed " + pair.gameSeed,
            ].join("\n")
          );
          toast("Civ seeds copied.", { variant: "success" });
        } catch {
          toast("Could not copy Civ seeds. Select the values to copy them manually.", {
            variant: "error",
          });
        }
      },
    },
  };
}
