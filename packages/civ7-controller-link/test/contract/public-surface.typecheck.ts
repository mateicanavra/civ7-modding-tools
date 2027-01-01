import { type Connection, createController, createSharedController } from "@civ7/controller-link";
import type {
  BeginEvidence,
  RestartEvidence,
  ReturnToMenuEvidence,
  TurnEvidence,
} from "@civ7/controller-wire";

declare const connection: Connection;
declare const expected: TurnEvidence;
const independent = createController(connection);
const shared = createSharedController(connection);
const call = { requestId: "x", target: { realm: "game", boot: "d", epoch: 1 } } as const;
void independent.game.turnObserve(call);
void independent.game.autoplayObserve(call);
void independent.game.mapSummary({ ...call, expectedPlayerId: 0 });
// @ts-expect-error A summary cannot discover an unbound viewer.
void independent.game.mapSummary(call);
const bounds = { x: 0, y: 0, width: 1, height: 1 };
void independent.game.mapVisibility({ ...call, expectedPlayerId: 0, bounds });
void independent.game.mapGrid({ ...call, expectedPlayerId: 0, bounds });
// @ts-expect-error The grid cannot override the viewer or grant sight.
void independent.game.mapGrid({ ...call, expectedPlayerId: 0, bounds, includeHidden: true });
// @ts-expect-error Only a verified player precondition can bind a visibility read.
void independent.game.mapVisibility({ ...call, playerId: 0, bounds });
const path = { ...call, expectedPlayerId: 0, destination: { x: 8, y: 4 } };
void independent.game.unitPath({ ...path, unitId: { owner: 0, id: 7, type: 26 } });
// @ts-expect-error A path requires a complete component ID, even if ready could not recover its type.
void independent.game.unitPath({ ...path, unitId: { owner: 0, id: 7 } });
void shared.game.turnSend({ ...call, expected });
declare const waiting: BeginEvidence;
void shared.game.beginObserve(call);
void shared.game.beginSend({ ...call, expected: waiting });
// @ts-expect-error Begin needs the managed invocation.
independent.game.beginSend;
// @ts-expect-error Begin never infers readiness from a target alone.
void shared.game.beginSend(call);
// @ts-expect-error Begin has no settings.
void shared.game.beginSend({ ...call, expected: waiting, gameSeed: 1 });
declare const reviewed: ReturnToMenuEvidence;
void shared.game.returnToMenuObserve(call);
void shared.game.returnToMenuSend({ ...call, expected: reviewed });
// @ts-expect-error Independent controllers cannot leave the game.
independent.game.returnToMenuSend;
// @ts-expect-error The managed action requires reviewed game evidence.
void shared.game.returnToMenuSend(call);
declare const restart: RestartEvidence;
void shared.game.restartObserve({ ...call, expectedPlayerId: 0 });
void shared.game.restartSend({ ...call, expected: restart });
// @ts-expect-error The independent reader has no Restart binding.
independent.game.restartSend;
// @ts-expect-error Restart requires fresh game evidence.
void shared.game.restartSend(call);
// @ts-expect-error Restart cannot accept a seed.
void shared.game.restartSend({ ...call, expected: restart, mapSeed: 123 });
void shared.game.autoplayObserve(call);
// @ts-expect-error Admission cannot target an unbound connection.
void shared.game.turnSend({ requestId: "x", expected });
// @ts-expect-error Independent callers may check turn readiness only.
independent.game.turnSend;
// @ts-expect-error Autoplay configuration requires the shared binding.
independent.game.autoplayConfigure;
// @ts-expect-error Autoplay writes must use the managed operation service.
independent.game.autoplayStart;
// @ts-expect-error Stopping autoplay also requires the shared binding.
independent.game.autoplayStop;
// @ts-expect-error No host-supplied command text.
shared.execute;

const shell = { requestId: "s", target: { realm: "shell", boot: "b", epoch: 3 } } as const;
void independent.shell.sessionObserve(shell);
void independent.game.sessionObserve(call);
// @ts-expect-error Session reads require a target from discovery.
void independent.shell.sessionObserve({ requestId: "s" });
// @ts-expect-error The current viewer comes from the native document.
void independent.game.sessionObserve({ ...call, playerId: 1 });
void shared.shell.mapSelection(shell);
void shared.shell.exitToDesktop(shell);
// @ts-expect-error Only the shared writer can request application exit.
independent.shell.exitToDesktop;
// @ts-expect-error A shell target is required.
void shared.shell.exitToDesktop({ requestId: "s" });
// @ts-expect-error The native command is fixed.
void shared.shell.exitToDesktop({ ...shell, command: "exitToMainMenu" });
void shared.shell.moduleStatus({ ...shell, moduleIds: ["maps", "draft"] as const });
// @ts-expect-error An unscoped inventory is not exposed.
void shared.shell.moduleStatus(shell);
// @ts-expect-error The actual selection cannot be replaced by a caller's script.
void shared.shell.mapSelection({ ...shell, mapScript: "other" });
// @ts-expect-error A selection read cannot discover its own boot.
void shared.shell.mapSelection({ requestId: "s" });
void shared.shell.mapEligibility({ ...shell, desiredScript: "draft" });
// @ts-expect-error The desired script is required even if the shell has a selected map.
void shared.shell.mapEligibility(shell);
// @ts-expect-error Eligibility must be read in the pinned shell.
void shared.shell.mapEligibility({ requestId: "s", desiredScript: "draft" });

// @ts-expect-error Independent callers cannot edit setup.
independent.shell.setupApply;
// @ts-expect-error Independent callers cannot host.
independent.shell.hostStart;
// @ts-expect-error Host requires a pinned setup and a fresh observation.
void shared.shell.hostStart(shell);

// @ts-expect-error Installed map setup requires the managed connection.
independent.shell.namedApply;
// @ts-expect-error Installed map hosting requires the managed connection.
independent.shell.namedHost;
// @ts-expect-error No host without effective roster and selection evidence.
void shared.shell.namedHost(shell);
