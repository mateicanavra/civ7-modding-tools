import type {
  AutoplayOptions,
  GameRequest,
  NativeCall,
  PingRequest,
  TurnEvidence,
} from "@civ7/controller-wire";

const discovery: PingRequest = {
  version: 1,
  operation: "instance.ping",
  realm: "game",
  discover: true,
  requestId: "p",
};
const options: AutoplayOptions = { pause: false, turns: 1 };
const applied: NativeCall = { field: "pause", value: false };
declare const expected: TurnEvidence;
const target = { version: 1, realm: "game", expectedBoot: "A", requestId: "t" } as const;
const turn: GameRequest = { ...target, operation: "game.turnSend", input: { expected } };
// @ts-expect-error A game operation cannot discover its own target.
const unbound: GameRequest = { ...discovery, operation: "game.turnObserve", input: {} };
// @ts-expect-error A raw method name has no wire vocabulary.
const arbitrary: GameRequest = { ...target, operation: "eval", input: {} };
void [options, applied, turn, unbound, arbitrary];
