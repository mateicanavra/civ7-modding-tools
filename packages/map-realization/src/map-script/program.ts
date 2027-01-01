import { registerMap } from "./bootstrap.js";
import definition from "./definition.js";
import type { MapScriptInput } from "./input.js";

// The renderer supplies this lexical binding in the same module, before the invariant body.
declare const __mapInput: MapScriptInput;
// Fixed when compiling this definition, independent of the supplied envelope.
declare const __mapLogPrefix: string | undefined;
export default registerMap(definition, __mapInput, __mapLogPrefix);
