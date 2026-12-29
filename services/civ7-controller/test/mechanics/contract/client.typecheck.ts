import { type Client, createClient, type CreateClientOptions } from "@civ7/controller/client";

const options = {
  deps: { instance: () => ({ realm: "shell", boot: "A" }) },
} satisfies CreateClientOptions;
const client: Client = createClient(options);
void client.instance.ping({ realm: "shell", expectedBoot: "A" });

// @ts-expect-error A snapshot cannot recheck the current document.
createClient({ deps: { instance: options.deps.instance() } });
// @ts-expect-error The caller supplies no scope.
createClient({ ...options, scope: {} });
// @ts-expect-error The caller supplies no configuration.
createClient({ ...options, config: {} });
// @ts-expect-error The aggregate contract is private.
export type { Contract } from "@civ7/controller/client";
// @ts-expect-error Only the options type describes the required dependency.
export type { Deps } from "@civ7/controller/client";
// @ts-expect-error Empty context fields stay internal.
export type { Scope } from "@civ7/controller/client";
// @ts-expect-error Empty context fields stay internal.
export type { Config } from "@civ7/controller/client";
