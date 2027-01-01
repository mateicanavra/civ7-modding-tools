import type { Civ7LocalClient } from "@civ7/local-api/client";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Errors, Flags } from "@oclif/core";
import { Effect, Schema } from "effect";
import { jsonFlag } from "../../play-flags.js";

type Restart = Civ7LocalClient["restart"];
type Request = Parameters<Restart["send"]>[0];
type Connect = () => Promise<Pick<Civ7LocalClient, "restart">>;

// Validate both the operator's JSON and the untrusted RPC reply before reporting a dispatch.
const closed = { onExcessProperty: "error" } as const;
const identifier = Schema.NonEmptyString.check(Schema.makeFilter((s) => [...s].length <= 128));
const target = Schema.Struct({
  serverInstanceId: Schema.NonEmptyString,
  target: Schema.Struct({
    realm: Schema.Literal("game"),
    boot: identifier,
    epoch: Schema.Int.check(Schema.isGreaterThan(0)),
  }),
});
const decodeTarget = Schema.decodeUnknownSync(target, closed);
const decodeRequest = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ requestId: identifier, expectedTarget: target })),
  closed
);
const decodeOutcome = Schema.decodeUnknownSync(
  Schema.Struct({
    requestId: identifier,
    dispatch: Schema.Literals(["sent", "not-dispatched", "indeterminate"]),
    reason: identifier,
  }),
  closed
);

const requestFlag = Flags.custom<Request>({
  parse: async (text) => {
    try {
      return decodeRequest(text);
    } catch {
      throw new Errors.CLIError("Pass the complete result.request JSON from game restart --json.", {
        exit: 2,
      });
    }
  },
});

const settings = "Check CIV7_LOCAL_API_URL and CIV7_LOCAL_API_TOKEN.";
const reconcile = "Do not repeat Restart. Use --receipt with the same request and check the game.";

async function execute(connect: Connect, send?: Request, receipt?: Request) {
  const request = send ?? receipt;
  if (!request) {
    const observed = await (await connect()).restart.target({});
    if (!observed) return { status: "unavailable", reason: "No verified game target." } as const;
    const expectedTarget = decodeTarget(observed);
    return {
      status: "prepared",
      request: { requestId: crypto.randomUUID(), expectedTarget },
    } as const;
  }

  // Client construction validates local settings before any RPC. A failed lookup
  // here still tells us nothing about a previous send.
  let api: Restart;
  try {
    api = (await connect()).restart;
  } catch {
    return {
      source: "cli",
      request,
      dispatch: send ? "not-dispatched" : "indeterminate",
      reason: settings,
    } as const;
  }
  const reply = send ? await api.send(request) : await api.receipt(request);
  if (reply === null)
    return { request, dispatch: "indeterminate", reason: "No matching receipt." } as const;
  const { requestId, dispatch, reason } = decodeOutcome(reply);
  if (requestId !== request.requestId) throw new Error("Unrelated Restart response.");
  return { request, dispatch, reason } as const;
}

export default function restart(connect: Connect) {
  return createOclifCommand({
    id: "game:restart",
    summary: "Prepare or request one single-player Restart through the shared Local API",
    description:
      "By default, only prepare a request. Save result.request and verify the target before " +
      "using --send. Restart can discard progress. A sent request does not confirm a new game " +
      "or guarantee the same seeds. Never retry an uncertain send. Check --receipt with the same request.",
    examples: [
      "<%= config.bin %> game restart --json",
      '<%= config.bin %> game restart --send "$request" --json',
      '<%= config.bin %> game restart --receipt "$request" --json',
    ],
    args: {},
    flags: {
      send: requestFlag({
        exclusive: ["receipt"],
        description: "Confirm Restart with the saved request JSON",
      }),
      receipt: requestFlag({
        exclusive: ["send"],
        description: "Look up the saved request JSON without sending",
      }),
      json: jsonFlag,
    },
    effect: ({ flags: { send, receipt } }) =>
      Effect.tryPromise({
        try: () => execute(connect, send, receipt),
        catch: () => {
          const request = send ?? receipt;
          if (!request)
            return {
              status: "unavailable",
              reason: "Cannot read the game target. " + settings,
            } as const;
          return {
            request,
            dispatch: "indeterminate",
            reason: send ? "No verified Restart response." : "Cannot verify the receipt.",
          } as const;
        },
      }).pipe(Effect.catch((failure) => Effect.succeed(failure))),
    present(result, cli, { flags }) {
      const ok = "dispatch" in result ? result.dispatch === "sent" : result.status === "prepared";
      if (flags.json) cli.log(JSON.stringify({ ok, result }));
      else if ("dispatch" in result) {
        cli.log(`Restart ${result.dispatch}: ${result.reason}`);
        if (result.dispatch === "sent")
          cli.log("Check the game separately. A new game is unconfirmed.");
        if (result.dispatch === "indeterminate") cli.log(reconcile);
        cli.log(JSON.stringify(result.request));
      } else if (result.status === "prepared") {
        cli.log("No Restart sent. Save this request and verify its target before using --send.");
        cli.log(JSON.stringify(result.request));
      } else cli.warn(result.reason);
      if (!ok) cli.exit(1);
    },
  });
}
