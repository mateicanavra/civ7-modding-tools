import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterContractClient } from "@orpc/contract";
import type { LocalContract } from "./api.js";

export type Civ7LocalClient = RouterContractClient<LocalContract>;

/** The web entry uses its same-origin route. Only trusted local callers carry credentials. */
export function createLocalClient({
  url,
  headers,
}: {
  url: string;
  headers?: Readonly<Record<string, string>>;
}): Civ7LocalClient {
  const base = url === "/rpc" ? undefined : new URL(url);
  const local = base && ["127.0.0.1", "[::1]", "localhost"].includes(base.hostname);
  const sameOrigin = base && typeof location !== "undefined" && base.origin === location.origin;
  if (
    (headers && !local) ||
    (base &&
      ((!local && !sameOrigin) ||
        !["http:", "https:"].includes(base.protocol) ||
        base.username ||
        base.password ||
        base.search ||
        base.hash ||
        base.pathname !== "/rpc"))
  )
    throw new Error("Expected a local or same-origin /rpc endpoint.");
  return createORPCClient<Civ7LocalClient>(
    new RPCLink({
      origin: base?.origin,
      url: "/rpc",
      headers,
      fetch: (endpoint, init) => globalThis.fetch(endpoint, { ...init, redirect: "error" }),
    })
  );
}
