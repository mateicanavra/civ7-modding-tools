import { fileURLToPath } from "node:url";

/** Explicit configuration is authoritative, including when it is incomplete. */
export async function localConnection(env: NodeJS.ProcessEnv) {
  if (env.CIV7_LOCAL_API_URL !== undefined || env.CIV7_LOCAL_API_TOKEN !== undefined)
    return localApiSettings(env);
  const { studioTarget, findStudio, connectStudio } = await import("@civ7/local-api/studio-host");
  const root = fileURLToPath(
    new URL(
      import.meta.url.endsWith(".ts") ? "../../../../../" : "../../../../../../",
      import.meta.url
    )
  );
  const target = studioTarget(root, env);
  const pair = await findStudio(target);
  if (!pair) throw new Error("Start Studio in this checkout or configure the Local API.");
  return connectStudio(target, pair, true);
}

export function localApiSettings(env: NodeJS.ProcessEnv) {
  const url = env.CIV7_LOCAL_API_URL ?? "http://127.0.0.1:5174/rpc";
  const invalid = "CIV7_LOCAL_API_URL must be an absolute loopback URL ending in /rpc.";
  let endpoint: URL;
  try {
    endpoint = new URL(url);
  } catch {
    throw new Error(invalid);
  }
  if (
    !["http:", "https:"].includes(endpoint.protocol) ||
    !["127.0.0.1", "[::1]", "localhost"].includes(endpoint.hostname) ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash ||
    endpoint.pathname !== "/rpc"
  )
    throw new Error(invalid);
  const token = env.CIV7_LOCAL_API_TOKEN;
  if (!token || !/^[!-~]+$/.test(token))
    throw new Error("A nonblank CIV7_LOCAL_API_TOKEN is required for shared operations.");
  return { url: endpoint.href, headers: { Authorization: "Bearer " + token } };
}
