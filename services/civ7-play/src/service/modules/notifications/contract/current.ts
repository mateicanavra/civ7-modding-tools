import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Notifications, NotificationsInput, reading } from "../../../model/dto/index.js";

const Outcome = reading(Notifications);
export const current = oc.input(standard(NotificationsInput)).output(standard(Outcome));
