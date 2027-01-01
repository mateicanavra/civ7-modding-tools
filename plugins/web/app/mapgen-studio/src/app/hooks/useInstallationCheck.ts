import type { RecipePanelProps } from "@civ7/mapgen-studio-ui";
import { useCallback, useState } from "react";
import { orpcClient, type StudioOutputs } from "../../lib/orpc";
import { type AuthoringState, useAuthoringStore } from "../../stores/authoringStore";
import { type StudioDaemonIdentity, sameStudioDaemonIdentity } from "../studioEventRecovery";

type Observation = StudioOutputs["saveDeploy"]["checkInstallation"];
type Check = {
  copy: AuthoringState["startingCopy"];
  message?: string;
};

const unavailable = "Installation check unavailable. Try again later.";
const messages = {
  matches: "Installation matched the saved catalog.",
  differs: "Installation differed from the saved catalog.",
  "source-changed": "The project copy changed or was removed. Reopen project maps to review it.",
  unavailable,
} satisfies Record<Observation["result"], string>;

function describe({ observedAt, result }: Observation) {
  const date = new Date(observedAt);
  if (!Object.hasOwn(messages, result) || !Number.isFinite(date.getTime())) return unavailable;
  return `${messages[result]} Checked ${date.toLocaleString()}.`;
}

/** A check belongs to one opened baseline, one uninterrupted connection and one click. */
export function useInstallationCheck() {
  const project = useAuthoringStore((s) => s.projectCopy);
  const copy = useAuthoringStore((s) => s.startingCopy);
  const [daemon, setDaemon] = useState<StudioDaemonIdentity | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const clearInstallationCheck = useCallback(() => setCheck(null), []);
  const onInstallationContext = useCallback((identity: StudioDaemonIdentity | null) => {
    setCheck(null);
    setDaemon(identity);
  }, []);

  const events = { daemon, clearInstallationCheck, onInstallationContext };
  if (
    !daemon?.serverInstanceId ||
    !daemon.serverStartedAt ||
    typeof project === "string" ||
    !copy?.mustExist
  ) {
    return { ...events, installationCheck: undefined };
  }

  // Both Open (even for the same ID) and baseline adoption replace startingCopy.
  // Editing the draft leaves it intact.
  const visible = check?.copy === copy ? check : null;
  const installationCheck = {
    name: project.name,
    id: project.id,
    pending: visible !== null && !visible.message,
    message: visible?.message,
    async onCheck() {
      if (useAuthoringStore.getState().startingCopy !== copy) return;
      const pending = { copy };
      setCheck(pending);
      let message = unavailable;
      try {
        const observation = await orpcClient.saveDeploy.checkInstallation(
          { recipe: project.recipe, configId: project.id, digest: copy.digest },
          { signal: AbortSignal.timeout(30_000) }
        );
        if (!sameStudioDaemonIdentity(daemon, observation)) {
          setCheck((active) => (active === pending ? null : active));
          return;
        }
        message = describe(observation);
      } catch {
        // A transport failure cannot identify a file or establish a difference.
      }
      if (useAuthoringStore.getState().startingCopy !== copy) return;
      setCheck((active) => (active === pending ? { copy, message } : active));
    },
  } satisfies RecipePanelProps["installationCheck"];
  return { ...events, installationCheck };
}
