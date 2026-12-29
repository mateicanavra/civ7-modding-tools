import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { Effect } from "effect";
import { observePlay } from "../../../observation.js";
import { componentId, jsonFlag } from "../../../play-flags.js";
import type { GameContext, Identify } from "../../../services.js";

const options = {
  max: Flags.integer({ description: "Maximum notifications", min: 1, max: 100, default: 25 }),
  radius: Flags.integer({
    description: "Ready unit observation radius",
    min: 0,
    max: 5,
    default: 2,
  }),
  "max-operations": Flags.integer({
    description: "Ready unit operation limit",
    min: 1,
    max: 256,
    default: 96,
  }),
  "expected-turn": Flags.integer({ description: "Previous turn number", min: 0 }),
  "expected-date": Flags.string({ description: "Previous turn date" }),
  "expected-ready-unit": componentId({
    description: "Previous first ready unit (ComponentID JSON)",
  }),
  "expected-boot": Flags.string({ description: "Previous Controller boot identity" }),
  "expected-epoch": Flags.integer({ description: "Previous Tuner connection epoch", min: 0 }),
  "skip-ready-unit": Flags.boolean({ description: "Only read notifications" }),
  "timeout-ms": Flags.integer({ description: "Total observation timeout", min: 1, default: 45000 }),
  json: jsonFlag,
};

type Check = { label: string; expected: unknown; actual: unknown; matches: boolean };

export default function rehydrate(identify: Identify) {
  return createOclifCommand({
    id: "game:play:rehydrate",
    summary: "Read the live session after restart or reconnect",
    description:
      "Compare the current turn, unit and target to prior observations. Expectations are never used to select a live target.",
    args: {},
    flags: options,
    effect: (context: GameContext<typeof options>) => {
      const { flags } = context;
      return observePlay(identify, context, {
        maxNotifications: flags.max,
        includeUnit: !flags["skip-ready-unit"],
        includeCity: false,
        radius: flags.radius,
        maxOperations: flags["max-operations"],
      }).pipe(
        Effect.timeout(flags["timeout-ms"]),
        Effect.match({
          onFailure: (error) => ({
            ok: false as const,
            error: error instanceof Error ? error.message : "Observation failed",
          }),
          onSuccess: ({ hud, readyUnit, target }) => {
            const checks: Check[] = [];
            for (const [label, expected, actual] of [
              ["turn", flags["expected-turn"], hud.turn],
              ["turn date", flags["expected-date"], hud.turnDate],
              ["controller boot", flags["expected-boot"], target.boot],
              ["connection epoch", flags["expected-epoch"], target.epoch],
            ] as const)
              if (expected !== undefined)
                checks.push({ label, expected, actual, matches: expected === actual });
            const expected = flags["expected-ready-unit"];
            const actual = hud.firstReadyUnitId;
            if (expected)
              checks.push({
                label: "first ready unit",
                expected,
                actual,
                matches:
                  actual !== null &&
                  actual.owner === expected.owner &&
                  actual.id === expected.id &&
                  actual.type === expected.type,
              });
            const warnings = checks
              .filter((check) => !check.matches)
              .map(
                (check) =>
                  check.label +
                  " mismatch: expected " +
                  JSON.stringify(check.expected) +
                  ", live " +
                  JSON.stringify(check.actual)
              );
            const status = !checks.length ? "unchecked" : warnings.length ? "mismatch" : "matches";
            const commonActions = [
              {
                kind: "refresh-notifications",
                label: "refresh live blockers",
                parameters: { maxNotifications: flags.max },
                readOnly: true,
                sendsMutation: false,
              },
              ...(actual
                ? [
                    {
                      kind: "inspect-ready-unit",
                      label: "inspect the current ready unit",
                      parameters: { unitId: actual },
                      readOnly: true,
                      sendsMutation: false,
                    },
                  ]
                : []),
              ...(hud.nextDecision
                ? [
                    {
                      kind: "handle-hud-decision",
                      label: "inspect the next decision",
                      parameters: {
                        category: hud.nextDecision.category,
                        target: hud.nextDecision.target,
                      },
                      readOnly: true,
                      sendsMutation: false,
                    },
                  ]
                : []),
            ];
            return {
              ok: true as const,
              snapshot: {
                source: "play",
                purpose: "restart-rehydration",
                capturedAt: new Date().toISOString(),
                target,
                notifications: hud,
                readyUnit,
                continuity: { status, checks, warnings },
                commonActions,
                notes: [
                  "Compare the live target before acting. A matching turn does not establish permission or prove the prior action completed.",
                ],
              },
            };
          },
        })
      );
    },
    present(result, cli, { flags }) {
      if (flags.json) cli.log(JSON.stringify(result));
      else if (result.ok) {
        const { notifications, continuity, commonActions } = result.snapshot;
        cli.log(
          "Live turn: " + notifications.turn + " (" + (notifications.turnDate ?? "unknown") + ")"
        );
        cli.log("Continuity: " + continuity.status);
        for (const warning of continuity.warnings) cli.log("Warning: " + warning);
        cli.log(
          "Blocker: " +
            (notifications.blocker ?? "none") +
            "; next decision: " +
            (notifications.nextDecision?.category ?? "none")
        );
        cli.log("First ready unit: " + JSON.stringify(notifications.firstReadyUnitId));
        for (const action of commonActions) cli.log("- " + action.label);
      } else cli.warn(result.error);
      if (!result.ok) cli.exit(1);
    },
  });
}
