import { DraftGameConsole } from "@/app/DraftGameConsole";
import { StudioProviders } from "@/app/StudioProviders";

/** Only the isolated browser fixture composes the submission controls. */
export function App() {
  return <StudioProviders GameBar={DraftGameConsole} />;
}
