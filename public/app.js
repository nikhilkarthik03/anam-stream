// Anam demo — reliable conversational path.
//
// Flow:
//   1. Upload a photo -> POST /api/avatar -> avatarId   (or paste an existing id)
//   2. Start -> POST /api/session-token -> createClient -> streamToVideoElement
//   3. Type a message:
//        "Send to LLM"    -> sendUserMessage(text): the LLM answers, avatar speaks
//        "Say verbatim"   -> talk(text): avatar speaks the exact text (no LLM)
//
// The Anam SDK is loaded from a CDN as an ES module (plain-HTML friendly).
import { createClient } from "https://esm.sh/@anam-ai/js-sdk@4.7.0";

// --- element refs ------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const imageInput = $("imageInput");
const imagePreview = $("imagePreview");
const createAvatarBtn = $("createAvatarBtn");
const avatarIdInput = $("avatarIdInput");
const avatarStatus = $("avatarStatus");
const startBtn = $("startBtn");
const stopBtn = $("stopBtn");
const askInput = $("askInput");
const askBtn = $("askBtn");
const sayBtn = $("sayBtn");
const videoOverlay = $("videoOverlay");
const logEl = $("log");

// --- state -------------------------------------------------------------------
let selectedImageFile = null;
let createdAvatarId = null;
let anamClient = null;

// --- tiny logger -------------------------------------------------------------
function log(msg, cls = "") {
  const line = document.createElement("div");
  if (cls) line.className = cls;
  line.textContent = msg;
  logEl.appendChild(line);
  logEl.scrollTop = logEl.scrollHeight;
}

function currentAvatarId() {
  return avatarIdInput.value.trim() || createdAvatarId;
}

function refreshStartState() {
  startBtn.disabled = !(currentAvatarId() && !anamClient);
}

function setTalkEnabled(on) {
  askBtn.disabled = !on;
  sayBtn.disabled = !on;
}

// --- Step 1: image / avatar --------------------------------------------------
imageInput.addEventListener("change", () => {
  selectedImageFile = imageInput.files[0] || null;
  createAvatarBtn.disabled = !selectedImageFile;
  if (selectedImageFile) {
    imagePreview.src = URL.createObjectURL(selectedImageFile);
    imagePreview.hidden = false;
  }
});

avatarIdInput.addEventListener("input", () => {
  if (avatarIdInput.value.trim()) {
    avatarStatus.textContent = `Using avatar ID: ${avatarIdInput.value.trim()}`;
    avatarStatus.className = "hint ok";
  }
  refreshStartState();
});

createAvatarBtn.addEventListener("click", async () => {
  if (!selectedImageFile) return;
  createAvatarBtn.disabled = true;
  avatarStatus.textContent = "Creating avatar from photo…";
  avatarStatus.className = "hint";
  try {
    const res = await fetch("/api/avatar", {
      method: "POST",
      headers: {
        // octet-stream so Vercel exposes the body as a Buffer server-side
        "content-type": "application/octet-stream",
        "x-content-type": selectedImageFile.type || "image/jpeg",
        "x-filename": selectedImageFile.name || "avatar.jpg",
      },
      body: selectedImageFile,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || data.error || `HTTP ${res.status}`);

    createdAvatarId = data.id || data.avatarId || data.avatar?.id;
    if (!createdAvatarId) throw new Error("No avatar id in response: " + JSON.stringify(data));

    avatarStatus.textContent = `Avatar created: ${createdAvatarId}`;
    avatarStatus.className = "hint ok";
    log(`Avatar created: ${createdAvatarId}`, "s");
  } catch (err) {
    avatarStatus.textContent = "Avatar creation failed: " + err.message;
    avatarStatus.className = "hint err";
    log("Avatar error: " + err.message, "e");
  } finally {
    createAvatarBtn.disabled = false;
    refreshStartState();
  }
});

// --- Step 2: start / stream --------------------------------------------------
startBtn.addEventListener("click", async () => {
  const avatarId = currentAvatarId();
  if (!avatarId) return;
  startBtn.disabled = true;

  try {
    log("Requesting session token…", "t");
    const tokRes = await fetch("/api/session-token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ avatarId }),
    });
    const tokData = await tokRes.json();
    if (!tokRes.ok) throw new Error(tokData.detail || tokData.error || `HTTP ${tokRes.status}`);

    log("Connecting to Anam (WebRTC)…", "t");
    anamClient = createClient(tokData.sessionToken);
    await anamClient.streamToVideoElement("avatarVideo");

    videoOverlay.hidden = true;
    stopBtn.disabled = false;
    setTalkEnabled(true);
    log("Stream live. Ask the avatar something.", "s");
  } catch (err) {
    log("Start error: " + err.message, "e");
    await teardown();
    startBtn.disabled = false;
  }
});

stopBtn.addEventListener("click", teardown);

// --- Step 3: talk ------------------------------------------------------------
askBtn.addEventListener("click", async () => {
  const text = askInput.value.trim();
  if (!text || !anamClient) return;
  try {
    log(`You: ${text}`, "t");
    await anamClient.sendUserMessage(text); // LLM answers and the avatar speaks
    askInput.value = "";
  } catch (err) {
    log("Send error: " + err.message, "e");
  }
});

sayBtn.addEventListener("click", async () => {
  const text = askInput.value.trim();
  if (!text || !anamClient) return;
  try {
    log(`Avatar says (verbatim): ${text}`, "t");
    await anamClient.talk(text); // speaks the exact text, bypassing the LLM
    askInput.value = "";
  } catch (err) {
    log("Talk error: " + err.message, "e");
  }
});

// Enter sends to the LLM; Shift+Enter makes a newline.
askInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !askBtn.disabled) {
    e.preventDefault();
    askBtn.click();
  }
});

// Initialize state on load (the default avatar id is pre-filled in the input).
refreshStartState();

async function teardown() {
  try {
    await anamClient?.stopStreaming?.();
  } catch {
    /* ignore */
  }
  anamClient = null;
  stopBtn.disabled = true;
  setTalkEnabled(false);
  videoOverlay.hidden = false;
  refreshStartState();
  log("Session stopped.", "t");
}
