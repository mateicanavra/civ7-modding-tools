import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import { type GameRequest, parseGameRequest } from "./game.js";
import { type PingRequest, parseRequest } from "./ping.js";
import { parseShellRequest, type ShellRequest } from "./shell.js";
import { closed, Id } from "./values.js";

// A single caller request can include several native observations. Each exchange
// has a fresh token, independent of the caller's durable request identity.
const token = Type.String({
  pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
});
const Submission = Type.Object({ token, request: Type.Unknown() }, closed);
const Ticket = Type.Object(
  {
    token,
    requestId: Id,
    operation: Id,
    realm: Type.Union([Type.Literal("game"), Type.Literal("shell")]),
    boot: Id,
  },
  closed
);
export type Ticket = Static<typeof Ticket>;
const Completion = Type.Union([
  Type.Object({ ticket: Ticket, status: Type.Literal("pending") }, closed),
  Type.Object({ ticket: Ticket, status: Type.Literal("ready"), reply: Type.Unknown() }, closed),
]);

export type ControllerRequest = PingRequest | ShellRequest | GameRequest;

export function parseControllerRequest(raw: unknown): ControllerRequest {
  if (raw && typeof raw === "object" && "operation" in raw) {
    if (raw.operation === "instance.ping") return parseRequest(raw);
    if ("realm" in raw && raw.realm === "shell") return parseShellRequest(raw);
  }
  return parseGameRequest(raw);
}

export function parseSubmission(raw: unknown) {
  if (!Check(Submission, raw)) throw new Error("Invalid Controller submission");
  return { token: raw.token, request: parseControllerRequest(raw.request) };
}

export function parseTicket(raw: unknown, token: string, request: ControllerRequest) {
  if (
    !Check(Ticket, raw) ||
    raw.token !== token ||
    raw.realm !== request.realm ||
    raw.operation !== request.operation ||
    raw.requestId !== request.requestId
  )
    throw new Error("Uncorrelated Controller ticket");
  return raw;
}

export function matchesTicket(ticket: Ticket, raw: unknown): raw is Ticket {
  return (
    Check(Ticket, raw) &&
    ticket.token === raw.token &&
    ticket.boot === raw.boot &&
    ticket.realm === raw.realm &&
    ticket.operation === raw.operation &&
    ticket.requestId === raw.requestId
  );
}

// Terminal errors (missing, failed, expired) never constitute operation evidence.
export function parseCompletion(ticket: Ticket, raw: unknown) {
  if (!Check(Completion, raw) || !matchesTicket(ticket, raw.ticket))
    throw new Error("Missing or uncorrelated Controller completion");
  return raw;
}
