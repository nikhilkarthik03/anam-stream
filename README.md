# Anam Lipsync Demo

Drive an [Anam](https://anam.ai) AI avatar from **any photo** and **any audio clip** and watch
real-time, lipsynced video generation. Built on Anam's *audio passthrough* mode — Anam's own
LLM/TTS is disabled and the avatar lipsyncs directly to the audio you provide.

## How it works

```
Browser (public/)                 Local server (server.js)              Anam API
─────────────────                 ────────────────────────             ────────
upload photo        ───────────▶  POST /api/avatar (API key)  ───────▶ POST /v1/avatars      → avatarId
click Start         ───────────▶  POST /api/session-token      ──────▶ POST /v1/auth/session-token → token
createClient(token) ─────────────────────── WebRTC ───────────────────────────────────────▶ live avatar video
audio clip → PCM16 16k mono → base64 chunks ── audio passthrough ─────────────────────────▶ lipsynced frames
```

The API key stays on the server. The browser only ever sees a short-lived session token.

Audio is decoded and resampled entirely in the browser (Web Audio API) to the format Anam
requires: **PCM signed-16-bit little-endian, 16 kHz, mono**, sent as base64 chunks.

## Setup

Requires Node 18+ (uses built-in `fetch`, `FormData`, and `--env-file`).

```bash
cp .env.example .env       # then paste your Anam API key into .env
npm start                  # http://localhost:3000
```

Open http://localhost:3000 and:

1. **Avatar** — upload a photo to create a one-shot avatar, *or* paste an existing avatar ID
   from Anam Lab (faster / more reliable for a demo).
2. **Audio** — upload a `.wav` / `.mp3` / `.m4a` clip.
3. **Generate** — click *Start & lipsync*.

## Notes & caveats

- **Paid features.** Custom avatars and audio passthrough require an Anam plan with API access.
- **One-shot avatar readiness.** Creating an avatar from a photo may take a moment to become
  usable. If the session errors right after creating an avatar, wait a few seconds and retry, or
  use an existing avatar ID from Anam Lab.
- **SDK method names.** The audio-passthrough call is `createAudioPassthroughStream(...)` in
  current SDKs; `app.js` also falls back to `createAgentAudioInputStream(...)` for older builds.
  If your installed SDK differs, check the console log and adjust in `public/app.js`.
- The SDK is loaded from `https://esm.sh/@anam-ai/js-sdk` for the plain-HTML setup, so the demo
  needs internet access in the browser.

## Files

| File | Role |
|---|---|
| `server.js` | Zero-dep server: mints session tokens, creates avatars, serves static files |
| `public/index.html` | UI shell |
| `public/app.js` | Audio conversion + Anam SDK streaming |
| `public/style.css` | Styling |
