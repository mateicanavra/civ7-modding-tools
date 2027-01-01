import type { LifecycleDispatch } from "@civ7/controller-wire/values";

/** A normal lifecycle return says nothing about the resulting game. */
export function lifecycleReturn(value: unknown): LifecycleDispatch {
  if (value === undefined) return { kind: "dispatched" };
  if (value === true) return { kind: "dispatched", returned: true };
  return { kind: "indeterminate" };
}

/** Cohtml sends before returning. Only the reply is bounded, never the native call. */
export async function observeClose(
  response: unknown,
  timer: (callback: () => void, ms: number) => number,
  cancel: (handle: number) => void
): Promise<LifecycleDispatch> {
  const unknown = { kind: "indeterminate" } as const;
  let timeout: number | undefined;
  try {
    return await new Promise<LifecycleDispatch>((resolve) => {
      // Accept genuine cross-realm promises, not arbitrary objects exposing `then`.
      Promise.prototype.then.call(
        response,
        (value: unknown) => resolve(lifecycleReturn(value)),
        () => resolve(unknown)
      );
      timeout = timer(() => resolve(unknown), 800);
    });
  } finally {
    if (timeout !== undefined) cancel(timeout);
  }
}
