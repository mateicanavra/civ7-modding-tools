import { atlas } from "@civ7/web-civ7-atlas";
import { defineApp } from "@habitat-ai/sdk/app";

export const app = defineApp({ id: "civ7-atlas", plugins: [atlas()] });
