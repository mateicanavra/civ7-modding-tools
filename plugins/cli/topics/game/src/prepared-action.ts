import { type Command, Errors, Flags } from "@oclif/core";
import { Effect, Schema } from "effect";
import { jsonFlag } from "./play-flags.js";

type Action = "Exit" | "Restart" | "Start" | "Begin" | "Return to menu";
export const closed = { onExcessProperty: "error" } as const;
export const identifier = Schema.NonEmptyString.check(
  Schema.makeFilter((s) => [...s].length <= 128)
);

export function targetFor<const Realm extends "game" | "shell">(realm: Realm) {
  return Schema.Struct({
    serverInstanceId: Schema.NonEmptyString,
    target: Schema.Struct({
      realm: Schema.Literal(realm),
      boot: identifier,
      epoch: Schema.Int.check(Schema.isGreaterThan(0)),
    }),
  });
}

export function requestFlags<R extends { requestId: string }>(
  action: Action,
  decode: (value: unknown) => R
) {
  const flag = Flags.custom<{ request: R }>({
    parse: async (text) => {
      try {
        return { request: decode(JSON.parse(text)) };
      } catch {
        throw new Errors.CLIError(
          `Pass the complete result.request JSON from game ${action.toLowerCase().replaceAll(" ", "-")}.`,
          { exit: 2 }
        );
      }
    },
  });
  return {
    send: flag({
      exclusive: ["receipt"],
      dependsOn: action === "Return to menu" ? ["discard-unsaved-progress"] : [],
      description: `Confirm ${action} with the saved request JSON`,
    }),
    receipt: flag({
      exclusive: ["send"],
      description: "Look up the saved request JSON without sending",
    }),
    json: jsonFlag,
  };
}

// Validate RPC replies independently of the static client type. A lost Start can change
// setup even if we cannot establish whether the game was hosted.
const refusal = Schema.Struct({
  kind: Schema.Literal("refused"),
  requestId: identifier,
  reason: Schema.String.check(
    Schema.isMaxLength(64),
    Schema.isPattern(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/)
  ),
});
export const decodeStartRefusal = Schema.decodeUnknownOption(refusal, closed);
const decodeHost = Schema.decodeUnknownSync(
  Schema.Struct({
    requestId: identifier,
    mapScript: Schema.optionalKey(Schema.NonEmptyString),
    setupWrites: Schema.Literals(["none", "possible", "observed"]),
    host: Schema.Literals(["withheld", "returned-true", "returned-false", "unknown"]),
    reason: identifier,
  }),
  closed
);
const decodeDispatch = Schema.decodeUnknownSync(
  Schema.Struct({
    requestId: identifier,
    dispatch: Schema.Literals(["sent", "not-dispatched", "indeterminate"]),
    reason: identifier,
  }),
  closed
);

function unavailable(action: Action, reason: string, beforeSend = false) {
  return action === "Start"
    ? ({
        setupWrites: beforeSend ? "none" : "possible",
        host: beforeSend ? "withheld" : "unknown",
        reason,
      } as const)
    : ({ dispatch: beforeSend ? "not-dispatched" : "indeterminate", reason } as const);
}

type Client<R> = {
  send(request: R): Promise<unknown>;
  receipt(request: R): Promise<unknown>;
};

export function runAction<R extends { requestId: string }, C extends Client<R>>(
  action: Action,
  connect: () => Promise<C>,
  { send, receipt, now }: { send?: { request: R }; receipt?: { request: R }; now?: boolean },
  prepare: (api: C, requestId: string) => Promise<R | typeof refusal.Type | null>
) {
  const settings =
    action === "Exit"
      ? "Check the running Studio session or managed Local API settings."
      : "Check CIV7_LOCAL_API_URL and CIV7_LOCAL_API_TOKEN.";
  // Keep the exact request on any failure after preparation, including --now.
  async function settle(api: C, request: R) {
    try {
      const reply = receipt ? await api.receipt(request) : await api.send(request);
      if (reply === null) return { request, ...unavailable(action, "No matching receipt.") };
      const { requestId, ...result } =
        action === "Start" ? decodeHost(reply) : decodeDispatch(reply);
      if (requestId !== request.requestId) throw new Error("Unrelated response.");
      return { request, ...result };
    } catch {
      const reason = receipt ? "Cannot verify the receipt." : `No verified ${action} response.`;
      return { request, ...unavailable(action, reason) };
    }
  }

  const request = (send ?? receipt)?.request;
  return Effect.tryPromise({
    try: async () => {
      if (!request) {
        const requestId = crypto.randomUUID();
        const api = await connect();
        const prepared = await prepare(api, requestId);
        if (!prepared || prepared.requestId !== requestId)
          return {
            status: "unavailable",
            reason:
              action === "Restart" ? "No verified game target." : `No verified ${action} target.`,
          } as const;
        if ("kind" in prepared) return { status: "unavailable", reason: prepared.reason } as const;
        if (action === "Exit" && now) return settle(api, prepared);
        return { status: "prepared", request: prepared } as const;
      }

      // A local settings error can rule out a new send but cannot resolve a previous one.
      let api: C;
      try {
        api = await connect();
      } catch {
        return { source: "cli", request, ...unavailable(action, settings, !!send) } as const;
      }
      return settle(api, request);
    },
    catch: () =>
      ({ status: "unavailable", reason: `Cannot prepare ${action}. ${settings}` }) as const,
  }).pipe(Effect.catch((failure) => Effect.succeed(failure)));
}

type Result = Effect.Success<ReturnType<typeof runAction>>;
export function presentAction(action: Action, result: Result, cli: Command, json: boolean) {
  const ok =
    "host" in result
      ? result.host === "returned-true"
      : "dispatch" in result
        ? result.dispatch === "sent"
        : result.status === "prepared";
  if (json) cli.log(JSON.stringify({ ok, result }));
  else if ("status" in result) {
    if (result.status === "prepared") {
      if (action === "Return to menu")
        cli.log(
          "No return requested. Verify the target, player and turn. Leaving discards unsaved progress. " +
            "Only confirm with --send and --discard-unsaved-progress if ready to leave."
        );
      else if (action === "Exit")
        cli.log(
          "No Exit sent. Verify the main menu and save this shell request before using --send."
        );
      else
        cli.log(`No ${action} sent. Save this request and verify its target before using --send.`);
      cli.log(JSON.stringify(result.request));
    } else if (action === "Start") {
      cli.warn(`No Start request was prepared. ${result.reason}`);
    } else cli.warn(result.reason);
  } else {
    if ("host" in result) {
      if ("mapScript" in result && result.mapScript)
        cli.log(`Selected script: ${JSON.stringify(result.mapScript)}`);
      cli.log(`Setup writes: ${result.setupWrites}. Host: ${result.host}. ${result.reason}`);
    } else cli.log(`${action} ${result.dispatch}: ${result.reason}`);
    if (action === "Return to menu")
      cli.log(
        "Check the main menu separately. Do not resend. Keep the same request for --receipt."
      );
    else if (action === "Exit")
      cli.log(
        "Do not resend or click Exit again. Keep this request for --receipt.\n" +
          "Run civ7 game status --session. If the same menu is still interactive, Civ VII stayed open.\n" +
          "Check the original process separately before changing settings or databases."
      );
    else if (ok)
      cli.log(
        action === "Begin"
          ? "The readiness notification was sent. Check GameStarted separately."
          : "Check the game separately. A new game is unconfirmed."
      );
    else
      cli.log(
        `Do not repeat ${action}. Keep this request for --receipt. ` +
          "Once the game is available, run civ7 game map summary --json and check for GameStarted on the intended game."
      );
    cli.log(JSON.stringify(result.request));
  }
  if (!ok) cli.exit(1);
}
