import { closeSync, constants, fstatSync, openSync, readFileSync, unlinkSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { join, resolve } from "node:path";
import type { Connect, Plugin, ProxyOptions } from "vite";

const rpcRoute = "^/rpc(?:/|\\?|$)";

function withProxy(html: string, authoring = false): string {
  const marker = authoring ? " data-authoring" : "";
  return html.replace("</head>", `<meta name="civ7-studio-rpc" content="/rpc"${marker}></head>`);
}

/** Advertise the installed host route, independent of daemon health. The build stays portable. */
export function studioHost(proxy: ProxyOptions): Plugin {
  return {
    name: "studio:local-api",
    apply: "serve",
    config: () => ({ server: { proxy: { [rpcRoute]: proxy } } }),
    transformIndexHtml: (html) => withProxy(html),
    configurePreviewServer(server) {
      // Vite preview inherits server.proxy but skips transformIndexHtml. Cover
      // direct index requests before static files and rewritten URLs after fallback.
      const { root, build, mode, preview } = server.config;
      const authoring = mode === "authoring" || mode === "local-studio";
      if (authoring && (preview.host !== "127.0.0.1" || preview.cors !== false))
        throw new Error("Studio authoring requires a loopback preview with CORS disabled.");
      const html = withProxy(
        readFileSync(resolve(root, build.outDir, "index.html"), "utf8"),
        authoring
      );
      const serveIndex: Connect.NextHandleFunction = (req, res, next) => {
        const path = req.url?.split("?")[0];
        if (
          (req.method !== "GET" && req.method !== "HEAD") ||
          (path !== "/" && path !== "/index.html")
        ) {
          return next();
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(html);
      };
      server.middlewares.use(serveIndex);
      return () => {
        server.middlewares.use(serveIndex);
      };
    },
  };
}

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

/** Consume only the private handoff from this Nx invocation, outside the served tree. */
export function pairedProxy(): ProxyOptions {
  const run = process.env.NX_INVOCATION_ANCESTOR_PIDS?.split(",").at(-1);
  if (!run || !/^\d+$/.test(run))
    throw new Error("Start local Studio with nx run mapgen-studio:dev.");
  const path = join(tmpdir(), `civ7-studio-${run}.json`);
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (
      !stat.isFile() ||
      stat.uid !== userInfo().uid ||
      stat.nlink !== 1 ||
      (stat.mode & 0o077) !== 0 ||
      stat.size > 256
    )
      throw new Error("Studio requires a private daemon credential.");
    unlinkSync(path);
    let port: unknown;
    let token: unknown;
    try {
      ({ port, token } = JSON.parse(readFileSync(fd, "utf8")));
    } catch {
      // Parse diagnostics can quote the contents of the credential file.
      throw new Error("Invalid Studio pairing.");
    }
    if (
      typeof port !== "number" ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535 ||
      typeof token !== "string" ||
      !/^[a-f0-9-]{36}$/.test(token)
    )
      throw new Error("Invalid Studio pairing.");
    return studioProxy({
      CIV7_LOCAL_API_TOKEN: token,
      CIV7_LOCAL_API_URL: `http://127.0.0.1:${port}/rpc`,
    });
  } finally {
    closeSync(fd);
  }
}
