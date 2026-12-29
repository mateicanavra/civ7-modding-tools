import { service } from "../../impl.js";

export const module = service.shell.use(({ context, next }) =>
  next({ context: { current: context.deps.instance } })
);
