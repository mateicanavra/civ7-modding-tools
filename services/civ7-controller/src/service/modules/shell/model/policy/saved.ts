import type { StudioSetup } from "@civ7/controller-wire/values";
import type { Document, SaveResult } from "../../../../base.js";

type Saved = NonNullable<StudioSetup["savedConfig"]>;
type Bindings = ReturnType<NonNullable<Document["start"]>>;

export function identity(saved: Saved) {
  return JSON.stringify([saved.id, saved.fileName, saved.displayName]);
}

// Enumeration only. The callback never mutates setup or initiates a load.
export async function lookup(bindings: Bindings, saved: Saved) {
  const api = bindings.saves?.();
  if (!api || typeof bindings.Network?.loadGame !== "function") return;
  const { storage, engine, local, normal, single, config, timer, cancel } = api;
  if (
    !storage ||
    !engine ||
    !timer ||
    !cancel ||
    typeof storage.closeFileListQuery !== "function" ||
    typeof engine.off !== "function" ||
    ![local, normal, single, config].every(Number.isSafeInteger)
  )
    return;
  const event = "FileListQueryResults";
  let query: number | undefined;
  let timeout: number | undefined;
  let receive: SaveResult | undefined;
  try {
    return await new Promise<Record<string, unknown> | undefined>((resolve, reject) => {
      receive = (id, files) => {
        if (query === undefined || id !== query) return;
        try {
          const matches = files.filter(
            (f) =>
              f.location === local &&
              f.type === single &&
              f.contentType === config &&
              f.locationCategories === normal &&
              f.fileName === saved.fileName
          );
          const file = matches[0];
          if (matches.length !== 1 || file.displayName !== saved.displayName)
            return resolve(undefined);
          resolve({
            Location: local,
            LocationCategories: normal,
            Type: single,
            ContentType: config,
            FileName: file.fileName,
            DisplayName: file.displayName,
            Slot: file.slot,
            AdditionalInfo: file.additionalInfo,
          });
        } catch (error) {
          reject(error);
        }
      };
      engine.on(event, receive);
      timeout = timer(() => resolve(undefined), 800);
      query = storage.querySaveGameList({
        Location: local,
        Type: single,
        ContentType: config,
        LocationOptions: normal,
        ForceRefresh: true,
      });
      if (!Number.isSafeInteger(query) || query < 0) resolve(undefined);
    });
  } finally {
    try {
      if (timeout !== undefined) cancel(timeout);
      if (receive) engine.off(event, receive);
    } finally {
      if (query !== undefined && Number.isSafeInteger(query) && query >= 0)
        storage.closeFileListQuery(query);
    }
  }
}

// A positive return admits one load. Only the terminal event can complete it.
// No event or timeout callback owns a continuation into another native action.
export async function loadSaved(bindings: Bindings, load: () => boolean) {
  const api = bindings.saves?.();
  if (!api) return false;
  const { engine, ok, waiting, timer, cancel } = api;
  if (
    !engine ||
    !timer ||
    !cancel ||
    !Number.isSafeInteger(ok) ||
    !Number.isSafeInteger(waiting) ||
    ok === waiting
  )
    return false;
  let finish: ((success: boolean) => void) | undefined;
  const completed = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const receive = ({ result }: { result: unknown }) => {
    if (result !== waiting) finish?.(result === ok);
  };
  const timeout = timer(() => finish?.(false), 800);
  try {
    engine.on("LoadComplete", receive);
    if (!load()) return false;
    return await completed;
  } finally {
    cancel(timeout);
    engine.off("LoadComplete", receive);
  }
}
