import type { LifecycleDispatch } from "@civ7/controller-wire/values";
import type { Document } from "../../../../base.js";
import { observeClose } from "../../../../model/policy/index.js";

export async function requestExit(
  document: Document,
  requestId: string,
  current: () => Document | undefined
): Promise<LifecycleDispatch | undefined> {
  let attempted = false;
  const unknown = { kind: "indeterminate" } as const;
  try {
    const binding = document.desktopExit?.();
    if (!binding) return;
    const { attempt, menu, ui, engine, timer, cancel } = binding;
    if (attempt.requestId !== undefined)
      return attempt.requestId === requestId ? unknown : undefined;
    const call = engine?.call;
    if (
      !menu ||
      !timer ||
      !cancel ||
      engine?.isAttached !== true ||
      typeof call !== "function" ||
      ui?.isInShell() !== true ||
      ui.isInGame() !== false ||
      ui.isInLoading() !== false ||
      ui.canExitToDesktop() !== true
    )
      return;

    const fresh = current()?.desktopExit?.();
    if (
      fresh?.menu !== menu ||
      fresh.engine !== engine ||
      fresh.ui !== ui ||
      fresh.attempt !== attempt
    )
      return;
    const latest = current();
    if (latest?.realm !== "shell" || latest.boot !== document.boot) return;

    // A call can tear down the UI before it answers. Consume this document's attempt first.
    attempt.requestId = requestId;
    attempted = true;
    const receipt = await observeClose(call.call(engine, "exitToDesktop"), timer, cancel);
    return current()?.boot === document.boot ? receipt : unknown;
  } catch {
    if (attempted) return unknown;
  }
}
