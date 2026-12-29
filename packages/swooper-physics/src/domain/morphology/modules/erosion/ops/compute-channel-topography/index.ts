import { createOp } from "@swooper/mapgen-core/authoring";
import contract from "./contract.js";
import strategies from "./strategies/index.js";

/** Produces channel topography from the supplied terrain. */
export default createOp(contract, { strategies });
