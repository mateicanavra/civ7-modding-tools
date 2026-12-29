import type { ProxyOptions } from "vite";

/** Authenticate same-origin editor requests at the host without exposing its token to the browser. */
export function studioProxy(env: NodeJS.ProcessEnv): ProxyOptions {
  const url = new URL(env.CIV7_LOCAL_API_URL ?? "http://127.0.0.1:5174/rpc");
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/rpc"
  ) {
    throw new Error("CIV7_LOCAL_API_URL must identify a loopback /rpc endpoint.");
  }
  const token = env.CIV7_LOCAL_API_TOKEN;
  return {
    target: url.origin,
    changeOrigin: true,
    followRedirects: false,
    bypass(req, res) {
      if (!res) return false;
      // The proxy is the authenticated caller. Never forward a cross-origin
      // request, an ambient credential, or the browser's Authorization header.
      const host = req.headers.host;
      if (
        host !== "127.0.0.1:" + req.socket.localPort ||
        req.method !== "POST" ||
        req.headers.origin !== "http://" + host ||
        (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
      ) {
        res.statusCode = 403;
        res.end();
        return "/rpc";
      }
      if (!token || !/^[!-~]+$/.test(token)) {
        res.statusCode = 503;
        res.end();
        return "/rpc";
      }
      delete req.headers.cookie;
      req.headers.authorization = "Bearer " + token;
    },
  };
}
