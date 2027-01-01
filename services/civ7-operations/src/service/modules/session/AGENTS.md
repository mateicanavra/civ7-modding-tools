# Player session actions

Use this module for Begin, Restart and Return to Menu. Each procedure receives
the authenticated actor, the shared Operations owner and the bound Play writer.
The Local API keeps its existing routes. Do not derive stored action kinds or
request fingerprints from internal procedure names.

- Begin requires a fresh manual-ready participant. Never chain it to Start or Restart.
- Restart observes a readable target separately from checking the restart grant.
- Return to Menu prepares one manual single-player session for confirmation.
  Preparation replaces only that actor's previous review. Consume the matching
  review once under the writer and recheck the participant and turn before sending.

Recover the original attempt before claiming the writer and again under it.
Check daemon, document and permission before persisting admission. Bind Play
to the participant with read and only the requested action. A missing reply
spends that attempt. Read its receipt without acquiring an installation,
spending a new review or sending again. Dispatch alone cannot establish arrival.

See [Civ 7 Operations](../../../../AGENTS.md).
