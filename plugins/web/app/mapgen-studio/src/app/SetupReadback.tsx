import { preHostSetup, setupIssue } from "@civ7/studio-run-workspace/launch-envelope";
import { Value } from "typebox/value";
import { labelForCiv7SetupValue } from "../features/civ7Setup/setupConfig";
import type { RunAttempt } from "../features/runInGame/session";
import type { RunInGameOperationStatus } from "../features/runInGame/status";

function choiceName({ parameter, playerId }: { parameter?: string; playerId?: number }) {
  const name = parameter?.replace(/([a-z])([A-Z])/g, "$1 $2") ?? "Setup";
  return playerId === undefined ? name : `Player ${playerId + 1} · ${name.replace(/^Player /, "")}`;
}

/** The exact attempt may explain a refusal even when no setup commands ran. */
export function describeSetupIssue(receipt: RunInGameOperationStatus, attempt: RunAttempt) {
  const issue = receipt.setupIssue;
  if (!Value.Check(setupIssue, issue)) return;
  const name = choiceName(issue);
  switch (issue.check) {
    case "controller-missing":
      return "Install Civ VII Controller in the selected Mods folder, then enable it in Additional Content > Add-ons.";
    case "controller-mismatch":
      return "The Civ VII Controller files do not match this installation. Keep the existing folder and check the selected Mods path and Controller version.";
    case "module-civ7-controller":
      if (receipt.host === "withheld") {
        if (receipt.setupWrites === "none")
          return "Check that Civ VII Controller is enabled in Additional Content > Add-ons.";
        // With a saved file, loading it is the first setup command. Civ checks modules again.
        if (receipt.setupWrites === "observed" && attempt.setupConfig.savedConfig)
          return "Civ could not verify Civ VII Controller after loading the saved setup. Check the add-ons required by that file or choose a compatible setup.";
      }
      return "Civ could not verify Civ VII Controller for this setup.";
    case "modules":
      return "Civ could not report its add-ons. Check the add-on list at the main menu.";
    case "saved-config":
      return "The saved setup is unavailable. Select an available file in Saved config.";
    case "saved-mod-incompatible":
      return "Civ cannot use an add-on required by this saved setup. Check your available add-ons or choose another saved setup.";
    case "saved-unverified":
      return "Civ could not verify the saved setup. Check the file and its add-ons.";
    case "option-read-only":
      return `${name} is locked by the current game setup.`;
    case "option-choice": {
      const { gameOptions, mapOptions, playerOptions } = attempt.setupConfig;
      const options =
        issue.playerId === undefined
          ? { ...gameOptions, ...mapOptions }
          : playerOptions.find((player) => player.playerId === issue.playerId)?.options;
      const value = options && Object.entries(options).find(([id]) => id === issue.parameter)?.[1];
      const choice = typeof value === "string" ? ` (${labelForCiv7SetupValue(value)})` : "";
      return `${name} cannot use the selected value${choice}. Choose a compatible value or saved setup.`;
    }
    case "option-unavailable":
      return `${name} is unavailable for this setup.`;
    case "shell-unavailable":
      return "Check that Civ VII is at the main menu with Civ VII Controller enabled.";
    case "map-eligibility":
    case "map-parameter":
      return "Civ could not select the draft map. Check the draft map registration in Civ VII Controller.";
    case "map-size-choice":
    case "size-range":
    case "size-defaults":
      return "Check the map size and player count for this game setup.";
    case "participating-slots":
    case "player-slots":
    case "player-slot":
      return "Civ could not confirm the requested player slots. Check the roster.";
    default:
      return `Civ could not verify ${name} (${issue.check}). Check the game setup.`;
  }
}

/** A sample from before Start is historical evidence, never an edit or loaded-world identity. */
export function SetupReadback({ sample }: { sample: RunInGameOperationStatus["preHostSetup"] }) {
  if (!Value.Check(preHostSetup, sample)) return null;
  return (
    <details className="text-data break-words">
      <summary className="cursor-pointer">Setup confirmed before Start</summary>
      <p>
        {labelForCiv7SetupValue(sample.mapSize)} · {sample.playerCount} players
      </p>
      <p>
        Map seed {sample.mapSeed} · Game seed {sample.gameSeed}
      </p>
      <ul>
        {sample.choices.map(({ parameter, playerId, value }) => (
          <li key={`${playerId ?? "game"}-${parameter}`}>
            {choiceName({ parameter, playerId })} ·{" "}
            {Array.isArray(value) ? value.join(", ") || "None" : String(value)}
          </li>
        ))}
      </ul>
    </details>
  );
}
