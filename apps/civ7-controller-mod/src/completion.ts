import {
  type DiscoveryUnavailable,
  matchesTicket,
  parseSubmission,
  type Ticket,
} from "@civ7/controller-wire";
import type { createRealmEntry } from "./entry.js";

type Slot = { ticket: Ticket; expires: number; output?: string; consumed?: boolean };
const lifetimeMs = 5000;
const capacity = 128;

// Tuner serializes a Promise immediately as {}. Keep the async service call in
// this document and expose only synchronous strings to the socket.
export function withCompletion(
  enter: ReturnType<typeof createRealmEntry>,
  realm: Ticket["realm"],
  boot: string,
  current: () => boolean
) {
  const slots = new Map<string, Slot>();
  function begin(raw: unknown) {
    const { token, request } = parseSubmission(raw);
    const now = Date.now();
    for (const [id, slot] of slots) if (slot.expires <= now) slots.delete(id);
    if (!current() || slots.size >= capacity || slots.has(token))
      throw new Error("Controller submission unavailable");
    if (realm !== request.realm) {
      // A poll can reach the other document. Echo the requested realm without
      // disclosing this boot or admitting any work into the completion queue.
      if (request.operation === "instance.ping" && "discover" in request)
        return JSON.stringify({
          token,
          requestId: request.requestId,
          operation: request.operation,
          realm: request.realm,
          status: "unavailable",
        } satisfies DiscoveryUnavailable);
      throw new Error("Controller submission unavailable");
    }
    const ticket = {
      token,
      requestId: request.requestId,
      operation: request.operation,
      realm,
      boot,
    };
    const slot: Slot = { ticket, expires: now + lifetimeMs };
    slots.set(token, slot);
    // Sweeping at admission also bounds storage when a document suspends timers.
    if (typeof setTimeout === "function")
      setTimeout(() => {
        if (slots.get(token) === slot) slots.delete(token);
      }, lifetimeMs);
    function publish(output: string) {
      if (slots.get(token) === slot && current() && Date.now() < slot.expires) slot.output = output;
    }
    void enter(request).then(
      (reply) => publish(JSON.stringify({ ticket, status: "ready", reply })),
      () => publish(JSON.stringify({ ticket, status: "failed" }))
    );
    return JSON.stringify(ticket);
  }
  function take(raw: unknown) {
    const token = raw && typeof raw === "object" && "token" in raw ? raw.token : undefined;
    const slot = typeof token === "string" ? slots.get(token) : undefined;
    if (!slot || !current() || !matchesTicket(slot.ticket, raw) || slot.consumed)
      return JSON.stringify({ status: "missing" });
    if (Date.now() >= slot.expires) return JSON.stringify({ status: "expired" });
    if (!slot.output) return JSON.stringify({ ticket: slot.ticket, status: "pending" });
    const output = slot.output;
    // Retain only the short-lived duplicate guard. A second take cannot consume
    // data again, and a lost response never calls the native operation again.
    delete slot.output;
    slot.consumed = true;
    return output;
  }
  return Object.assign(enter, { begin, take });
}
