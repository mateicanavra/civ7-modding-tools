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
