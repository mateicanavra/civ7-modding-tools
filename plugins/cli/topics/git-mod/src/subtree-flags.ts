import { Flags } from "@oclif/core";
export const baseFlags = {
  branch: Flags.string({
    description: "Branch to track",
    char: "b",
  }),
  verbose: Flags.boolean({
    description: "Show underlying git commands",
    default: false,
    char: "v",
  }),
} as const;
