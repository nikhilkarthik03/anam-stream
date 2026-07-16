# Anam Stream Demo

A real-time [Anam](https://anam.ai) AI-avatar demo. Pick an avatar (a stock one is
pre-filled, or upload a photo to create a one-shot avatar), start the stream, then ask
the avatar questions — its LLM answers and the face lipsyncs to the speech in real time.

The Anam API key stays server-side; the browser only ever receives a short-lived session token.

## Project layout

```
public/                 static frontend (served by Vercel's CDN at /)
  index.html
  app.js                Anam JS SDK: createClient → streamToVideoElement → sendUserMessage/talk
  style.css
api/                    Vercel serverless functions (auto-detected, served at /api/*)
  session-token.js      POST /api/session-token  → { sessionToken }
  avatar.js             POST /api/avatar         → creates a one-shot avatar from a photo
lib/
  anam.js               shared Anam API calls (used by both api/* and dev-server.js)
dev-server.js           LOCAL dev only — mirrors the Vercel setup on http://localhost:3000
```

## Run locally

Requires Node 18+ (uses built-in `fetch`, `FormData`, `--env-file`).

```bash
cp .env.example .env       # paste your Anam API key into .env
npm run dev                # → http://localhost:3000
```

Then: **Start stream** → type a message → **Send to LLM** (or press Enter). *Say verbatim*
makes the avatar speak your exact text without the LLM.

## Deploy to Vercel

There's no build step — Vercel serves `public/` statically and runs `api/*.js` as functions.

### 1. Push to a Git repo and import

```bash
git add -A && git commit -m "Anam stream demo"
git push        # to GitHub/GitLab/Bitbucket
```

In the [Vercel dashboard](https://vercel.com/new): **Add New → Project → import the repo.**
- **Framework Preset:** `Other` (no build command, output directory `public`).
- Leave build/output settings at their defaults.

### 2. Set the environment variable

In the Vercel project: **Settings → Environment Variables**, add:

| Name | Value | Environments |
|---|---|---|
| `ANAM_API_KEY` | your Anam key | Production, Preview, Development |

(Do **not** set `PORT` — Vercel manages that. `PORT` is only used by `dev-server.js` locally.)
Redeploy after adding the variable so the functions pick it up.

### Or deploy from the CLI

```bash
npm i -g vercel
vercel                                    # first run links/creates the project
vercel env add ANAM_API_KEY production    # paste the key when prompted
vercel --prod                             # deploy to production
```

## Notes

- **Custom avatars & LLM/voice are paid Anam features** — you need a plan with API access.
- **Avatar upload size:** Vercel serverless request bodies are capped at ~4.5 MB, so use a
  reasonably sized photo. The default stock avatar needs no upload.
- The SDK is loaded from `https://esm.sh/@anam-ai/js-sdk@4.7.0` (pinned to Anam's demo version),
  so the browser needs internet access.
- Custom-audio *passthrough* (lipsync to your own audio clip) is a separate Anam mode that isn't
  wired up here — this demo uses the LLM/voice conversational path, which streams reliably.
