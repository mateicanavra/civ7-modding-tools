import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, realpathSync, statSync } from "node:fs";
import { createConnection, createServer } from "node:net";
import { userInfo } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { createLocalClient } from "./client.js";

/** Host-only defaults. Static Studio and explicitly managed clients never discover Studio. */
export function studioPaths(
  env: NodeJS.ProcessEnv,
  home = process.platform === "darwin" ? userInfo().homedir : undefined
) {
  const profile = home && join(home, "Library", "Application Support", "Civilization VII");
  return {
    CIV7_MODS_DIR: env.CIV7_MODS_DIR ?? (profile && join(profile, "Mods")),
    CIV7_SAVED_CONFIGS_DIR:
      env.CIV7_SAVED_CONFIGS_DIR ?? (profile && join(profile, "Saves", "Single")),
  };
}

function location(path?: string) {
  if (path === undefined) return null;
  if (!isAbsolute(path)) throw new Error("Studio requires absolute local paths.");
  try {
    const real = realpathSync.native(path);
    const { dev, ino } = statSync(real, { bigint: true });
    return [real, String(dev), String(ino)];
  } catch {
    return [path, "unavailable"];
  }
}

function port(value: string | undefined, fallback: number) {
  const number = Number(value ?? fallback);
  if (!Number.isInteger(number) || number < 1 || number > 65535)
    throw new Error("Invalid Studio port.");
  return number;
}

export function studioPort(env: NodeJS.ProcessEnv) {
  const web = port(env.STUDIO_DEV_PORT, 5173);
  if (port(env.CIV7_STUDIO_API_PORT, web) !== web)
    throw new Error("Studio uses one port. Set STUDIO_DEV_PORT and unset CIV7_STUDIO_API_PORT.");
  return web;
}

export function studioTarget(root: string, env: NodeJS.ProcessEnv) {
  const repo = realpathSync.native(root);
  const uid = userInfo().uid;
  const paths = studioPaths(env);
  const web = studioPort(env);
  const tuner = port(env.CIV7_TUNER_PORT, 4318);
  if (
    web === tuner ||
    [env.CIV7_TUNER_HOST, env.CIV7_TUNER_HOSTS].some(
      (host) => host !== undefined && host !== "127.0.0.1"
    )
  )
    throw new Error("Studio requires distinct loopback listeners.");
  const directory = join(repo, ".mapgen-studio", "host-" + uid);
  // Darwin limits socket addresses to 103 bytes. A checkout can be deep on a mounted volume.
  const absolute = join(directory, "rpc");
  const socket =
    Buffer.byteLength(absolute) > 103
      ? relative(realpathSync.native(process.cwd()), absolute)
      : absolute;
  if (Buffer.byteLength(socket) > 103) throw new Error("Use a shorter local Studio checkout path.");
  const url = "http://127.0.0.1:" + web + "/rpc";
  if (env.CIV7_LOCAL_API_URL !== undefined && env.CIV7_LOCAL_API_URL !== url)
    throw new Error("CIV7_LOCAL_API_URL must match the selected Studio API.");
  const key = createHash("sha256")
    .update(
      JSON.stringify([
        uid,
        location(repo),
        location(paths.CIV7_MODS_DIR),
        location(paths.CIV7_SAVED_CONFIGS_DIR),
        location(env.CIV7_APP_RESOURCES_DIR),
        web,
        tuner,
      ])
    )
    .digest("hex");
  return { directory, socket, key, editor: "http://127.0.0.1:" + web, url };
}

type Target = ReturnType<typeof studioTarget>;
type Pair = { key: string; token: string; serverInstanceId: string };

function privateDirectory(target: Target, create: boolean) {
  const parent = join(target.directory, "..");
  for (const directory of [parent, target.directory]) {
    if (create) mkdirSync(directory, { recursive: true, mode: 0o700 });
    const stat = lstatSync(directory, { throwIfNoEntry: false });
    if (!stat) return false;
    if (
      !stat.isDirectory() ||
      stat.uid !== userInfo().uid ||
      (stat.mode & (directory === parent ? 0o022 : 0o077)) !== 0
    )
      throw new Error("Studio requires a private local host directory.");
  }
  return true;
}

/** The socket carries only an in-memory introduction. All operations remain on authenticated RPC. */
export async function publishStudio(
  target: Target,
  session: Omit<Pair, "key"> | (() => Omit<Pair, "key"> | undefined)
) {
  privateDirectory(target, true);
  const server = createServer((socket) => {
    socket.on("error", () => socket.destroy());
    const ready = typeof session === "function" ? session() : session;
    socket.end(ready ? JSON.stringify({ ...ready, key: target.key }) : "");
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(target.socket, () => resolve());
  });
  return () => server.close();
}

export async function findStudio(target: Target) {
  if (!privateDirectory(target, false)) return;
  const stat = lstatSync(target.socket, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isSocket() || stat.uid !== userInfo().uid) throw new Error("Invalid Studio socket.");
  const raw = await new Promise<string>((resolve, reject) => {
    const socket = createConnection(target.socket);
    let text = "";
    socket.setTimeout(3000, () => socket.destroy(new Error("Studio discovery timed out.")));
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      text += chunk;
      if (text.length > 512) socket.destroy(new Error("Invalid Studio response."));
    });
    socket.once("error", reject);
    socket.once("end", () => resolve(text));
  });
  if (!raw) throw new Error("Studio is still starting. Check the original terminal.");
  let pair: Pair;
  try {
    pair = JSON.parse(raw);
  } catch {
    throw new Error("Invalid Studio response.");
  }
  if (
    !pair ||
    pair.key !== target.key ||
    typeof pair.token !== "string" ||
    !/^[a-f0-9-]{36}$/.test(pair.token) ||
    typeof pair.serverInstanceId !== "string" ||
    !pair.serverInstanceId
  )
    throw new Error("This Studio session belongs to a different checkout or installation.");
  return pair;
}

/** Verify the local document and passive editor hello before sending a CLI credential. */
export async function connectStudio(target: Target, pair: Pair, requireEditor: boolean) {
  if (pair.key !== target.key) throw new Error("Mismatched Studio installation.");
  const settings = { url: target.url, headers: { Authorization: "Bearer " + pair.token } };
  const editor = { url: target.url, headers: { Origin: target.editor } };
  let started: string | undefined;
  for (const route of requireEditor ? [editor, settings] : [settings]) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 4000);
    try {
      if (route === editor) {
        const page = await fetch(target.editor, { redirect: "error", signal: abort.signal });
        if (
          !page.ok ||
          !page.headers.get("content-type")?.startsWith("text/html") ||
          !page.headers.get("cache-control")?.includes("no-store") ||
          !(await page.text()).includes(
            '<meta name="civ7-studio-rpc" content="/rpc" data-authoring>'
          )
        )
          throw new Error("Missing local Studio editor.");
      }
      const events = await createLocalClient(route).studio.eventsWatch(
        {},
        { signal: abort.signal }
      );
      const { done, value } = await events.next();
      if (
        done ||
        value.type !== "hello" ||
        value.serverInstanceId !== pair.serverInstanceId ||
        typeof value.serverStartedAt !== "string" ||
        !value.serverStartedAt ||
        (started !== undefined && started !== value.serverStartedAt)
      )
        throw new Error("Mismatched Studio identity.");
      started = value.serverStartedAt;
    } catch {
      throw new Error(
        "Studio is still starting or the selected session is incompatible. Check the original terminal."
      );
    } finally {
      clearTimeout(timer);
      abort.abort();
    }
  }
  return settings;
}
