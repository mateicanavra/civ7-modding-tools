# Civ VII on Habitat: which decisions survive?

**Discovery review, not a construction plan.** Compare the existing Civ VII
system with Habitat CLI/SDK 0.28.2. Recheck the installed pair before use.
Keep the [product model](SYSTEM-MODEL.md) and [source dispositions](SOURCE-RECONCILIATION.md).
The original 0.5.5 service refusal was real. Its version number is not the
target. No new service, resource, client API or package is approved here.

## Start with the decisions we already made

- **#2164, 5c7fb7e92** built the [Tuner contract](../../../resources/civ7-tuner/contract.ts)
  and [local socket provider](../../../resources/civ7-tuner/providers/local-socket/index.ts).
  They already own named-state discovery, dispatch facts, session epochs,
  reset and scoped release. #2166 added a separate window-capture lifetime.
- **#2167, 995d90754** described host-side control. **#2171, 1c4a7d47d**
  deliberately replaced that design: Controller runs in the game; Play owns
  intent. Tuner stays host-side. No second Controller resource unless it
  actually has a separately managed lifetime. The old [corpus](CORPUS.md)
  is source evidence, not a recipe for recreating host control.
- At `a1418d209`, Studio used the [direct-control session](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/studio-server/src/services/Civ7TunerSession.ts).
  A tested standalone provider does not mean Studio has switched. Preserve
  lazy connect, shared leases, fault recovery, admission and shutdown.

## Follow one real request

Read the [design principles](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/docs/system/HABITAT_DESIGN_PHILOSOPHY.md),
[ownership laws](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/docs/system/HABITAT_ARCHITECTURE.md#42-semantic-direction),
[request guide](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/docs/system/plugin-invocation.md)
and [runtime sequence](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/docs/system/HABITAT_RUNTIME_REALIZATION.md#24-normative-lifecycle-and-reference-assembly-flows)
together. In the released [greeting example](https://github.com/rawr-ai/rawr-hq-template/tree/habitat-cli-v0.28.2/apps/habitat/generators/example),
the words contract describes a capability. The dictionary provider supplies
it. The service declares `resourceDep(words)`, the CLI topic declares
`useService`, and the app profile chooses the provider. The command calls
the supplied client with `withInvocation`. That supplies caller context,
not transport. The service's own router is the sole local implementation.

For Civ VII, distinguish assembly from execution:

```text
Build:  official corpus -> generated API types -> Controller -> mod -> game
Host:   app selects profile -> provider owns Tuner -> ready host capability
Call:   CLI or Studio -> admitted caller -> Play or Civ 7 Operations
        -> typed Controller operation -> host delivery over Tuner
        -> realm-local ingress -> Controller router -> observed result
```

This is a responsibility map. The crossing is not yet qualified. A package
can supply reusable code without any runtime lifecycle. A resource is not
an obligatory stop between every package and service. Neither Play nor
Controller gets the socket. Reserve raw probes for separate research.

## What to prove before replacing anything

**Host composition.** In-process service clients are solved. Use the managed
client or the service export's local `createClient` with ready inputs as
[demonstrated](habitat-migration-discovery.md). No public `bindClient`,
second router or in-game HTTP. A managed `serviceDep` constructs a sibling
locally. The [process runtime](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/runtime/process-runtime/src/create-process-runtime.ts)
has an adapter input that [public startup](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/sdk/src/app/start-app.ts)
does not expose. Do not specify `semanticDep` as an already-working injection
path, including for Studio file effects. Prove one packaged host call with
the existing Tuner capability and public APIs. Compare against a caller
with ready inputs. A provider may depend on another declared resource, but
that alone is not reason to create another resource. Escalate a minimal
failing consumer before inventing a framework. A type-only import may keep
game code out of the host bundle; it does not validate a reply.

**Tuner.** The intake provider connected on acquisition. The managed
replacement must defer socket access until a query or command.
Show offline help, a local Studio operation
with zero socket attempts, an unavailable live operation, then correct game
realm and boot on the same operation. Reject malformed responses, mismatched
correlations, wrong boots and stale epochs. Test a concurrent read and
shutdown. Neither a socket epoch nor a Tuner state number identifies a boot.

A loopback probe of the #2164 provider exposed a pre-dispatch race. In an
open acquisition scope, fork a harmless named-state execute, hold the peer's
state-list reply, await interruption of the child, then reply. The peer
observed **state query, interruption completed, command write**. The normal
control observed query then write. The [session](../../../resources/civ7-tuner/providers/local-socket/session.ts)
can outlive the waiting Effect. Require zero writes in the interrupted case,
continued use by another caller and one release. After a write, a lost
reply is uncertain, not permission to repeat. This was not a game test or
a reproduction in the production daemon.

**Transport repair (e5ef9d8c2).** The [loopback suite](../../../resources/civ7-tuner/providers/local-socket/test/execution/lifecycle.test.ts)
now holds discovery across cancellation and reset. The built export sent
only the sibling command after interruption, rediscovered the state on a
new connection and reported that connection's epoch with the result. A
peer disconnect after a write returned that epoch with indeterminate
dispatch. This does not qualify the remote Controller or actor outcome.

**Workspace.** Extend Habitat's verified CI through Nx. Do not run a
second CI graph. Preserve existing dependency constraints and require a
real boundary graph. In the intake checkout, enumerating tracked
`plugins/mod/**/*.ts` with ESLint's `isPathIgnored` and
[the boundary config](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/eslint.boundaries.config.mjs) skipped 1,366
of 1,366 paths. Its broad mod exclusion also matched authored source.
The count measures missing coverage. The replacement `eslint.config.mjs`
must check authored source. Test a forbidden dependency
and a valid self-import in authored code; exclude generated output precisely.
Warm the docs check and edit only a referenced source anchor to test cache
inputs. Independently compare expected owners, evaluated rule IDs, executed
targets and dependency edges. #2377 restores two policy edges, not all of
these guarantees. Do not reinstall the retired Stop hook or enable CI here.

**Controller and Play.** Select a released service layout by its required
features, not its version number. The generator and the installed policy
pack answer different questions. Keep the service client public, router and
implementation private. Extend the V8 import checks beyond the generated API
to the actual Controller and its emitted bundle. Test loader, shell, game,
return-to-shell and asynchronous completion separately. A success response
is not an observed gameplay outcome. Play owns uncertain-action reconciliation.

**Applications.** Compare Habitat internal RPC against the existing first-party
`/rpc` mount, not OpenAPI by default. Prove trusted ingress, all existing
procedure paths (70 control and 21 Studio at intake), errors, refused lifecycle
start without dispatch, stream replay, disconnect and finalization. Keep
health and static content. Check packaged CLI discovery and cold help before
changing Oclif versions. Save carries the caller's request ID and the issuing
daemon's identity. Operations allocates a request ID for each Run.
After a lost Save reply, look up the original submission without
resubmitting. A workflow event ID cannot establish completion. See
[Save recovery](SYSTEM-MODEL.md#mapgen-realization-chains).
Test cancellation before and after mutation and rollback on failed
deployment. See the [Studio decision](pre-migration-reconciliation.md#studio-readiness).

**Game data and delivery.** Keep the generated API and one-shot executables
on supported kinds unless a real runtime role requires a change. Pinned API
projection is not installed-data currentness. A local rule owner does not
make a portable Swooper definition a selected Habitat plugin. Check the
actual package roots, recipe exports, error paths and Studio preview before
changing that classification. Preserve generic mod rendering and
product-specific installation. Change a deployed byte without changing the
file count: a matching count must not certify installation. Then test loader
and game behavior separately.

These are review conditions, not new permanent roles. Workspace verification,
game/resources and applications can own the three independent comparisons.
The [brief](habitat-migration-brief.md) requires an exact destination file map
before proposing any migration branches.
