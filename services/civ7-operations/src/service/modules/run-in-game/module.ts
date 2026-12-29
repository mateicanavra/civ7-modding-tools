import { service } from "../../impl.js";
export const module = service.runInGame.use(async ({ context, next }) =>
  next({
    context: {
      operations: context.provided.operations,
      actor: context.invocation.actor,
    },
  })
);
