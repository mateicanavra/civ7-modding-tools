import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export async function appendObservation(path: string, line: string) {
  await mkdir(dirname(path), { recursive: true });
  await appendFile(path, line + "\n", "utf8");
}
