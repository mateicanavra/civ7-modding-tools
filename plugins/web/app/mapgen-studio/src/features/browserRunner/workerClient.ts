import type { BrowserRunEvent, BrowserRunRequest } from "../../browser-runner/protocol";

type WorkerClientHandlers = {
  onEvent(event: BrowserRunEvent): void;
  onError(error: unknown): void;
};

type StartInput = Pick<
  Extract<BrowserRunRequest, { type: "run.start" }>,
  "recipeId" | "pipelineConfig" | "initialSetup"
>;

function randomRunToken(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `run_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

/** One worker per editor. A superseded generation may still yield messages while unwinding. */
export function createWorkerClient() {
  const runToken = randomRunToken();
  let generation = 0;
  let active: WorkerClientHandlers | undefined;
  let worker: Worker | undefined;

  function terminate() {
    active = undefined;
    worker?.terminate();
    worker = undefined;
  }

  function fail(error: unknown) {
    const handlers = active;
    terminate();
    handlers?.onError(error);
  }

  function openWorker() {
    const source = new Worker(new URL("../../browser-runner/pipeline.worker.ts", import.meta.url), {
      type: "module",
    });
    source.onmessage = ({ data }: MessageEvent<BrowserRunEvent>) => {
      if (
        source !== worker ||
        !active ||
        data?.runToken !== runToken ||
        data.generation !== generation
      )
        return;
      const handlers = active;
      if (data.type === "run.finished" || data.type === "run.canceled" || data.type === "run.error")
        active = undefined;
      handlers.onEvent(data);
    };
    source.onerror = source.onmessageerror = (event: Event) => {
      if (source === worker) fail(event);
    };
    return source;
  }

  function start(input: StartInput, handlers: WorkerClientHandlers) {
    active = handlers;
    generation++;
    try {
      worker ??= openWorker();
      worker.postMessage({
        ...input,
        type: "run.start",
        runToken,
        generation,
      } satisfies BrowserRunRequest);
    } catch (error) {
      fail(error);
    }
  }

  function cancel() {
    if (!active) return;
    active = undefined;
    try {
      worker?.postMessage({ type: "run.cancel", runToken, generation } satisfies BrowserRunRequest);
    } catch {
      // If the worker cannot receive cancellation it must not keep computing.
      terminate();
    }
  }

  return { start, cancel, terminate };
}
