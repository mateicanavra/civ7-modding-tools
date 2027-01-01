import {
  ChoiceValue,
  equalChoice,
  type SetupChoice,
  type SetupIssue,
} from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";

type Bindings = ReturnType<NonNullable<Document["start"]>>;
type Parameters = NonNullable<Bindings["GameSetup"]>;
export function issue(
  { parameter, playerId }: SetupChoice,
  check: SetupIssue["check"]
): SetupIssue {
  return { check, parameter, ...(playerId === undefined ? {} : { playerId }) };
}

export function readChoice(native: Parameters, wanted: SetupChoice): SetupChoice | SetupIssue {
  const { parameter, playerId, value } = wanted;
  const p =
    playerId === undefined
      ? native.findGameParameter(parameter)
      : native.findPlayerParameter?.(playerId, parameter);
  if (!p || p.invalidReason !== 0) return issue(wanted, "option-unavailable");
  const current = Array.isArray(value) ? p.values?.map((v) => v.value) : p.value?.value;
  if (
    !Check(ChoiceValue, current) ||
    typeof current !== typeof value ||
    (Array.isArray(value)
      ? p.values?.some((v) => v.invalidReason !== 0)
      : p.value?.invalidReason !== 0)
  )
    return issue(wanted, "option-unavailable");
  if (!equalChoice(value, current)) {
    if (p.readOnly !== false) return issue(wanted, "option-read-only");
    if (
      typeof (playerId === undefined
        ? native.setGameParameterValue
        : native.setPlayerParameterValue) !== "function"
    )
      return issue(wanted, "option-unavailable");
  }
  const domain = p.domain?.possibleValues;
  if (typeof value === "string" || Array.isArray(value) || domain?.length) {
    if (!domain) return issue(wanted, "option-choice");
    for (const item of Array.isArray(value) ? value : [value]) {
      const matches = domain.filter((v) => v.value === item);
      if (matches.length !== 1 || matches[0].invalidReason !== 0)
        return issue(wanted, "option-choice");
    }
  }
  return { ...wanted, value: current };
}

export function writeChoice(native: Parameters, wanted: SetupChoice) {
  const { parameter, playerId, value } = wanted;
  if (playerId === undefined) native.setGameParameterValue(parameter, value);
  else if (native.setPlayerParameterValue)
    native.setPlayerParameterValue(playerId, parameter, value);
  else throw new Error("Missing player setter");
}
