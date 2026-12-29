import { createServer as createHttpServer, type RequestListener, type Server } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer, preview, type ViteDevServer } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { studioHost, studioProxy } from "../../src/proxy";
import { editorModule } from "../../web";

const openHttpServers: Server[] = [];
const openViteServers: ViteDevServer[] = [];

afterEach(async () => {
  await Promise.all(openViteServers.splice(0).map((server) => server.close()));
  await Promise.all(openHttpServers.splice(0).map((server) => closeHttpServer(server)));
});

describe("Vite /rpc dev proxy streaming", () => {
  it("selects the editor module and refuses a remote or incorrectly based daemon", async () => {
    expect(await editorModule()).toEqual("@civ7/web-mapgen-studio/browser");
    for (const url of [
      "https://example.org/rpc",
      "http://localhost/not-rpc",
      "http://localhost:5174/rpc?other",
    ]) {
      expect(() => studioProxy({ CIV7_LOCAL_API_URL: url })).toThrow(/loopback/);
    }
  });
  it.each([false, true])("serves the same editor with proxy mounted = %s", async (mounted) => {
    // Use the unchanged source shell as the preview fixture. The empty
    // credential makes the installed route refuse locally before forwarding.
    const host = await preview({
      configFile: false,
      envFile: false,
      root: fileURLToPath(new URL("../../src/", import.meta.url)),
      build: { outDir: "." },
      plugins: mounted ? [studioHost(studioProxy({}))] : [],
      preview: { host: "127.0.0.1", port: 0, cors: false, open: false },
    });
    try {
      const address = host.httpServer.address();
      if (!address || typeof address === "string") throw new Error("Expected loopback preview");
      const origin = `http://127.0.0.1:${address.port}`;
      for (const path of ["/", "/index.html?first", "/maps/draft"]) {
        const page = await fetch(origin + path, { headers: { accept: "text/html" } });
        expect(page.status).toBe(200);
        const html = await page.text();
        expect(html).toContain("<title>MapGen Studio</title>");
        expect(html.includes('name="civ7-studio-rpc" content="/rpc"')).toBe(mounted);
      }
      const refusal = await fetch(origin + "/rpc/studio/eventsWatch", {
        method: "POST",
        headers: { origin },
      });
      expect(refusal.status).toBe(mounted ? 503 : 404);
      await refusal.body?.cancel();
    } finally {
      await host.close();
    }
  });

  it("passes event-stream chunks through before the upstream response closes", async () => {
    const secondChunkWritten = deferred<void>();
    const releaseUpstream = deferred<void>();
    const requests: string[] = [];
    const upstream = await listenHttpServer((req, res) => {
      requests.push(req.headers.authorization ?? "none");
      if (!req.url?.startsWith("/rpc") || req.headers.cookie) {
        res.writeHead(404);
        res.end("not found");
        return;
      }

      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
      });
      res.write("data: first\n\n");
      setTimeout(() => {
        res.write("data: second\n\n");
        secondChunkWritten.resolve();
      }, 250);
      releaseUpstream.promise.finally(() => res.end());
    });

    const vite = await createViteServer({
      configFile: false,
      logLevel: "silent",
      plugins: [
        studioHost(
          studioProxy({
            CIV7_LOCAL_API_TOKEN: "server-test",
            CIV7_LOCAL_API_URL: upstream.origin + "/rpc",
          })
        ),
      ],
      server: {
        host: "127.0.0.1",
        port: 0,
        strictPort: false,
      },
    });
    openViteServers.push(vite);
    await vite.listen();

    const origin = viteOrigin(vite);
    const html = await vite.transformIndexHtml("/", "<head></head>");
    expect(html).toContain('name="civ7-studio-rpc" content="/rpc"');
    expect(html).not.toContain("server-test");
    const url = origin + "/rpc/studio/eventsWatch";
    const denied = await fetch(url, { method: "POST", headers: { origin: "https://example.org" } });
    expect(denied.status).toBe(403);
    expect(requests).toEqual([]);
    const response = await fetch(url, {
      method: "POST",
      headers: { origin, authorization: "Bearer forged", cookie: "sensitive" },
    });
    expect(requests).toEqual(["Bearer server-test"]);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(response.body).not.toBeNull();

    const reader = response.body!.getReader();
    try {
      const firstText = await readUntil(reader, "data: first");
      expect(firstText).toContain("data: first");

      await expect(secondChunkWritten.promise).resolves.toBeUndefined();
      const fullText = firstText.includes("data: second")
        ? firstText
        : `${firstText}${await readUntil(reader, "data: second")}`;
      expect(fullText.indexOf("data: first")).toBeLessThan(fullText.indexOf("data: second"));
    } finally {
      releaseUpstream.resolve();
      await reader.cancel();
    }
  });
});

async function listenHttpServer(
  handler: RequestListener
): Promise<{ server: Server; origin: string }> {
  const server = createHttpServer(handler);
  openHttpServers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Expected TCP server address");
  }
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

async function closeHttpServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function viteOrigin(server: ViteDevServer): string {
  const address = server.httpServer?.address();
  if (!address || typeof address === "string") {
    throw new Error("Expected Vite TCP server address");
  }
  return `http://127.0.0.1:${address.port}`;
}

function deferred<T = void>(): {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
} {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${label}`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}

async function readUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  needle: string
): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  while (!text.includes(needle)) {
    const chunk = await withTimeout(reader.read(), 1_000, `proxied SSE chunk containing ${needle}`);
    if (chunk.done) break;
    text += decoder.decode(chunk.value, { stream: true });
  }
  text += decoder.decode();
  return text;
}
