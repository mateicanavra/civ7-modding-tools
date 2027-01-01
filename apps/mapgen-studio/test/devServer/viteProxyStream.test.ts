import { randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer as createHttpServer, type RequestListener, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer, preview, type ViteDevServer } from "vite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pairedProxy, studioHost, studioProxy } from "../../src/proxy";
import { editorModule } from "../../web";

const openHttpServers: Server[] = [];
const cleanup: string[] = [];
const openViteServers: ViteDevServer[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  for (const dir of cleanup.splice(0)) rmSync(dir, { recursive: true, force: true });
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
  const configFile = fileURLToPath(new URL("../../src/vite.config.ts", import.meta.url));
  it("refuses authoring without a host credential", async () => {
    vi.stubEnv("CIV7_LOCAL_API_TOKEN", undefined);
    await expect(
      preview({ configFile, envFile: false, mode: "authoring", preview: { port: 0 } })
    ).rejects.toThrow("Studio authoring requires CIV7_LOCAL_API_TOKEN");
  });

  it("uses a private pairing once and refuses redirected or readable credentials", () => {
    const dir = mkdtempSync(join(tmpdir(), "studio-pair-"));
    cleanup.push(dir);
    vi.stubEnv("TMPDIR", dir);
    vi.stubEnv("NX_INVOCATION_ANCESTOR_PIDS", "123,456");
    const path = join(dir, "civ7-studio-456.json");
    const other = join(dir, "other");
    writeFileSync(other, JSON.stringify({ token: randomUUID(), port: 38421 }), { mode: 0o600 });
    symlinkSync(other, path);
    expect(() => pairedProxy()).toThrow();
    unlinkSync(path);
    writeFileSync(path, "invalid");
    chmodSync(path, 0o644);
    expect(() => pairedProxy()).toThrow("private");
    chmodSync(path, 0o600);
    expect(() => pairedProxy()).toThrow(/^Invalid Studio pairing\.$/);
    expect(existsSync(path)).toBe(false);
    writeFileSync(path, JSON.stringify({ token: randomUUID(), port: 38421 }), { mode: 0o600 });
    expect(pairedProxy().target).toBe("http://127.0.0.1:38421");
    expect(existsSync(path)).toBe(false);
    expect(() => pairedProxy()).toThrow();
  });

  it.each(["static", "ordinary", "authoring", "local-studio"])(
    "selects %s controls on the same preview files",
    async (mode) => {
      const mounted = mode !== "static";
      const paired = mode === "local-studio";
      const authoring = mode === "authoring" || paired;
      const token = randomUUID();
      const requests: string[] = [];
      const upstream = await listenHttpServer((req, res) => {
        requests.push(req.headers.authorization ?? "none");
        res.writeHead(204).end();
      });
      if (paired) {
        const dir = mkdtempSync(join(tmpdir(), "paired-host-"));
        cleanup.push(dir);
        vi.stubEnv("TMPDIR", dir);
        vi.stubEnv("NX_INVOCATION_ANCESTOR_PIDS", "321");
        writeFileSync(
          join(dir, "civ7-studio-321.json"),
          JSON.stringify({
            token,
            port: Number(new URL(upstream.origin).port),
          }),
          { mode: 0o600 }
        );
      }
      vi.stubEnv("CIV7_LOCAL_API_TOKEN", paired ? "ambient" : mounted ? token : undefined);
      vi.stubEnv("CIV7_LOCAL_API_URL", upstream.origin + "/rpc");
      // Serve the source shell through the actual config without requiring a build.
      const host = await preview({
        configFile,
        envFile: false,
        build: { outDir: "." },
        mode,
        preview: { port: 0, open: false },
      });
      try {
        const address = host.httpServer.address();
        if (!address || typeof address === "string") throw new Error("Expected loopback preview");
        const origin = `http://127.0.0.1:${address.port}`;
        for (const path of ["/", "/index.html?first", "/maps/draft?mode=authoring"]) {
          const page = await fetch(origin + path, { headers: { accept: "text/html" } });
          expect(page.status).toBe(200);
          const html = await page.text();
          expect(html).not.toContain(token);
          expect(html).toContain("<title>MapGen Studio</title>");
          expect(html.includes('name="civ7-studio-rpc" content="/rpc"')).toBe(mounted);
          expect(html.includes("data-authoring")).toBe(authoring);
        }
        const response = await fetch(origin + "/rpc/studio/eventsWatch", {
          method: "POST",
          headers: { origin },
        });
        expect(response.status).toBe(mounted ? 204 : 404);
        await response.body?.cancel();
        expect(requests).toEqual(mounted ? ["Bearer " + token] : []);
      } finally {
        await host.close();
      }
    }
  );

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
    expect(html).not.toContain("data-authoring");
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
