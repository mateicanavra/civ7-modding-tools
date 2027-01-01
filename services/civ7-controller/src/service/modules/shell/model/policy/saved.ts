import type { SetupIssue, StudioSetup } from "@civ7/controller-wire/values";
import type { Document, SaveResult } from "../../../../base.js";

type Saved = NonNullable<StudioSetup["savedConfig"]>;
type Bindings = ReturnType<NonNullable<Document["start"]>>;
type SaveApi = ReturnType<NonNullable<Bindings["saves"]>>;
type Lookup = SetupIssue | { entry: Record<string, unknown> };

export function identity(saved: Saved) {
  return JSON.stringify([saved.id, saved.fileName, saved.displayName]);
}

// The host derives its display label from the filename. Civ supplies a separate
// label in FileQueryEntry. Only the scoped filename identifies the native row.
function selectFile(api: SaveApi, saved: Saved, files: readonly Record<string, unknown>[]): Lookup {
  const { local, normal, single, config } = api;
  if (!files.length) return { check: "saved-empty" };
  const stem = saved.fileName.slice(0, saved.fileName.lastIndexOf("."));
  const named = files.filter((f) => f.fileName === saved.fileName || f.fileName === stem);
  if (!named.length) return { check: "saved-filename" };
  const localFiles = named.filter((f) => f.location === local);
  if (!localFiles.length) return { check: "saved-location" };
  const singleFiles = localFiles.filter((f) => f.type === single);
  if (!singleFiles.length) return { check: "saved-type" };
  const matches = singleFiles.filter((f) => f.contentType === config);
  if (!matches.length) return { check: "saved-content" };
  if (matches.length !== 1) return { check: "saved-ambiguous" };
  const [file] = matches;
  if (file.fileName !== saved.fileName) return { check: "saved-stem-only" };
  // Civ 1.5.1 returned an explicit zero for a manual config queried with NORMAL.
  // Like model-save-load.js, forward the row's own category to Network.loadGame.
  const category = file.locationCategories;
  if (
    !Object.prototype.propertyIsEnumerable.call(file, "locationCategories") ||
    (category !== normal && category !== 0)
  )
    return { check: "saved-category" };
  const flags = [file.isDirectory, file.isAutosave, file.isQuicksave, file.isPrevious];
  const manual = flags.every((flag) => flag === false || (category !== 0 && flag === undefined));
  if (typeof file.displayName !== "string" || !manual) return { check: "saved-entry" };
  return {
    entry: {
      Location: local,
      LocationCategories: category,
      Type: single,
      ContentType: config,
      FileName: file.fileName,
      DisplayName: file.displayName,
      Slot: file.slot,
      AdditionalInfo: file.additionalInfo,
    },
  };
}

// Enumeration only. The callback never mutates setup or initiates a load.
export async function lookup(bindings: Bindings, saved: Saved): Promise<Lookup> {
  const api = bindings.saves?.();
  if (!api) return { check: "saved-storage" };
  const { storage, engine, local, normal, single, config, timer, cancel, ok, waiting } = api;
  if (
    typeof storage?.querySaveGameList !== "function" ||
    typeof storage.closeFileListQuery !== "function"
  )
    return { check: "saved-storage" };
  if (!timer || !cancel || typeof engine?.on !== "function" || typeof engine.off !== "function")
    return { check: "saved-events" };
  if (![local, normal, single, config].every(Number.isSafeInteger))
    return { check: "saved-constants" };
  if (
    typeof bindings.Network?.loadGame !== "function" ||
    !Number.isSafeInteger(ok) ||
    !Number.isSafeInteger(waiting) ||
    ok === waiting
  )
    return { check: "saved-load" };
  const event = "FileListQueryResults";
  let query: number | undefined;
  let timeout: number | undefined;
  let receive: SaveResult | undefined;
  try {
    return await new Promise<Lookup>((resolve, reject) => {
      receive = (id, files) => {
        if (query === undefined || id !== query) return;
        try {
          resolve(selectFile(api, saved, files));
        } catch (error) {
          reject(error);
        }
      };
      engine.on(event, receive);
      timeout = timer(() => resolve({ check: "saved-timeout" }), 800);
      query = storage.querySaveGameList({
        Location: local,
        Type: single,
        ContentType: config,
        LocationOptions: normal,
        ForceRefresh: true,
      });
      if (!Number.isSafeInteger(query) || query < 0) resolve({ check: "saved-query-id" });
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
