// Shared Anam API logic used by both the local dev server (dev-server.js) and
// the Vercel serverless functions (api/*.js). The API key is read from the
// ANAM_API_KEY environment variable and never leaves the server.

const ANAM_API = "https://api.anam.ai/v1";

function apiKey() {
  const key = process.env.ANAM_API_KEY;
  if (!key || key === "your-anam-api-key-here") {
    const err = new Error("ANAM_API_KEY is not set on the server.");
    err.status = 500;
    throw err;
  }
  return key;
}

function anamError(message, status, detail) {
  const err = new Error(message);
  err.status = status;
  err.detail = detail;
  return err;
}

// Mint a short-lived session token for a conversational persona. The default
// LLM + voice answer questions sent via sendUserMessage; the avatar lipsyncs to
// that speech. voiceId/llmId are Anam's stock quickstart IDs.
export async function createSessionToken(avatarId, overrides = {}) {
  const personaConfig = {
    name: overrides.name || "Demo",
    avatarId,
    avatarModel: overrides.avatarModel || "cara-4",
    voiceId: overrides.voiceId || "6bfbe25a-979d-40f3-a92b-5394170af54b",
    llmId: overrides.llmId || "a7cf662c-2ace-4de1-a21e-ef0fbf144bb7",
    systemPrompt:
      "You are a friendly, concise demo avatar. Answer the user naturally in 1-3 sentences.",
  };

  const r = await fetch(`${ANAM_API}/auth/session-token`, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey()}`, "content-type": "application/json" },
    body: JSON.stringify({ personaConfig }),
  });

  const text = await r.text();
  if (!r.ok) throw anamError("Anam session-token failed", r.status, text);
  return JSON.parse(text).sessionToken;
}

// Create a one-shot avatar from raw image bytes. Returns the Anam avatar object.
export async function createAvatar(bytes, filename = "avatar.jpg", contentType = "image/jpeg") {
  const form = new FormData();
  form.append("image", new Blob([bytes], { type: contentType }), filename);

  const r = await fetch(`${ANAM_API}/avatars`, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey()}` },
    body: form,
  });

  const text = await r.text();
  if (!r.ok) throw anamError("Anam avatar creation failed", r.status, text);
  return JSON.parse(text);
}
