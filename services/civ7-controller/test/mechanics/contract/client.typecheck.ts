import { type Client, type CreateClientOptions, createClient } from "@civ7/controller/client";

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

export type {
  // @ts-expect-error Empty context fields stay internal.
  Config,
  // @ts-expect-error The aggregate contract is private.
  Contract,
  // @ts-expect-error Only the options type describes the required dependency.
  Deps,
  // @ts-expect-error Empty context fields stay internal.
  Scope,
} from "@civ7/controller/client";

void client.shell.mapSelection({ expectedBoot: "A" });
// @ts-expect-error The shell supplies the selected script.
void client.shell.mapSelection({ expectedBoot: "A", mapScript: "other" });
