import { registerSwooperMap } from "./bootstrap.js";
import type { SwooperMapInput } from "./input.js";

// The renderer supplies this lexical binding in the same module, before the invariant body.
declare const __swooperMapInput: SwooperMapInput;

export default registerSwooperMap(__swooperMapInput);
