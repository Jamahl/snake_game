const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const modeEl = document.getElementById("mode");
const lengthEl = document.getElementById("length");
const energyEl = document.getElementById("energy");
const statusEl = document.getElementById("status");

const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const resetBtn = document.getElementById("resetBtn");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const overlayBtn = document.getElementById("overlayBtn");
const speedSelect = document.getElementById("speedSelect");
const wrapToggle = document.getElementById("wrapToggle");
const themeToggle = document.getElementById("themeToggle");
const soundToggle = document.getElementById("soundToggle");

const GRID_SIZE = 24;
const INITIAL_LENGTH = 3;
const COLORS = {
  head: "#9afcff",
  body: "#4cc9ff",
  trail: "rgba(94, 243, 255, 0.2)",
  food: "#faff6a",
  foodGlow: "rgba(250, 255, 106, 0.35)",
};

const state = {
  running: false,
  paused: false,
  gameOver: false,
  wrap: false,
  speed: Number(speedSelect.value),
  soundOn: soundToggle.checked,
  score: 0,
  energy: 0,
  best: Number(localStorage.getItem("nsp_best") || 0),
  direction: { x: 1, y: 0 },
  nextDirection: { x: 1, y: 0 },
  snake: [],
  food: { x: 0, y: 0 },
  tick: 0,
  elapsed: 0,
};

let audioCtx = null;
const THEME_KEY = "nsp_theme";
let canvasFill = "rgba(6, 10, 22, 0.85)";
let gridLine = "rgba(94, 243, 255, 0.07)";

function syncCanvasTheme() {
  const computed = getComputedStyle(document.documentElement);
  const fill = computed.getPropertyValue("--canvas-fill").trim();
  const grid = computed.getPropertyValue("--grid-line").trim();
  canvasFill = fill || canvasFill;
  gridLine = grid || gridLine;
}

function applyTheme(theme) {
  const resolved = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = resolved;
  themeToggle.checked = resolved === "light";
  localStorage.setItem(THEME_KEY, resolved);
  syncCanvasTheme();
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved) {
    applyTheme(saved);
    return;
  }
  const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
  applyTheme(prefersLight ? "light" : "dark");
}

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

function playTone({ freq, duration, type = "sine", gain = 0.08, sweep = 0 }) {
  if (!state.soundOn) return;
  initAudio();
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const amp = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (sweep) {
    osc.frequency.exponentialRampToValueAtTime(freq + sweep, now + duration);
  }
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(amp).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function playEat() {
  playTone({ freq: 520, duration: 0.12, type: "triangle", gain: 0.09, sweep: 160 });
}

function playFail() {
  playTone({ freq: 180, duration: 0.4, type: "sawtooth", gain: 0.12, sweep: -90 });
}

function playStart() {
  playTone({ freq: 320, duration: 0.18, type: "sine", gain: 0.08, sweep: 120 });
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;
  canvas.width = rect.width * pixelRatio;
  canvas.height = rect.height * pixelRatio;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function initSnake() {
  state.snake = [];
  for (let i = 0; i < INITIAL_LENGTH; i += 1) {
    state.snake.push({ x: 6 - i, y: 6 });
  }
}

function spawnFood() {
  let x;
  let y;
  do {
    x = Math.floor(Math.random() * GRID_SIZE);
    y = Math.floor(Math.random() * GRID_SIZE);
  } while (state.snake.some((segment) => segment.x === x && segment.y === y));
  state.food = { x, y };
}

function resetGame() {
  state.running = false;
  state.paused = false;
  state.gameOver = false;
  state.score = 0;
  state.energy = 0;
  state.elapsed = 0;
  state.tick = 0;
  state.direction = { x: 1, y: 0 };
  state.nextDirection = { x: 1, y: 0 };
  initSnake();
  spawnFood();
  updateHUD();
  showOverlay("Ready", "Press Start or Space to initiate the protocol.", "Launch");
}

function updateHUD() {
  scoreEl.textContent = state.score;
  bestEl.textContent = state.best;
  lengthEl.textContent = state.snake.length;
  energyEl.textContent = state.energy;
  statusEl.textContent = state.running ? (state.paused ? "Paused" : "Active") : "Idle";
  const speedLabel = speedSelect.options[speedSelect.selectedIndex]?.text || "Custom";
  modeEl.textContent = `${speedLabel}${state.wrap ? " + Wrap" : ""}`;
}

function showOverlay(title, text, buttonLabel) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlayBtn.textContent = buttonLabel;
  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
  overlayBtn.focus();
}

function hideOverlay() {
  overlay.classList.add("hidden");
  overlay.setAttribute("aria-hidden", "true");
}

function setRunning() {
  state.running = true;
  state.paused = false;
  state.gameOver = false;
  hideOverlay();
  updateHUD();
  playStart();
}

function togglePause() {
  if (!state.running) {
    setRunning();
    return;
  }
  state.paused = !state.paused;
  if (state.paused) {
    showOverlay("Paused", "Take a breath. Press Space to continue.", "Resume");
  } else {
    hideOverlay();
  }
  updateHUD();
}

function endGame() {
  state.running = false;
  state.paused = false;
  state.gameOver = true;
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem("nsp_best", String(state.best));
  }
  updateHUD();
  playFail();
  showOverlay("Protocol Failed", "Signal lost. Reset or launch again.", "Retry");
}

function handleInput(event) {
  const key = event.key.toLowerCase();
  if (key === " " || key === "spacebar") {
    event.preventDefault();
    togglePause();
    return;
  }

  const directions = {
    arrowup: { x: 0, y: -1 },
    w: { x: 0, y: -1 },
    arrowdown: { x: 0, y: 1 },
    s: { x: 0, y: 1 },
    arrowleft: { x: -1, y: 0 },
    a: { x: -1, y: 0 },
    arrowright: { x: 1, y: 0 },
    d: { x: 1, y: 0 },
  };

  if (!directions[key]) return;
  const next = directions[key];
  if (state.direction.x + next.x === 0 && state.direction.y + next.y === 0) return;
  state.nextDirection = next;
}

function step() {
  state.direction = state.nextDirection;
  const head = state.snake[0];
  let nextX = head.x + state.direction.x;
  let nextY = head.y + state.direction.y;

  if (state.wrap) {
    nextX = (nextX + GRID_SIZE) % GRID_SIZE;
    nextY = (nextY + GRID_SIZE) % GRID_SIZE;
  }

  if (
    (!state.wrap && (nextX < 0 || nextX >= GRID_SIZE || nextY < 0 || nextY >= GRID_SIZE)) ||
    state.snake.some((segment) => segment.x === nextX && segment.y === nextY)
  ) {
    endGame();
    return;
  }

  state.snake.unshift({ x: nextX, y: nextY });

  if (nextX === state.food.x && nextY === state.food.y) {
    state.score += 10;
    state.energy += 1;
    playEat();
    spawnFood();
  } else {
    state.snake.pop();
  }

  updateHUD();
}

function drawGrid(cellSize, offsetX, offsetY) {
  ctx.save();
  ctx.strokeStyle = gridLine;
  ctx.lineWidth = 1;
  for (let x = 0; x <= GRID_SIZE; x += 1) {
    ctx.beginPath();
    ctx.moveTo(offsetX + x * cellSize, offsetY);
    ctx.lineTo(offsetX + x * cellSize, offsetY + GRID_SIZE * cellSize);
    ctx.stroke();
  }
  for (let y = 0; y <= GRID_SIZE; y += 1) {
    ctx.beginPath();
    ctx.moveTo(offsetX, offsetY + y * cellSize);
    ctx.lineTo(offsetX + GRID_SIZE * cellSize, offsetY + y * cellSize);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFood(cellSize, offsetX, offsetY, pulse) {
  const { x, y } = state.food;
  const centerX = offsetX + x * cellSize + cellSize / 2;
  const centerY = offsetY + y * cellSize + cellSize / 2;
  const radius = cellSize * (0.3 + 0.08 * pulse);

  ctx.save();
  ctx.fillStyle = COLORS.foodGlow;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius * 1.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = COLORS.food;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSnake(cellSize, offsetX, offsetY) {
  ctx.save();
  ctx.shadowColor = "rgba(94, 243, 255, 0.5)";
  ctx.shadowBlur = 12;
  state.snake.forEach((segment, index) => {
    const x = offsetX + segment.x * cellSize;
    const y = offsetY + segment.y * cellSize;
    const size = cellSize * (index === 0 ? 0.9 : 0.78);
    const inset = (cellSize - size) / 2;
    const gradient = ctx.createLinearGradient(x, y, x + size, y + size);
    gradient.addColorStop(0, index === 0 ? COLORS.head : COLORS.body);
    gradient.addColorStop(1, COLORS.trail);
    ctx.fillStyle = gradient;
    ctx.fillRect(x + inset, y + inset, size, size);
  });
  ctx.restore();
}

function draw() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  ctx.clearRect(0, 0, width, height);

  const cellSize = Math.floor(Math.min(width, height) / GRID_SIZE);
  const offsetX = Math.floor((width - cellSize * GRID_SIZE) / 2);
  const offsetY = Math.floor((height - cellSize * GRID_SIZE) / 2);

  ctx.fillStyle = canvasFill;
  ctx.fillRect(0, 0, width, height);

  drawGrid(cellSize, offsetX, offsetY);
  drawFood(cellSize, offsetX, offsetY, Math.sin(Date.now() / 200));
  drawSnake(cellSize, offsetX, offsetY);
}

function loop(timestamp) {
  if (!state.tick) {
    state.tick = timestamp;
  }
  const delta = timestamp - state.tick;
  state.tick = timestamp;

  if (state.running && !state.paused) {
    state.elapsed += delta;
    while (state.elapsed >= state.speed) {
      step();
      state.elapsed -= state.speed;
    }
  }
  draw();
  requestAnimationFrame(loop);
}

speedSelect.addEventListener("change", (event) => {
  state.speed = Number(event.target.value);
  updateHUD();
});

wrapToggle.addEventListener("change", (event) => {
  state.wrap = event.target.checked;
  updateHUD();
});

themeToggle.addEventListener("change", (event) => {
  applyTheme(event.target.checked ? "light" : "dark");
});

soundToggle.addEventListener("change", (event) => {
  state.soundOn = event.target.checked;
});

startBtn.addEventListener("click", () => {
  if (state.gameOver) {
    resetGame();
    setRunning();
    return;
  }
  if (!state.running) {
    setRunning();
    return;
  }
  if (state.paused) togglePause();
});

pauseBtn.addEventListener("click", () => {
  togglePause();
});

resetBtn.addEventListener("click", () => {
  resetGame();
});

overlayBtn.addEventListener("click", () => {
  if (state.gameOver) {
    resetGame();
    setRunning();
    return;
  }
  if (!state.running) return setRunning();
  togglePause();
});

window.addEventListener("keydown", handleInput);
window.addEventListener("resize", resizeCanvas);

resizeCanvas();
initTheme();
resetGame();
bestEl.textContent = state.best;
requestAnimationFrame(loop);
