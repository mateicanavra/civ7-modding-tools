import { runWorkspaceCheck } from "@habitat-ai/cli/nx-check";

process.exitCode = await runWorkspaceCheck();
