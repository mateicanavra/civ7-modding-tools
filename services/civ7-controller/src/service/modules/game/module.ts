import { service } from "../../impl.js";

export const module = service.game.use(({ context, next }) =>
  next({ context: { current: context.deps.instance } })
);
