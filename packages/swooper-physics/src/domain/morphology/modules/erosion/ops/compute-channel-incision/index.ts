import { createOp } from "@swooper/mapgen-core/authoring";
import contract from "./contract.js";
import strategies from "./strategies/index.js";

/** Computes channel incision using the configured erosion strategy. */
export default createOp(contract, { strategies });
