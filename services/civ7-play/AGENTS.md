# Play

Own player choices, priorities, preconditions, postconditions and no-repeat advice.
Expose the managed service through `@civ7/play/client`. Keep its router private.
The app supplies the authenticated invocation and projects an already-ready Controller
capability. Do not accept authority or target identity from an operation input.

Use `makePlayReader` for independent CLI reads and `makePlay` for the daemon's
autoplay, Restart, Begin and Return to Menu dependency. Neither managed client
may request an end turn.
In each `sealService` call, select individual procedures from the final guarded router
at their original paths in one inline `view`. The SDK binds that view. Only
the direct `createClient` factory calls `createRouterClient` with the full router.

Only Civ 7 Operations may receive the managed mutation capabilities.
Operations owns shared admission, records and duplicate suppression. Never open a
connection, install a mod, retry an uncertain operation or substitute a later game
instance for the selected one.

Run the project check with Nx. Tests use typed facts and conditional sends only.
An observation fixture is not a claim about native availability.
