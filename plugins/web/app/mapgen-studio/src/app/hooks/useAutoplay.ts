import { safe } from "@orpc/client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { changeLabels, targetChange } from "../../features/liveRuntime/model";
import { orpcClient, type StudioLiveGameEvent, type StudioOutputs } from "../../lib/orpc";
import { studioBusyGateMessage } from "../studioEventRecovery";
import { useLatestRef } from "./useLatestRef";
import type { UseLiveRuntimeResult } from "./useLiveRuntime";
import type { ToastFn } from "./useToast";

type Target = NonNullable<StudioLiveGameEvent["state"]["observedTarget"]>;
type History = StudioOutputs["autoplay"]["startReceipt"];
type Review = {
  message: string;
  checking?: Target;
  start?: { target: Target; decision: History["decisionAfter"] };
};

type Props = Pick<UseLiveRuntimeResult, "liveRuntime" | "setLiveRuntime"> & {
  browserRunning: boolean;
  runInGameRunning: boolean;
  saveDeployRunning: boolean;
  toast: ToastFn;
};

// Persist only the lookup key. The service owns the outcome and review revision.
const pendingKey = "mapgen-studio.pending-autoplay-start";

function sameTarget(a: Target | undefined, b: Target | undefined) {
  return a && b && !targetChange(a, b);
}

function describeReview(history: History, target?: Target): Review {
  const { receipt, decisionAfter, refusedSuccessor } = history;
  const message = [
    receipt
      ? `Previous start ${receipt.requestId} was ${receipt.status} (${receipt.dispatch}).`
      : "No previous start was found for this game.",
    refusedSuccessor &&
      `Later request ${refusedSuccessor.requestId} was not sent (${refusedSuccessor.status}).`,
  ]
    .filter(Boolean)
    .join(" ");
  if (receipt ? decisionAfter?.requestId !== receipt.requestId : decisionAfter !== null)
    return { message: message + " Check the latest start before deciding." };
  if (!target) return { message: message + " Review again with an inactive live game." };
  return { message, start: { target, decision: decisionAfter } };
}

/** Reads never authorize a write. Only the decision displayed for this live game can be submitted. */
export function useAutoplay(props: Props) {
  const { liveRuntime, setLiveRuntime, toast } = props;
  const target =
    liveRuntime.status === "ok" && liveRuntime.observedTarget?.target.realm === "game"
      ? liveRuntime.observedTarget
      : undefined;
  const inactive = liveRuntime.autoplayActive === false ? target : undefined;
  const generation = useRef(liveRuntime.reviewGeneration ?? 0);
  const [review, setReview] = useState<Review | null>(null);
  const [writing, setWriting] = useState(false);
  const inFlight = useRef<{ reviewTarget?: Target } | null>(null);
  const read = useRef<AbortController | null>(null);
  const latest = useLatestRef({ review, inactive, target, liveRuntime, props });

  useEffect(() => () => read.current?.abort(), []);

  function dismiss() {
    read.current?.abort();
    setReview(null);
  }

  async function checkStart() {
    if (inFlight.current) return;
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    setReview({ message: "Checking the previous autoplay start…", checking: inactive });
    try {
      const pending = sessionStorage.getItem(pendingKey);
      const history = await orpcClient.autoplay.startReceipt(
        pending ? { requestId: pending } : {},
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      if (pending) {
        if (history.receipt?.requestId !== pending) {
          setReview({
            message: `Start ${pending} is still unresolved. No matching receipt was found.`,
          });
          return;
        }
        sessionStorage.removeItem(pendingKey);
      }
      setReview(describeReview(history, inactive));
    } catch {
      if (!controller.signal.aborted)
        setReview({ message: "Could not check the previous start. Its outcome is unknown." });
    }
  }

  async function submit(action: "start" | "stop", expectedTarget: Target) {
    const current = latest.current;
    if (inFlight.current) return;
    const { browserRunning, runInGameRunning, saveDeployRunning } = current.props;
    const busy = studioBusyGateMessage({
      browserRunning,
      runInGameRunning,
      saveDeployRunning,
      subject: "Autoplay",
    });
    if (busy) return toast(busy, { variant: "info" });
    const start = review?.start;
    if (
      action === "start"
        ? !start || current.review !== review || !sameTarget(expectedTarget, current.inactive)
        : !sameTarget(expectedTarget, current.target) || !current.liveRuntime.autoplayActive
    )
      return toast("Check the current autoplay status again.", { variant: "info" });

    const requestId = crypto.randomUUID();
    const submission = { reviewTarget: action === "start" ? expectedTarget : undefined };
    inFlight.current = submission;
    setWriting(true);
    dismiss();
    try {
      if (action === "start") {
        try {
          if (sessionStorage.getItem(pendingKey)) {
            setReview({ message: "Check the unresolved start before making another decision." });
            return;
          }
          sessionStorage.setItem(pendingKey, requestId);
        } catch {
          setReview({
            message: "Studio cannot remember this request after reload. No start was sent.",
          });
          return;
        }
      }
      const input = { requestId, expectedTarget };
      const result = await safe(
        action === "stop"
          ? orpcClient.autoplay.stop(input)
          : orpcClient.autoplay.start({
              ...input,
              ...(start?.decision && { newDecisionAfter: start.decision }),
            })
      );
      if (!result.isSuccess || result.data.requestId !== requestId) {
        if (action === "start")
          setReview({
            message: `Start ${requestId} may have been sent. Check its status before deciding.`,
          });
        else toast("Stop outcome unknown. Check the live game.", { variant: "error" });
        return;
      }
      const outcome: StudioOutputs["autoplay"]["start"] = result.data;
      if (action === "start") {
        try {
          if (sessionStorage.getItem(pendingKey) !== requestId) return;
          sessionStorage.removeItem(pendingKey);
        } catch {
          setReview({ message: "Studio lost access to the pending request. Check its status." });
          return;
        }
        if (outcome.priorStart) {
          const updated = describeReview(
            {
              receipt: outcome.priorStart,
              decisionAfter: outcome.decisionAfter ?? null,
              refusedSuccessor: outcome.refusedSuccessor,
            },
            submission.reviewTarget
          );
          setReview({ ...updated, message: "This start was not sent. " + updated.message });
          return;
        }
      }
      const { after, status, reason, dispatch } = outcome;
      if (
        status !== "confirmed" ||
        dispatch !== "sent" ||
        reason !== (action === "start" ? "activated" : "control-returned") ||
        !after ||
        after.isActive !== (action === "start")
      ) {
        const message =
          reason === "target-changed" && dispatch === "not-dispatched"
            ? `Autoplay ${action} was not sent. Check the live game again.`
            : dispatch === "not-dispatched"
              ? `Autoplay ${action} was not sent.`
              : `Autoplay ${action} was not confirmed. Check the live game.`;
        if (action === "start") setReview({ message });
        else toast(message, { variant: "error" });
        return;
      }
      if (!sameTarget(expectedTarget, latest.current.target)) return;
      setLiveRuntime((live) =>
        live !== current.liveRuntime
          ? live
          : {
              ...live,
              autoplayActive: after.isActive,
              autoplayPaused: after.isPaused,
              turn: after.turn,
              updatedAt: new Date().toISOString(),
            }
      );
      toast(action === "start" ? "Civ7 autoplay started" : "Civ7 control returned", {
        variant: "success",
      });
    } finally {
      inFlight.current = null;
      setWriting(false);
    }
  }

  // Retire both displayed and pending decisions before paint. A late receipt must
  // not recreate an offer, even if the same game returns after a lost read.
  useLayoutEffect(() => {
    const interrupted = generation.current !== (liveRuntime.reviewGeneration ?? 0);
    generation.current = liveRuntime.reviewGeneration ?? 0;
    // A guarded reply may contain a revised offer. Keep the write in flight,
    // but withdraw its ability to offer Start if observation was interrupted.
    const submission = inFlight.current;
    if (submission?.reviewTarget && (interrupted || !sameTarget(submission.reviewTarget, inactive)))
      submission.reviewTarget = undefined;
    const reviewed = review?.start?.target ?? review?.checking;
    if (!review || !reviewed || (!interrupted && sameTarget(reviewed, inactive))) return;
    if (review.checking) read.current?.abort();
    const reason = target && targetChange(reviewed, target);
    const message = reason
      ? `${changeLabels[reason]}. Review again.`
      : liveRuntime.status === "idle"
        ? "Disconnected. Reconnect and review again."
        : target && liveRuntime.autoplayActive
          ? "Autoplay became active. Review again when it stops."
          : inactive
            ? "Autoplay needs a fresh review. Check start again."
            : "Live status was unavailable. Review again.";
    setReview({ message: review.start?.decision ? `${review.message} ${message}` : message });
  }, [
    review,
    inactive,
    target,
    liveRuntime.status,
    liveRuntime.autoplayActive,
    liveRuntime.reviewGeneration,
  ]);

  const start = review?.start;
  return {
    isAutoplayActionRunning: writing,
    onToggleAutoplay: liveRuntime.autoplayActive
      ? target && (() => submit("stop", target))
      : checkStart,
    autoplayReview: {
      message: review?.message,
      onCheck: checkStart,
      onDismiss: dismiss,
      onStart: start ? () => submit("start", start.target) : undefined,
    },
  };
}
