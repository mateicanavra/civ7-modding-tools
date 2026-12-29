import { impl } from "./impl.js";
import { router as game } from "./modules/game/router.js";
import { router as instance } from "./modules/instance/router.js";
import { router as shell } from "./modules/shell/router.js";

export const router = impl.router({ game, instance, shell });
