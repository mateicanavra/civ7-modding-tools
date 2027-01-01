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

type RealmDocument = NonNullable<ReturnType<CreateClientOptions["deps"]["instance"]>>;
declare const exit: ReturnType<NonNullable<RealmDocument["desktopExit"]>>;
exit.ui?.canExitToDesktop();
exit.engine?.call("exitToDesktop");
// @ts-expect-error A second no-payload call in the same menu is outside the exit binding.
exit.engine?.call("startGame");
// @ts-expect-error Return to Menu belongs to the game document.
exit.engine?.call("exitToMainMenu");
// @ts-expect-error The desktop selector has no payload.
exit.engine?.call("exitToDesktop", true);
// @ts-expect-error Capability checks take no operands.
exit.ui?.canExitToDesktop(true);

void client.shell.mapSelection({ expectedBoot: "A" });
void client.shell.moduleStatus({ expectedBoot: "A", query: { moduleIds: ["maps"] } });
// @ts-expect-error Module evidence requires an expected shell boot.
void client.shell.moduleStatus({ query: { moduleIds: ["maps"] } });
// @ts-expect-error The shell supplies the selected script.
void client.shell.mapSelection({ expectedBoot: "A", mapScript: "other" });
void client.shell.mapEligibility({ expectedBoot: "A", query: { desiredScript: "draft" } });
void client.shell.mapEligibility({
  expectedBoot: "A",
  // @ts-expect-error Only the shell can supply the actual selection.
  query: { desiredScript: "draft", selectedScript: "draft" },
});
