import { standard } from "@habitat-ai/sdk/service/schema";
import { Refusal } from "../dto/index.js";

export const recordErrors = {
  INTERNAL_SERVER_ERROR: { status: 500, message: "Operation records are unavailable." },
} as const;
export const lookupErrors = {
  GONE: { status: 410, message: "Operation receipt expired." },
  NOT_FOUND: { status: 404, message: "Operation receipt not found." },
  ...recordErrors,
} as const;
export const admissionErrors = {
  BAD_REQUEST: { status: 400, data: standard(Refusal) },
  CONFLICT: { status: 409, data: standard(Refusal) },
  SERVICE_UNAVAILABLE: { status: 503, data: standard(Refusal) },
} as const;
