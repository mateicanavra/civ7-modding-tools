import { service } from "../../impl.js";
import { player } from "../../model/policy/index.js";

export const module = service.returnToMenu.use(async ({ context, next }) =>
  next({ context: { play: player(context) } })
);
