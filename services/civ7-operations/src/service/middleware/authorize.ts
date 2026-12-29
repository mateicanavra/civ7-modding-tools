import { ORPCError } from "@orpc/server";
import { isPortableJsonValue } from "@swooper/mapgen-config";
import { base } from "../base.js";

export const middleware = base.middleware(async ({ context, next }, input) => {
  if (!context.provided.operations.allows(context.invocation.actor))
    throw new ORPCError("FORBIDDEN");
  // Root middleware runs before the native schema traversal. Refuse accessors
  // and non-JSON values before any structural check may inspect them.
  if (!isPortableJsonValue(input)) throw new ORPCError("BAD_REQUEST");
  return next();
});
