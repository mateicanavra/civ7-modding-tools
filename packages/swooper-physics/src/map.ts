import { map } from "@civ7/mapgen-game";
// Use the same emitted recipe bytes that the native package verifies.
import {
  projectStandardInitialSetup,
  STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS,
  standardBinding,
} from "../dist/recipes/standard.js";
import { standardDraft } from "./maps/draft.js";
import { SWOOPER_MAPS_MOD_DEFINITION } from "./mod-definition.js";

/** Standard's authored stages include the terrain and placement effects. */
export default map({
  ...standardDraft,
  authors: SWOOPER_MAPS_MOD_DEFINITION.authors.join(", "),
  recipe: standardBinding,
  initialSetup: {
    requestedMapOptions: STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS,
    requestedGameOptions: STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS,
    requestedPlayerOptions: STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS,
    project: projectStandardInitialSetup,
  },
});
