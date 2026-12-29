import { once } from "node:events";
import { createServer } from "node:http";
import serveStatic from "serve-static";

// Docsify runs in the page. Its own CLI cannot bind the requested address.
export async function startDocsifyPreview(root: string, host: string, port: number) {
  const serve = serveStatic(root, { dotfiles: "ignore", cacheControl: false, redirect: false });
  const server = createServer((request, response) => {
    serve(request, response, (error) => {
      response.writeHead(error ? 500 : 404).end();
    });
  });
  server.listen(port, host);
  await once(server, "listening");
  const bound = server.address();
  if (!bound || typeof bound === "string") {
    server.close();
    throw new Error("Docsify preview did not bind a TCP port.");
  }
  const address = bound.family === "IPv6" ? `[${bound.address}]` : bound.address;
  return { url: `http://${address}:${bound.port}`, server };
}
