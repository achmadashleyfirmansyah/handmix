const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const startBtn = $("#startBtn");
const cameraBtn = $("#cameraBtn");
const stopAllBtn = $("#stopAllBtn");
const resetBtn = $("#resetBtn");
const soundPackSelect = $("#soundPack");
const cameraStatus = $("#cameraStatus");
const inputVideo = $("#inputVideo");
const outputCanvas = $("#outputCanvas");
const outputCtx = outputCanvas.getContext("2d");
const visualizer = $("#visualizer");
const vctx = visualizer.getContext("2d");
const gestureNumber = $("#gestureNumber");
const gestureText = $("#gestureText");
const volumeSlider = $("#volumeSlider");
const volumeValue = $("#volumeValue");
const historyList = $("#historyList");
const clearHistoryBtn = $("#clearHistoryBtn");

const tracks = {
  drum: false,
  bass: false,
  melody: false,
  fx: false,
};

const packs = {
  edm: {
    label: "EDM Pack",
    tempo: 124,
    root: 55,
    bassWave: "sawtooth",
    melodyWave: "square",
    melody: [440, 554.37, 659.25, 554.37],
  },
  lofi: {
    label: "Lo-Fi Pack",
    tempo: 86,
    root: 49,
    bassWave: "triangle",
    melodyWave: "sine",
    melody: [261.63, 329.63, 392.0, 493.88],
  },
  funky: {
    label: "Funky Pack",
    tempo: 108,
    root: 65.41,
    bassWave: "square",
    melodyWave: "triangle",
    melody: [392.0, 440.0, 523.25, 587.33],
  },
};

let audioCtx = null;
let masterGain = null;
let analyser = null;
let schedulerId = null;
let currentStep = 0;
let nextNoteTime = 0;
let currentPack = packs.edm;
let camera = null;
let hands = null;
let cameraStarted = false;
let gestureCooldown = false;
let lastFingerCount = null;
let stableFrames = 0;
let lastGestureTime = 0;
let remixStartTime = null;
let history = JSON.parse(localStorage.getItem("handmix_history") || "[]");

function resizeCanvasToDisplaySize(canvas) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.round(rect.width * window.devicePixelRatio);
  const height = Math.round(rect.height * window.devicePixelRatio);

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === "suspended") audioCtx.resume();
    return;
  }

  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  masterGain = audioCtx.createGain();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;

  masterGain.gain.value = Number(volumeSlider.value) / 100;
  masterGain.connect(analyser);
  analyser.connect(audioCtx.destination);

  nextNoteTime = audioCtx.currentTime + 0.05;
  schedulerId = window.setInterval(scheduler, 25);
  drawVisualizer();
}

function scheduler() {
  const secondsPerBeat = 60 / currentPack.tempo;
  const lookAhead = 0.12;

  while (nextNoteTime < audioCtx.currentTime + lookAhead) {
    scheduleStep(currentStep, nextNoteTime);
    currentStep = (currentStep + 1) % 16;
    nextNoteTime += secondsPerBeat / 4;
  }
}

function scheduleStep(step, time) {
  if (tracks.drum) scheduleDrum(step, time);
  if (tracks.bass) scheduleBass(step, time);
  if (tracks.melody) scheduleMelody(step, time);
  if (tracks.fx) scheduleFx(step, time);
}

function makeGain(time, duration, peak = 0.4) {
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  gain.connect(masterGain);
  return gain;
}

function playOsc({ type = "sine", freq = 440, time, duration = 0.2, gain = 0.25, endFreq = null }) {
  const osc = audioCtx.createOscillator();
  const g = makeGain(time, duration, gain);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);

  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + duration);
  }

  osc.connect(g);
  osc.start(time);
  osc.stop(time + duration + 0.03);
}

function playNoise({ time, duration = 0.1, gain = 0.2, filterType = "highpass", frequency = 1400 }) {
  const bufferSize = audioCtx.sampleRate * duration;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;

  const filter = audioCtx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(frequency, time);

  const g = makeGain(time, duration, gain);
  noise.connect(filter);
  filter.connect(g);
  noise.start(time);
  noise.stop(time + duration);
}

function scheduleDrum(step, time) {
  if ([0, 8].includes(step)) {
    playOsc({ type: "sine", freq: 140, endFreq: 45, time, duration: 0.18, gain: 0.52 });
  }

  if ([4, 12].includes(step)) {
    playNoise({ time, duration: 0.12, gain: 0.28, filterType: "bandpass", frequency: 1200 });
    playOsc({ type: "triangle", freq: 190, time, duration: 0.08, gain: 0.12 });
  }

  if (step % 2 === 0) {
    playNoise({ time, duration: 0.04, gain: 0.12, filterType: "highpass", frequency: 5000 });
  }
}

function scheduleBass(step, time) {
  const pattern = [0, 3, 6, 8, 10, 13];
  if (!pattern.includes(step)) return;

  const offsets = [1, 1, 1.5, 1, 0.75, 1.25];
  const idx = pattern.indexOf(step);
  const freq = currentPack.root * offsets[idx];

  playOsc({
    type: currentPack.bassWave,
    freq,
    time,
    duration: 0.16,
    gain: 0.24,
  });
}

function scheduleMelody(step, time) {
  const pattern = [0, 2, 5, 7, 10, 14];
  if (!pattern.includes(step)) return;

  const noteIndex = (pattern.indexOf(step) + Math.floor(currentStep / 4)) % currentPack.melody.length;

  playOsc({
    type: currentPack.melodyWave,
    freq: currentPack.melody[noteIndex],
    time,
    duration: 0.13,
    gain: 0.14,
  });
}

function scheduleFx(step, time) {
  if (![0, 7, 12].includes(step)) return;

  if (step === 0) {
    playOsc({ type: "sawtooth", freq: 220, endFreq: 880, time, duration: 0.32, gain: 0.1 });
  } else {
    playNoise({ time, duration: 0.16, gain: 0.16, filterType: "highpass", frequency: 3000 });
  }
}

function drawVisualizer() {
  resizeCanvasToDisplaySize(visualizer);
  requestAnimationFrame(drawVisualizer);

  const width = visualizer.width;
  const height = visualizer.height;
  vctx.clearRect(0, 0, width, height);

  const gradient = vctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "rgba(139, 92, 246, 0.8)");
  gradient.addColorStop(1, "rgba(34, 211, 238, 0.75)");

  if (!analyser) {
    vctx.fillStyle = "rgba(255,255,255,0.1)";
    vctx.font = `${16 * window.devicePixelRatio}px sans-serif`;
    vctx.fillText("Klik Mulai Remix untuk mengaktifkan audio", 28, 50);
    return;
  }

  const buffer = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(buffer);

  const barCount = 48;
  const gap = 6 * window.devicePixelRatio;
  const barWidth = (width - gap * (barCount - 1)) / barCount;

  for (let i = 0; i < barCount; i++) {
    const value = buffer[i * 2] || 0;
    const barHeight = Math.max(10, (value / 255) * height * 0.82);
    const x = i * (barWidth + gap);
    const y = height - barHeight;

    vctx.fillStyle = gradient;
    roundRect(vctx, x, y, barWidth, barHeight, 8 * window.devicePixelRatio);
    vctx.fill();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function updateTrackButtons() {
  $$(".track").forEach((btn) => {
    const track = btn.dataset.track;
    btn.classList.toggle("active", tracks[track]);
  });
}

function getActiveTracksText() {
  const active = Object.keys(tracks).filter((key) => tracks[key]);
  return active.length ? active.map((name) => name[0].toUpperCase() + name.slice(1)).join(" + ") : "Tidak ada track";
}

function pushHistory(action = "Update") {
  const active = getActiveTracksText();
  const entry = {
    time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    pack: currentPack.label,
    active,
    action,
  };

  history.unshift(entry);
  history = history.slice(0, 8);
  localStorage.setItem("handmix_history", JSON.stringify(history));
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = "";

  if (!history.length) {
    historyList.innerHTML = "<li>Belum ada remix.</li>";
    return;
  }

  history.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = `${item.time} - ${item.pack} - ${item.active} (${item.action})`;
    historyList.appendChild(li);
  });
}

function toggleTrack(track, source = "Manual") {
  ensureAudio();
  tracks[track] = !tracks[track];
  updateTrackButtons();
  pushHistory(source);
}

function stopAll(source = "Stop") {
  Object.keys(tracks).forEach((key) => (tracks[key] = false));
  updateTrackButtons();
  pushHistory(source);
}

function resetAll() {
  stopAll("Reset");
  currentStep = 0;
  if (audioCtx) nextNoteTime = audioCtx.currentTime + 0.05;
}

function setGesture(count, label) {
  gestureNumber.textContent = count || "-";
  gestureText.textContent = label;
}

function applyGesture(count) {
  if (!audioCtx) ensureAudio();

  if (count === 1) toggleTrack("drum", "Gesture 1 jari");
  if (count === 2) toggleTrack("bass", "Gesture 2 jari");
  if (count === 3) toggleTrack("melody", "Gesture 3 jari");
  if (count === 4) toggleTrack("fx", "Gesture 4 jari");
  if (count >= 5) stopAll("Gesture 5 jari");
}

function handleFingerCount(count) {
  if (count === lastFingerCount) {
    stableFrames += 1;
  } else {
    stableFrames = 0;
    lastFingerCount = count;
  }

  const now = Date.now();
  const isStable = stableFrames >= 6;
  const cooldownDone = now - lastGestureTime > 1000;

  if (count > 0 && isStable && cooldownDone) {
    applyGesture(count);
    lastGestureTime = now;
    stableFrames = 0;
  }
}

function countExtendedFingers(landmarks, handednessLabel = "Right") {
  const tips = [8, 12, 16, 20];
  const pips = [6, 10, 14, 18];

  let count = 0;

  // Empat jari selain jempol: ujung jari lebih tinggi dari sendi PIP.
  for (let i = 0; i < tips.length; i++) {
    if (landmarks[tips[i]].y < landmarks[pips[i]].y) count++;
  }

  // Jempol: deteksi berdasarkan arah sumbu X.
  const thumbTip = landmarks[4];
  const thumbIp = landmarks[3];

  if (handednessLabel === "Right") {
    if (thumbTip.x < thumbIp.x) count++;
  } else {
    if (thumbTip.x > thumbIp.x) count++;
  }

  return count;
}

function drawCameraPlaceholder() {
  resizeCanvasToDisplaySize(outputCanvas);
  outputCtx.clearRect(0, 0, outputCanvas.width, outputCanvas.height);
  outputCtx.save();
  outputCtx.fillStyle = "rgba(255,255,255,0.07)";
  outputCtx.fillRect(0, 0, outputCanvas.width, outputCanvas.height);
  outputCtx.fillStyle = "rgba(255,255,255,0.78)";
  outputCtx.font = `${18 * window.devicePixelRatio}px sans-serif`;
  outputCtx.fillText("Kamera belum aktif", 28 * window.devicePixelRatio, 48 * window.devicePixelRatio);
  outputCtx.fillStyle = "rgba(255,255,255,0.45)";
  outputCtx.font = `${14 * window.devicePixelRatio}px sans-serif`;
  outputCtx.fillText("Klik Aktifkan Kamera dan izinkan akses kamera.", 28 * window.devicePixelRatio, 78 * window.devicePixelRatio);
  outputCtx.restore();
}

async function startCamera() {
  if (cameraStarted) return;

  if (!window.Hands || !window.Camera) {
    alert("Library MediaPipe belum termuat. Pastikan internet aktif lalu refresh halaman.");
    return;
  }

  hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });

  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.72,
    minTrackingConfidence: 0.72,
  });

  hands.onResults(onHandResults);

  camera = new Camera(inputVideo, {
    onFrame: async () => {
      await hands.send({ image: inputVideo });
    },
    width: 640,
    height: 480,
  });

  try {
    await camera.start();
    cameraStarted = true;
    cameraStatus.textContent = "Kamera aktif";
    cameraStatus.classList.add("on");
    cameraBtn.textContent = "Kamera Aktif";
    cameraBtn.disabled = true;
  } catch (error) {
    console.error(error);
    cameraStatus.textContent = "Kamera gagal aktif";
    alert("Kamera tidak dapat diakses. Cek izin kamera browser atau jalankan lewat localhost/HTTPS.");
  }
}

function onHandResults(results) {
  resizeCanvasToDisplaySize(outputCanvas);
  outputCtx.save();
  outputCtx.clearRect(0, 0, outputCanvas.width, outputCanvas.height);
  outputCtx.drawImage(results.image, 0, 0, outputCanvas.width, outputCanvas.height);

  if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
    const landmarks = results.multiHandLandmarks[0];
    const handedness = results.multiHandedness?.[0]?.label || "Right";

    if (window.drawConnectors && window.HAND_CONNECTIONS && window.drawLandmarks) {
      drawConnectors(outputCtx, landmarks, HAND_CONNECTIONS, { color: "#22d3ee", lineWidth: 4 });
      drawLandmarks(outputCtx, landmarks, { color: "#8b5cf6", lineWidth: 2, radius: 4 });
    }

    const count = countExtendedFingers(landmarks, handedness);
    const labels = {
      0: "Kepal / tidak ada jari",
      1: "Drum",
      2: "Bass",
      3: "Melody",
      4: "FX",
      5: "Stop semua",
    };

    setGesture(count, labels[count] || `${count} jari`);
    handleFingerCount(count);
  } else {
    setGesture("-", "Tangan tidak terdeteksi");
  }

  outputCtx.restore();
}

startBtn.addEventListener("click", async () => {
  ensureAudio();
  await startCamera();
  remixStartTime = Date.now();
});

cameraBtn.addEventListener("click", startCamera);
stopAllBtn.addEventListener("click", () => {
  ensureAudio();
  stopAll("Tombol stop");
});

resetBtn.addEventListener("click", resetAll);

$$(".track").forEach((btn) => {
  btn.addEventListener("click", () => toggleTrack(btn.dataset.track, "Manual"));
});

soundPackSelect.addEventListener("change", (event) => {
  currentPack = packs[event.target.value] || packs.edm;
  if (audioCtx) nextNoteTime = audioCtx.currentTime + 0.05;
  pushHistory(`Ganti ke ${currentPack.label}`);
});

volumeSlider.addEventListener("input", (event) => {
  const value = Number(event.target.value);
  volumeValue.textContent = `${value}%`;

  if (masterGain) {
    masterGain.gain.setTargetAtTime(value / 100, audioCtx.currentTime, 0.01);
  }
});

clearHistoryBtn.addEventListener("click", () => {
  history = [];
  localStorage.removeItem("handmix_history");
  renderHistory();
});

window.addEventListener("resize", () => {
  resizeCanvasToDisplaySize(outputCanvas);
  resizeCanvasToDisplaySize(visualizer);
});

renderHistory();
drawCameraPlaceholder();
drawVisualizer();
updateTrackButtons();
