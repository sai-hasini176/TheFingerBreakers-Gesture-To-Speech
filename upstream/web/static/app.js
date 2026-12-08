import { loadClassifier } from "./classifier.js";

const HOLD_MS = 620;
const COOLDOWN_MS = 480;
const MIN_CONF = 0.28;
const DEMO_SEQUENCE = ["H", "E", "L", "L", "O"];

const els = {
  video: document.getElementById("webcam"),
  canvas: document.getElementById("overlay"),
  gate: document.getElementById("camera-gate"),
  cameraError: document.getElementById("camera-error"),
  btnStart: document.getElementById("btn-start-camera"),
  btnDemo: document.getElementById("btn-demo"),
  btnDemoJump: document.getElementById("btn-demo-jump"),
  modePill: document.getElementById("mode-pill"),
  status: document.getElementById("status-line"),
  confidence: document.getElementById("confidence-line"),
  glyph: document.getElementById("glyph"),
  glyphKind: document.getElementById("glyph-kind"),
  transcript: document.getElementById("transcript"),
  btnClear: document.getElementById("btn-clear"),
  btnBackspace: document.getElementById("btn-backspace"),
  btnSpeak: document.getElementById("btn-speak"),
};

let classifier = null;
let handLandmarker = null;
let rafId = 0;
let lastVideoTime = -1;
let stream = null;
let demoTimer = null;
let demoIndex = 0;

let holdLabel = null;
let holdStarted = 0;
let lastCommitted = "";
let lastCommitAt = 0;
let transcript = "";

function setStatus(text) {
  els.status.textContent = text;
}

function setGlyph(label, kindText, conf) {
  const display = label && label !== "?" ? label : "—";
  if (els.glyph.textContent !== display) {
    els.glyph.textContent = display;
    els.glyph.classList.remove("pop");
    void els.glyph.offsetWidth;
    els.glyph.classList.add("pop");
  }
  els.glyphKind.textContent = kindText;
  els.confidence.textContent =
    conf != null && label !== "?" ? `${Math.round(conf * 100)}% confidence` : "";
}

function renderTranscript() {
  els.transcript.textContent = transcript;
}

function appendToken(token) {
  if (!token || token === "?") return;
  const now = performance.now();
  if (token === lastCommitted && now - lastCommitAt < COOLDOWN_MS + 200) return;

  if (token.length === 1) {
    transcript += token;
  } else {
    transcript += (transcript && !transcript.endsWith(" ") ? " " : "") + token + " ";
  }
  lastCommitted = token;
  lastCommitAt = now;
  renderTranscript();
}

function considerPrediction(pred) {
  if (!pred || pred.label === "?" || pred.confidence < MIN_CONF) {
    holdLabel = null;
    return;
  }
  const now = performance.now();
  if (pred.label !== holdLabel) {
    holdLabel = pred.label;
    holdStarted = now;
    setGlyph(
      pred.label,
      pred.kind === "word" ? "Word (holding…)" : "Letter (holding…)",
      pred.confidence,
    );
    return;
  }
  setGlyph(pred.label, `${pred.kind} · steady`, pred.confidence);
  if (now - holdStarted >= HOLD_MS && now - lastCommitAt >= COOLDOWN_MS) {
    appendToken(pred.label);
    holdStarted = now;
  }
}

function drawHands(landmarksList, width, height) {
  const ctx = els.canvas.getContext("2d");
  els.canvas.width = width;
  els.canvas.height = height;
  ctx.clearRect(0, 0, width, height);
  if (!landmarksList?.length) return;

  const connections = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [0, 9], [9, 10], [10, 11], [11, 12],
    [0, 13], [13, 14], [14, 15], [15, 16],
    [0, 17], [17, 18], [18, 19], [19, 20],
    [5, 9], [9, 13], [13, 17],
  ];

  for (const landmarks of landmarksList) {
    ctx.strokeStyle = "rgba(111, 159, 134, 0.85)";
    ctx.lineWidth = 3;
    for (const [a, b] of connections) {
      ctx.beginPath();
      ctx.moveTo(landmarks[a].x * width, landmarks[a].y * height);
      ctx.lineTo(landmarks[b].x * width, landmarks[b].y * height);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(224, 122, 95, 0.95)";
    for (const p of landmarks) {
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

async function initLandmarker() {
  const vision = await import(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm"
  );
  const { HandLandmarker, FilesetResolver } = vision;
  const fileset = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm",
  );
  handLandmarker = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
      delegate: "CPU",
    },
    runningMode: "VIDEO",
    numHands: 1,
  });
}

function stopDemo() {
  if (demoTimer) {
    clearTimeout(demoTimer);
    demoTimer = null;
  }
  els.modePill.hidden = true;
}

function runDemoStream() {
  stopCameraLoop();
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  els.video.srcObject = null;
  const ctx = els.canvas.getContext("2d");
  els.canvas.width = 640;
  els.canvas.height = 480;
  ctx.fillStyle = "#101613";
  ctx.fillRect(0, 0, 640, 480);
  ctx.fillStyle = "#d6c4a8";
  ctx.font = "28px Fraunces, serif";
  ctx.fillText("Demo mode — simulated ISL stream", 48, 240);

  els.gate.classList.add("hidden");
  els.modePill.hidden = false;
  setStatus("Demo: streaming H-E-L-L-O");
  demoIndex = 0;
  transcript = "";
  renderTranscript();

  const step = () => {
    if (demoIndex >= DEMO_SEQUENCE.length) {
      setGlyph("✓", "Demo complete — try Speak", 1);
      setStatus("Demo finished. Allow camera for live recognition.");
      return;
    }
    const letter = DEMO_SEQUENCE[demoIndex];
    setGlyph(letter, "Demo letter", 0.92);
    appendToken(letter);
    demoIndex += 1;
    demoTimer = setTimeout(step, 900);
  };
  demoTimer = setTimeout(step, 600);
}

function stopCameraLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function predictLoop() {
  if (!handLandmarker || !els.video.srcObject) return;
  const now = performance.now();
  if (els.video.currentTime !== lastVideoTime) {
    lastVideoTime = els.video.currentTime;
    const result = handLandmarker.detectForVideo(els.video, now);
    const w = els.video.videoWidth || 640;
    const h = els.video.videoHeight || 480;
    drawHands(result.landmarks, w, h);

    if (result.landmarks?.length) {
      const pred = classifier.predictLandmarks(result.landmarks[0]);
      considerPrediction(pred);
      setStatus("Hand detected — hold steady to commit");
    } else {
      holdLabel = null;
      setGlyph("—", "Show one hand in frame", null);
      setStatus("Looking for a hand…");
    }
  }
  rafId = requestAnimationFrame(predictLoop);
}

async function startCamera() {
  stopDemo();
  els.cameraError.classList.add("hidden");
  els.cameraError.textContent = "";
  setStatus("Requesting camera permission…");

  try {
    if (!classifier) classifier = await loadClassifier();
    if (!handLandmarker) {
      setStatus("Loading hand model (CPU)…");
      await initLandmarker();
    }

    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    els.video.srcObject = stream;
    await els.video.play();
    els.gate.classList.add("hidden");
    setStatus("Camera live — fingerspell into the frame");
    lastVideoTime = -1;
    predictLoop();
  } catch (err) {
    console.error(err);
    const msg =
      err?.name === "NotAllowedError"
        ? "Camera permission denied. Use Demo mode, or allow camera in browser settings."
        : `Camera unavailable: ${err?.message || err}`;
    els.cameraError.textContent = msg;
    els.cameraError.classList.remove("hidden");
    setStatus("Camera blocked — demo mode still works");
    els.gate.classList.remove("hidden");
  }
}

function speakTranscript() {
  const text = transcript.trim();
  if (!text || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 0.95;
  window.speechSynthesis.speak(utter);
}

els.btnStart.addEventListener("click", () => startCamera());
els.btnDemo.addEventListener("click", () => runDemoStream());
els.btnDemoJump.addEventListener("click", () => {
  document.getElementById("translator").scrollIntoView({ behavior: "smooth" });
  runDemoStream();
});
els.btnClear.addEventListener("click", () => {
  transcript = "";
  lastCommitted = "";
  renderTranscript();
  setGlyph("—", "Cleared", null);
});
els.btnBackspace.addEventListener("click", () => {
  transcript = transcript.slice(0, -1);
  renderTranscript();
});
els.btnSpeak.addEventListener("click", speakTranscript);

// Boot: warm-load classifier for faster first click
loadClassifier()
  .then((c) => {
    classifier = c;
    setStatus("Ready — allow camera or start demo");
  })
  .catch(() => setStatus("Could not load classifier bank"));
