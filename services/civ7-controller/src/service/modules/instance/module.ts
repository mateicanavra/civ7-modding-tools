import { service } from "../../impl.js";

export const module = service.instance.use(({ context, next }) =>
  next({ context: { instance: context.deps.instance } })
);
