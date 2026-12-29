import { studio } from "@civ7/web-mapgen-studio";
import { defineApp } from "@habitat-ai/sdk/app";

export const app = defineApp({ id: "mapgen-studio", plugins: [studio()] });
