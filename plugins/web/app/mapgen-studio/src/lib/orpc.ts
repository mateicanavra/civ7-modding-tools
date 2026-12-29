import { createLocalClient } from "@civ7/local-api/client";
import type { InferClientOutputs } from "@orpc/client";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";

/** Use the same-origin host for authentication; the browser never receives daemon credentials. */
export const orpcClient = createLocalClient({
  url: typeof window === "undefined" ? "/rpc" : new URL("/rpc", window.location.origin).href,
});
/** Derive query keys and options from the projected client rather than a second contract. */
export const orpc = createTanstackQueryUtils(orpcClient);

export type StudioOutputs = InferClientOutputs<typeof orpcClient>;
export type StudioOperationsCurrent = StudioOutputs["operations"]["current"];
type StreamItem<T> = T extends AsyncIterable<infer Item> ? Item : never;
export type StudioEvent = StreamItem<StudioOutputs["studio"]["eventsWatch"]>;
export type StudioHelloEvent = Extract<StudioEvent, { type: "hello" }>;
export type StudioLiveGameEvent = StreamItem<StudioOutputs["studio"]["liveWatch"]>;
