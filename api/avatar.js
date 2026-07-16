// Vercel serverless function: POST /api/avatar
// Body: raw image bytes sent as application/octet-stream (so Vercel exposes
// req.body as a Buffer). Headers: x-filename, x-content-type carry the original
// name and MIME type. Returns the Anam avatar object.
//
// Note: Vercel serverless request bodies are capped at ~4.5 MB, so use a
// reasonably sized photo.
import { createAvatar } from "../lib/anam.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const bytes = req.body; // Buffer, because content-type is application/octet-stream
  if (!bytes || !bytes.length) return res.status(400).json({ error: "No image data received." });

  const filename = req.headers["x-filename"] || "avatar.jpg";
  const contentType = req.headers["x-content-type"] || "image/jpeg";

  try {
    const data = await createAvatar(bytes, filename, contentType);
    return res.status(200).json(data);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, detail: err.detail });
  }
}
