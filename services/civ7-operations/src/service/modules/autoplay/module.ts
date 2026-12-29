import { service } from "../../impl.js";
export const module = service.autoplay.use(async ({ context, next }) =>
  next({
    context: {
      operations: context.provided.operations,
      actor: context.invocation.actor,
      play: context.deps.play,
    },
  })
);
