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

// Mint a short-lived session token.
//
// Two modes:
//   - { personaId }  -> "stateful" token that references a PUBLISHED persona in
//     Anam Lab (it already has its own avatar, voice, LLM and system prompt).
//   - { avatarId }   -> ad-hoc "ephemeral" persona built here, using the stock
//     voice/LLM so the avatar can answer via sendUserMessage.
export async function createSessionToken({ personaId, avatarId, overrides = {} } = {}) {
  let personaConfig;
  if (personaId) {
    personaConfig = { personaId };
  } else if (avatarId) {
    personaConfig = {
      name: overrides.name || "Demo",
      avatarId,
      avatarModel: overrides.avatarModel || "cara-4",
      voiceId: overrides.voiceId || "6bfbe25a-979d-40f3-a92b-5394170af54b",
      llmId: overrides.llmId || "a7cf662c-2ace-4de1-a21e-ef0fbf144bb7",
      systemPrompt:
        "You are a friendly, concise demo avatar. Answer the user naturally in 1-3 sentences.",
    };
  } else {
    const err = new Error("Provide a personaId or an avatarId.");
    err.status = 400;
    throw err;
  }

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
