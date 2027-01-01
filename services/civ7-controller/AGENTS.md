# Civ VII Controller

Run native operations inside the UI document. Only the local client is public.
Take document identity from the bootstrap and recheck it inside the handler.
Keep Play policy, delivery, logging, host APIs and resource acquisition outside.
Preserve partial and indeterminate outcomes when an invocation could have run.

Trace a [session read or Exit request](../../docs/system/direct-control/GAME-DOOR-INVARIANT.md)
from the host to the document. Check the [emitted modules](../../apps/civ7-controller-mod/test/runtime/realm.test.ts)
for stale targets and duplicate sends. Use the [system model](../../docs/projects/civ7-capability-realization/SYSTEM-MODEL.md)
for service placement.
