// Local dev server for the Anam lipsync demo.
//
// This mirrors the Vercel deployment locally: it serves the static files in
// ./public and handles the same two API routes, using the SAME shared logic
// (lib/anam.js) as the Vercel functions in ./api. It is NOT used on Vercel —
// the name is intentionally not "server.js" so Vercel does not capture it as a
// Node server; there, ./public is served by the CDN and ./api runs as functions.
//
// Run: node --env-file=.env dev-server.js   (or: npm run dev)

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createSessionToken, createAvatar } from "./lib/anam.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, "public");
const PORT = Number(process.env.PORT) || 3000;

if (!process.env.ANAM_API_KEY || process.env.ANAM_API_KEY === "your-anam-api-key-here") {
  console.error(
    "\n  ✗ ANAM_API_KEY is not set.\n" +
      "    Copy .env.example to .env and put your Anam key in it, then run `npm run dev`.\n",
  );
  process.exit(1);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function sendJson(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function handleSessionToken(req, res) {
  let personaId, avatarId;
  try {
    ({ personaId, avatarId } = JSON.parse((await readBody(req)).toString("utf8")));
  } catch {
    return sendJson(res, 400, { error: "Body must be JSON." });
  }
  if (!personaId && !avatarId) return sendJson(res, 400, { error: "personaId or avatarId is required." });
  const sessionToken = await createSessionToken({ personaId, avatarId });
  return sendJson(res, 200, { sessionToken });
}

async function handleCreateAvatar(req, res) {
  const bytes = await readBody(req);
  if (!bytes.length) return sendJson(res, 400, { error: "No image data received." });
  const filename = req.headers["x-filename"] || "avatar.jpg";
  const contentType = req.headers["x-content-type"] || "image/jpeg";
  const data = await createAvatar(bytes, filename, contentType);
  return sendJson(res, 200, data);
}

async function serveStatic(req, res) {
  let urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (urlPath === "/") urlPath = "/index.html";

  const filePath = normalize(join(PUBLIC_DIR, urlPath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error("not a file");
    const data = await readFile(filePath);
    res.writeHead(200, { "content-type": MIME[extname(filePath)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  }
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === "POST" && req.url === "/api/session-token") return await handleSessionToken(req, res);
    if (req.method === "POST" && req.url === "/api/avatar") return await handleCreateAvatar(req, res);
    return await serveStatic(req, res);
  } catch (err) {
    console.error("server error", err);
    sendJson(res, err.status || 500, { error: err.message || String(err), detail: err.detail });
  }
});

server.listen(PORT, () => {
  console.log(`\n  ▶ Anam lipsync demo running at http://localhost:${PORT}\n`);
});
