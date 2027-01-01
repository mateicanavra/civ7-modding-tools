import type { ShellSessionEvidence } from "@civ7/controller-wire/values";
import type { Document } from "../../../../base.js";

function sample(document: Document) {
  let screen: ReturnType<NonNullable<Document["foreground"]>>;
  try {
    screen = document.foreground?.();
  } catch {
    // The shell can report loading before the first screen is attached.
  }
  let inLoading: unknown;
  let interactive: boolean | undefined;
  try {
    const ui = document.shellUI?.();
    inLoading = ui?.isInLoading();
    if (
      screen?.foregroundMainMenu === false ||
      screen?.interactiveMainMenu === false ||
      inLoading === true
    )
      interactive = false;
    else if (
      screen?.interactiveMainMenu &&
      inLoading === false &&
      ui?.isInShell() === true &&
      ui.isInGame() === false
    )
      interactive = true;
  } catch {
    // A missing UI binding does not erase a known foreground screen.
  }
  return { screen, inLoading, interactive };
}

export function observeSession(document: Document, current: () => Document | undefined) {
  const before = sample(document);
  const next = current();
  if (next?.realm !== "shell" || next.boot !== document.boot) return;
  const after = sample(next);
  if (current()?.boot !== document.boot) return;
  const evidence: ShellSessionEvidence = {};
  if (typeof before.inLoading === "boolean" && before.inLoading === after.inLoading)
    evidence.inLoading = before.inLoading;
  if (
    before.screen &&
    before.screen.root === after.screen?.root &&
    before.screen.foregroundMainMenu === after.screen.foregroundMainMenu
  ) {
    evidence.foregroundMainMenu = before.screen.foregroundMainMenu;
    if (before.interactive !== undefined && before.interactive === after.interactive)
      evidence.interactiveMainMenu = before.interactive;
  }
  if (Object.keys(evidence).length) return evidence;
}
