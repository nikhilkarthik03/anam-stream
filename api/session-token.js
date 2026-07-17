// Vercel serverless function: POST /api/session-token
// Body (JSON): { avatarId }  ->  { sessionToken }
import { createSessionToken } from "../lib/anam.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { personaId, avatarId } = req.body || {};
  if (!personaId && !avatarId) {
    return res.status(400).json({ error: "personaId or avatarId is required." });
  }

  try {
    const sessionToken = await createSessionToken({ personaId, avatarId });
    return res.status(200).json({ sessionToken });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, detail: err.detail });
  }
}
