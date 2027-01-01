# Civ 7 Operations

Own admission, cancellation, durable receipts and reconciliation for Save and Deploy, Run in Game, autoplay, installed Start, Restart, deliberate Begin, confirmed return to menu and native Exit to Desktop. Use the authenticated actor from the Local API and the selected host's adapters. Keep one writer across all callers through settlement and cleanup.

The host configures each allowed actor and its Play permissions once per Operations instance. Middleware checks membership for managed and direct clients. Recover the original actor’s matching receipt before checking fresh Play permissions. For a new action, check read and the specific grant before observing the player. Native evidence identifies a participant and target. It cannot grant permission. Autoplay status and Restart target require only read. A limited Play grant does not restrict other Operations capabilities such as Save.

The daemon supplies physical storage, installation and native observations. Play owns player intent and verification. Consume the bound service client, not its router or contract. Import only from `@civ7/operations/client`. Never repeat a possible effect after losing the reply.

[Exit to Desktop](src/service/modules/exit/AGENTS.md) has a separate host grant and no player context. A lost native response leaves dispatch uncertain. Never infer process closure from that response.

Installed Start holds the installation claim through Host. Resolve one registration from the selected files and preserve setup exposure separately from Host. Never install or replace a map on this path.

[Session actions](src/service/modules/session/AGENTS.md) share one game writer and one recovery policy. The selected Play writer exposes the three session actions and five autoplay procedures. Bind only the permission for the chosen action alongside read. Neither managed Play selection grants `turn.request`. Keep autoplay's reviewed settings and partial activation evidence separate from session receipts.

For lost replies, follow [Studio and map deployment](../../docs/system/ARCHITECTURE.md#studio-and-map-deployment).
For a displaced project file, [preserve the source copies](../../docs/system/studio/save-recovery.md).

Verify with `nx run civ7-operations:check` and offline adapters.
