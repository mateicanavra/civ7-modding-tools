import type { Invocation } from "./model/dto/index.js";
import type { Controller } from "./model/ports/index.js";

export type Context = {
  readonly deps: { readonly controller: Controller };
  readonly scope: undefined;
  readonly config: undefined;
  readonly invocation: Invocation;
  readonly provided: Readonly<Record<string, never>>;
};
