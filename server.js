// Minimal zero-dependency server for the Anam lipsync demo.
//
// Responsibilities (all the things the API key must NOT leave the server for):
//   1. POST /api/avatar         -> create a one-shot avatar from an uploaded image
//   2. POST /api/session-token  -> mint a short-lived session token for an avatarId
//   3. static file serving for ./public
//
// The Anam API key is read from ANAM_API_KEY and never sent to the browser.

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, "public");

const ANAM_API = "https://api.anam.ai/v1";
const API_KEY = process.env.ANAM_API_KEY;
const PORT = Number(process.env.PORT) || 3000;

if (!API_KEY || API_KEY === "your-anam-api-key-here") {
  console.error(
    "\n  ✗ ANAM_API_KEY is not set.\n" +
      "    Copy .env.example to .env and put your Anam key in it, then run `npm start`.\n",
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
  const body = JSON.stringify(obj);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// --- POST /api/session-token -------------------------------------------------
// Body: { "avatarId": "..." }
// Returns: { "sessionToken": "..." }
async function handleSessionToken(req, res) {
  const raw = await readBody(req);
  let body;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return sendJson(res, 400, { error: "Body must be JSON with an avatarId." });
  }
  const { avatarId } = body;
  if (!avatarId) return sendJson(res, 400, { error: "avatarId is required." });

  // Full conversational persona (the config that streams reliably). The default
  // LLM + voice answer questions we send via sendUserMessage; the avatar
  // lipsyncs to that speech. voiceId/llmId are Anam's stock quickstart IDs.
  const personaConfig = {
    name: body.name || "Demo",
    avatarId,
    avatarModel: body.avatarModel || "cara-4",
    voiceId: body.voiceId || "6bfbe25a-979d-40f3-a92b-5394170af54b",
    llmId: body.llmId || "a7cf662c-2ace-4de1-a21e-ef0fbf144bb7",
    systemPrompt:
      "You are a friendly, concise demo avatar. Answer the user naturally in 1-3 sentences.",
  };

  const r = await fetch(`${ANAM_API}/auth/session-token`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ personaConfig }),
  });

  const text = await r.text();
  if (!r.ok) {
    console.error("session-token error", r.status, text);
    return sendJson(res, r.status, { error: "Anam session-token failed", detail: text });
  }
  const data = JSON.parse(text);
  const token = data.sessionToken;

  // Debug: decode the JWT payload (NOT the API key) so we can see the token type
  // and whether a persona is embedded. The SDK rejects tokens whose type=legacy.
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64").toString("utf8"));
    console.log("session-token OK. payload keys:", Object.keys(payload));
    console.log("  type:", payload.type, "| has personaConfig:", "personaConfig" in payload, "| has personaId:", "personaId" in payload);
  } catch (e) {
    console.log("session-token OK (could not decode payload for debug)");
  }

  return sendJson(res, 200, { sessionToken: token });
}

// --- POST /api/avatar --------------------------------------------------------
// Body: raw image bytes.  Header x-filename carries the original name.
// Returns: the raw Anam avatar object (we surface `.id` on the client).
async function handleCreateAvatar(req, res) {
  const bytes = await readBody(req);
  if (!bytes.length) return sendJson(res, 400, { error: "No image data received." });

  const filename = req.headers["x-filename"] || "avatar.jpg";
  const contentType = req.headers["content-type"] || "image/jpeg";

  const form = new FormData();
  form.append("image", new Blob([bytes], { type: contentType }), filename);

  const r = await fetch(`${ANAM_API}/avatars`, {
    method: "POST",
    headers: { authorization: `Bearer ${API_KEY}` },
    body: form,
  });

  const text = await r.text();
  if (!r.ok) {
    console.error("avatar create error", r.status, text);
    return sendJson(res, r.status, { error: "Anam avatar creation failed", detail: text });
  }
  return sendJson(res, 200, JSON.parse(text));
}

async function serveStatic(req, res) {
  let urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (urlPath === "/") urlPath = "/index.html";

  // prevent path traversal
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
    if (req.method === "POST" && req.url === "/api/session-token") {
      return await handleSessionToken(req, res);
    }
    if (req.method === "POST" && req.url === "/api/avatar") {
      return await handleCreateAvatar(req, res);
    }
    return await serveStatic(req, res);
  } catch (err) {
    console.error("server error", err);
    sendJson(res, 500, { error: String(err?.message || err) });
  }
});

server.listen(PORT, () => {
  console.log(`\n  ▶ Anam lipsync demo running at http://localhost:${PORT}\n`);
});
