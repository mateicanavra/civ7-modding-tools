import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Current, Empty } from "../../../model/dto/index.js";

import { recordErrors } from "../../../model/errors/index.js";
export const current = oc.errors(recordErrors).input(standard(Empty)).output(standard(Current));
