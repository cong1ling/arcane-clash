const storageKey = "arcane-clash-session";
const soundStorageKey = "arcane-clash-sound-enabled";

const state = {
  roomCode: "",
  playerId: "",
  snapshot: null,
  eventSource: null,
  lastAnimatedActionId: null,
  effectTimers: new Map(),
  cardEventListeners: new Map(),
  statAnimations: new Map(),
  renderedLogIds: new Set(),
  pendingCastOrigin: null,
  soundEnabled: localStorage.getItem(soundStorageKey) !== "0",
  audioContext: null,
  lastSoundActionId: null,
  victoryShown: false,
  defeatShown: false
};

const elements = {
  createForm: document.querySelector("#createForm"),
  joinForm: document.querySelector("#joinForm"),
  heroPanel: document.querySelector("#heroPanel"),
  lobbyPanel: document.querySelector("#lobbyPanel"),
  gamePanel: document.querySelector("#gamePanel"),
  roomHeading: document.querySelector("#roomHeading"),
  roomCodeBadge: document.querySelector("#roomCodeBadge"),
  turnHint: document.querySelector("#turnHint"),
  turnCounter: document.querySelector("#turnCounter"),
  dockHealth: document.querySelector("#dockHealth"),
  dockArmor: document.querySelector("#dockArmor"),
  dockMana: document.querySelector("#dockMana"),
  dockHand: document.querySelector("#dockHand"),
  dockTurnState: document.querySelector("#dockTurnState"),
  battleDock: document.querySelector("#battleDock"),
  statusLine: document.querySelector("#statusLine"),
  phasePill: document.querySelector("#phasePill"),
  actionBannerTitle: document.querySelector("#actionBannerTitle"),
  actionBannerMeta: document.querySelector("#actionBannerMeta"),
  duelStage: document.querySelector("#duelStage"),
  stageCrest: null,
  selfBoard: document.querySelector("#selfBoard"),
  opponentBoard: document.querySelector("#opponentBoard"),
  handPanel: document.querySelector(".hand-panel"),
  handGrid: document.querySelector("#handGrid"),
  logList: document.querySelector("#logList"),
  battleFxLayer: document.querySelector("#battleFxLayer"),
  soundToggleButton: document.querySelector("#soundToggleButton"),
  leaveButton: document.querySelector("#leaveButton"),
  endTurnButton: document.querySelector("#endTurnButton"),
  playerBoardTemplate: document.querySelector("#playerBoardTemplate"),
  cardTemplate: document.querySelector("#cardTemplate"),
  toastContainer: document.querySelector("#toastContainer"),
  cardTooltip: null,
  lobbyRoomsList: document.querySelector("#lobbyRoomsList"),
  lobbyRefreshBtn: document.querySelector("#lobbyRefreshBtn")
};

// Dark particle background system
function initParticleCanvas() {
  const canvas = document.getElementById('particleCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const PARTICLE_COUNT = 50;
  const PARTICLE_COLORS = [
    'rgba(139, 20, 20, 0.6)',   // dark red
    'rgba(100, 20, 120, 0.5)',   // dark purple
    'rgba(180, 140, 40, 0.5)',   // gold
    'rgba(160, 30, 30, 0.4)',    // crimson
    'rgba(80, 15, 100, 0.45)',   // deep violet
    'rgba(200, 170, 60, 0.4)'    // bright gold
  ];

  const particles = [];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      radius: Math.random() * 2.5 + 0.8,
      speedY: -(Math.random() * 0.3 + 0.1),
      speedX: (Math.random() - 0.5) * 0.2,
      opacity: Math.random() * 0.5 + 0.2,
      color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
      glowRadius: Math.random() * 6 + 3,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: Math.random() * 0.01 + 0.005
    });
  }

  let animFrameId = null;

  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    particles.forEach(p => {
      p.phase += p.phaseSpeed;
      const flickerOpacity = p.opacity + Math.sin(p.phase) * 0.15;

      p.x += p.speedX + Math.sin(p.phase * 0.7) * 0.05;
      p.y += p.speedY;

      if (p.y < -10) {
        p.y = canvas.height + 10;
        p.x = Math.random() * canvas.width;
      }
      if (p.x < -10) p.x = canvas.width + 10;
      if (p.x > canvas.width + 10) p.x = -10;

      // Glow effect
      const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.glowRadius);
      gradient.addColorStop(0, p.color.replace(/[\d.]+\)$/, `${Math.max(0, flickerOpacity).toFixed(2)})`));
      gradient.addColorStop(1, p.color.replace(/[\d.]+\)$/, '0)'));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.glowRadius, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();

      // Core dot
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = p.color.replace(/[\d.]+\)$/, `${Math.max(0, flickerOpacity + 0.2).toFixed(2)})`);
      ctx.fill();
    });

    animFrameId = requestAnimationFrame(animate);
  }

  animate();

  // Cleanup on page hide to save resources
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (animFrameId) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
      }
    } else {
      if (!animFrameId) {
        animate();
      }
    }
  });
}

// Rarity system for cards
const rarityByCost = [
  { maxCost: 0, label: "普通", color: "#8a8a8a" },   // common - grey
  { maxCost: 1, label: "精良", color: "#4caf50" },   // fine - green
  { maxCost: 2, label: "稀有", color: "#2196f3" },   // rare - blue
  { maxCost: 3, label: "史诗", color: "#9c27b0" },   // epic - purple
  { maxCost: 4, label: "传说", color: "#ff9800" },   // legendary - orange
  { maxCost: Infinity, label: "神话", color: "#f44336" } // mythic - red
];

function getCardRarity(cost) {
  const c = typeof cost === "number" ? cost : 0;
  return rarityByCost.find(r => c <= r.maxCost) || rarityByCost[0];
}

// Type icon mapping
const typeIconMap = {
  attack: "\u2694",
  spell: "\u2726",
  skill: "\u25C8"
};

function getTypeIcon(kind) {
  return typeIconMap[kind] || "\u2726";
}

// Health bar color based on health value
function getHealthBarColor(health) {
  if (health < 10) return "#8b1a1a";
  if (health <= 20) return "#d4760a";
  return "#2e7d32";
}

const phaseText = {
  waiting: "WAITING",
  active: "LIVE MATCH",
  finished: "MATCH END"
};

const statusNames = {
  poison: "中毒",
  regen: "再生",
  thorns: "反刺",
  empower: "充能",
  vulnerable: "易伤",
  ward: "法盾",
  bleed: "流血",
  frenzy: "狂热"
};

const cardMotifs = {
  emberbolt: { mark: "✦", motif: "ember" },
  prismguard: { mark: "◈", motif: "ward" },
  overclock: { mark: "☄", motif: "gear" },
  siphon: { mark: "☽", motif: "siphon" },
  venom: { mark: "✶", motif: "venom" },
  renewal: { mark: "❈", motif: "bloom" },
  nulllance: { mark: "✢", motif: "lance" },
  bulwark: { mark: "⬢", motif: "bulwark" },
  shieldsmash: { mark: "✥", motif: "smash" },
  eclipse: { mark: "☾", motif: "eclipse" },
  meteor: { mark: "✺", motif: "meteor" },
  witchfire: { mark: "✴", motif: "witchfire" },
  soulveil: { mark: "⬡", motif: "veil" },
  sanctuary: { mark: "❂", motif: "sanctuary" },
  gravehook: { mark: "☗", motif: "gravehook" },
  voidfeast: { mark: "☉", motif: "voidfeast" },
  plagueburst: { mark: "✹", motif: "plagueburst" },
  duskblade: { mark: "✦", motif: "duskblade" },
  starfall: { mark: "✸", motif: "starfall" },
  ironmaiden: { mark: "⬣", motif: "ironmaiden" },
  warchant: { mark: "⚑", motif: "battlecry" },
  execution: { mark: "✦", motif: "execution" },
  razorwaltz: { mark: "✣", motif: "razorwaltz" },
  bloodhunt: { mark: "☗", motif: "bloodhunt" },
  mindfracture: { mark: "✧", motif: "mindfracture" },
  manadrain: { mark: "☽", motif: "manadrain" },
  vengeance: { mark: "⬢", motif: "vengeance" },
  arcaneresonance: { mark: "⌬", motif: "arcaneresonance" },
  bloodrite: { mark: "✣", motif: "bloodrite" },
  deathmark: { mark: "☠", motif: "deathmark" },
  ironwill: { mark: "❂", motif: "ironwill" },
  abyssalblast: { mark: "✸", motif: "abyssalblast" },
  // 新增特色卡牌
  phantomstrike: { mark: "⚡", motif: "phantomstrike" },
  lifedrain: { mark: "♥", motif: "lifedrain" },
  thornfield: { mark: "❋", motif: "thornfield" },
  // 牌堆操控
  deepdraw: { mark: "⟐", motif: "spell" },
  stacktop: { mark: "⟑", motif: "spell" },
  recycle: { mark: "⟲", motif: "spell" },
  mill: { mark: "⟳", motif: "spell" }
};

function normalizePlayer(player) {
  return {
    ...player,
    health: typeof player.health === "number" ? player.health : 30,
    armor: typeof player.armor === "number" ? player.armor : 0,
    mana: typeof player.mana === "number" ? player.mana : 0,
    maxMana: typeof player.maxMana === "number" ? player.maxMana : 0,
    statuses: Array.isArray(player.statuses) ? player.statuses : [],
    hand: Array.isArray(player.hand)
      ? player.hand.map((card) => ({
          ...card,
          playable: typeof card.playable === "boolean" ? card.playable : false,
          cost: typeof card.cost === "number" ? card.cost : 0,
          kind: typeof card.kind === "string" ? card.kind : "spell"
        }))
      : []
  };
}

function normalizeSnapshot(snapshot) {
  if (!snapshot) {
    return null;
  }

  return {
    ...snapshot,
    lastAction: snapshot.lastAction || null,
    actions: {
      canEndTurn: Boolean(snapshot.actions?.canEndTurn)
    },
    players: Array.isArray(snapshot.players) ? snapshot.players.map(normalizePlayer) : []
  };
}

function setStatus(message, isError = false) {
  elements.statusLine.textContent = message;
  elements.statusLine.style.color = isError ? "var(--danger)" : "";
}

function showToast(message, type = "info", duration = 3000) {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  elements.toastContainer.appendChild(toast);

  if (type === "error") {
    playUiSound("error");
  } else if (type === "success") {
    playUiSound("success");
  }

  setTimeout(() => {
    toast.style.animation = "toast-slide 320ms var(--ease-in) reverse both";
    setTimeout(() => toast.remove(), 320);
  }, duration);
}

function createCardTooltip() {
  if (elements.cardTooltip) {
    return elements.cardTooltip;
  }

  const tooltip = document.createElement("div");
  tooltip.className = "card-tooltip";
  tooltip.innerHTML = `
    <div class="card-tooltip-title"></div>
    <div class="card-tooltip-meta"></div>
    <div class="card-tooltip-desc"></div>
    <div class="card-tooltip-status"></div>
  `;
  document.body.appendChild(tooltip);
  elements.cardTooltip = tooltip;
  return tooltip;
}

function showCardTooltip(cardElement, card) {
  const tooltip = createCardTooltip();
  const titleEl = tooltip.querySelector(".card-tooltip-title");
  const metaEl = tooltip.querySelector(".card-tooltip-meta");
  const descEl = tooltip.querySelector(".card-tooltip-desc");
  const statusEl = tooltip.querySelector(".card-tooltip-status");

  titleEl.textContent = card.name;
  metaEl.innerHTML = `<span>${card.kind}</span><span>${card.cost} 费</span>`;
  descEl.textContent = card.description;
  statusEl.textContent = card.playable ? "✓ 可施放" : `✗ 需要 ${card.cost} 点法力`;

  const rect = cardElement.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();

  let left = rect.left + rect.width / 2 - tooltipRect.width / 2;
  let top = rect.top - tooltipRect.height - 12;

  if (left < 10) left = 10;
  if (left + tooltipRect.width > window.innerWidth - 10) {
    left = window.innerWidth - tooltipRect.width - 10;
  }
  if (top < 10) {
    top = rect.bottom + 12;
  }

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;

  requestAnimationFrame(() => {
    tooltip.classList.add("visible");
  });
}

function hideCardTooltip() {
  if (elements.cardTooltip) {
    elements.cardTooltip.classList.remove("visible");
  }
}

function updateSoundToggleButton() {
  if (!elements.soundToggleButton) {
    return;
  }

  elements.soundToggleButton.textContent = state.soundEnabled ? "音效 开" : "音效 关";
  elements.soundToggleButton.classList.toggle("active", state.soundEnabled);
}

async function ensureAudioContext() {
  if (!state.soundEnabled || typeof window.AudioContext === "undefined") {
    return null;
  }

  if (!state.audioContext) {
    state.audioContext = new window.AudioContext();
  }

  if (state.audioContext.state === "suspended") {
    try {
      await state.audioContext.resume();
    } catch (error) {
      return null;
    }
  }

  return state.audioContext;
}

function playEnvelope(ctx, {
  frequency = 440,
  type = "sine",
  start = 0,
  duration = 0.18,
  gain = 0.04,
  attack = 0.01,
  release = 0.14,
  detune = 0,
  endFrequency = null
}) {
  const oscillator = ctx.createOscillator();
  const gainNode = ctx.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.detune.setValueAtTime(detune, start);
  if (typeof endFrequency === "number") {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
  }

  gainNode.gain.setValueAtTime(0.0001, start);
  gainNode.gain.exponentialRampToValueAtTime(gain, start + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(attack + 0.01, release));

  oscillator.connect(gainNode);
  gainNode.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

function playNoiseBurst(ctx, { start = 0, duration = 0.12, gain = 0.018, lowpass = 1200 } = {}) {
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * duration)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index += 1) {
    data[index] = (Math.random() * 2 - 1) * (1 - index / data.length);
  }

  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gainNode = ctx.createGain();
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(lowpass, start);
  gainNode.gain.setValueAtTime(gain, start);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  source.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(ctx.destination);
  source.start(start);
}

async function playUiSound(kind) {
  const ctx = await ensureAudioContext();
  if (!ctx) {
    return;
  }

  const start = ctx.currentTime + 0.01;
  if (kind === "success") {
    playEnvelope(ctx, { start, frequency: 520, endFrequency: 780, duration: 0.16, gain: 0.03, type: "triangle" });
    playEnvelope(ctx, { start: start + 0.06, frequency: 780, endFrequency: 1040, duration: 0.18, gain: 0.022, type: "sine" });
    return;
  }
  if (kind === "error") {
    playEnvelope(ctx, { start, frequency: 260, endFrequency: 180, duration: 0.22, gain: 0.035, type: "sawtooth" });
    playNoiseBurst(ctx, { start, duration: 0.08, gain: 0.008, lowpass: 900 });
    return;
  }
  if (kind === "toggle") {
    playEnvelope(ctx, { start, frequency: 480, endFrequency: 640, duration: 0.1, gain: 0.018, type: "triangle" });
  }
}

async function playBattleSound(snapshot) {
  if (!snapshot?.lastAction || snapshot.lastAction.id === state.lastSoundActionId) {
    return;
  }

  const ctx = await ensureAudioContext();
  if (!ctx) {
    return;
  }

  state.lastSoundActionId = snapshot.lastAction.id;
  const tags = Array.isArray(snapshot.lastAction.tags) ? snapshot.lastAction.tags : [];
  const start = ctx.currentTime + 0.01;

  if (tags.includes("victory")) {
    // Epic victory fanfare
    playEnvelope(ctx, { start, frequency: 392, endFrequency: 784, duration: 0.35, gain: 0.05, type: "triangle" });
    playEnvelope(ctx, { start: start + 0.12, frequency: 523, endFrequency: 1046, duration: 0.4, gain: 0.04, type: "sine" });
    playEnvelope(ctx, { start: start + 0.25, frequency: 659, endFrequency: 1318, duration: 0.5, gain: 0.035, type: "sine" });
    playEnvelope(ctx, { start: start + 0.4, frequency: 784, endFrequency: 1568, duration: 0.6, gain: 0.03, type: "triangle" });
    return;
  }

  if (tags.includes("turn")) {
    // Turn start - deep gong
    playEnvelope(ctx, { start, frequency: 180, endFrequency: 120, duration: 0.3, gain: 0.04, type: "sine" });
    playEnvelope(ctx, { start: start + 0.08, frequency: 360, endFrequency: 280, duration: 0.25, gain: 0.03, type: "triangle" });
    playEnvelope(ctx, { start: start + 0.15, frequency: 520, endFrequency: 440, duration: 0.2, gain: 0.02, type: "sine" });
    return;
  }

  if (tags.includes("damage") || tags.includes("bleed") || tags.includes("poison")) {
    // Heavy impact hit
    playEnvelope(ctx, { start, frequency: 150, endFrequency: 60, duration: 0.25, gain: 0.06, type: "sawtooth" });
    playNoiseBurst(ctx, { start, duration: 0.12, gain: 0.025, lowpass: 2000 });
    playEnvelope(ctx, { start: start + 0.03, frequency: 80, endFrequency: 40, duration: 0.2, gain: 0.04, type: "square" });
    // Impact echo
    playEnvelope(ctx, { start: start + 0.08, frequency: 200, endFrequency: 80, duration: 0.15, gain: 0.02, type: "sine" });
  }

  if (tags.includes("heal") || tags.includes("regen")) {
    // Satisfying heal chime
    playEnvelope(ctx, { start: start + 0.02, frequency: 520, endFrequency: 780, duration: 0.2, gain: 0.035, type: "sine" });
    playEnvelope(ctx, { start: start + 0.1, frequency: 660, endFrequency: 990, duration: 0.25, gain: 0.028, type: "sine" });
    playEnvelope(ctx, { start: start + 0.2, frequency: 780, endFrequency: 1180, duration: 0.3, gain: 0.02, type: "triangle" });
  }

  if (tags.includes("armor") || tags.includes("ward")) {
    // Metallic shield sound
    playEnvelope(ctx, { start: start + 0.03, frequency: 220, endFrequency: 340, duration: 0.15, gain: 0.03, type: "square" });
    playNoiseBurst(ctx, { start: start + 0.03, duration: 0.06, gain: 0.015, lowpass: 3000 });
    playEnvelope(ctx, { start: start + 0.08, frequency: 440, endFrequency: 320, duration: 0.12, gain: 0.02, type: "triangle" });
  }

  if (tags.includes("empower") || tags.includes("frenzy")) {
    // Power-up rising tone
    playEnvelope(ctx, { start: start + 0.04, frequency: 440, endFrequency: 880, duration: 0.2, gain: 0.025, type: "triangle" });
    playEnvelope(ctx, { start: start + 0.12, frequency: 660, endFrequency: 1100, duration: 0.18, gain: 0.02, type: "sine" });
  }
}

function animateNumericText(element, nextValue, options = {}) {
  if (!element) {
    return;
  }

  const {
    duration = 320,
    formatter = (value) => String(Math.round(value))
  } = options;

  const key = element.id || element.dataset.animKey || Math.random().toString(36).slice(2);
  const previousAnimation = state.statAnimations.get(key);
  if (previousAnimation) {
    cancelAnimationFrame(previousAnimation.frameId);
  }

  const currentText = element.textContent || "0";
  const currentNumber = Number.parseFloat(currentText);
  if (!Number.isFinite(currentNumber) || !Number.isFinite(nextValue)) {
    element.textContent = formatter(nextValue);
    return;
  }

  if (currentNumber === nextValue) {
    element.textContent = formatter(nextValue);
    return;
  }

  const startedAt = performance.now();
  const tick = (now) => {
    const progress = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    const value = currentNumber + (nextValue - currentNumber) * eased;
    element.textContent = formatter(value);

    if (progress < 1) {
      const frameId = requestAnimationFrame(tick);
      state.statAnimations.set(key, { frameId });
    } else {
      element.textContent = formatter(nextValue);
      state.statAnimations.delete(key);
    }
  };

  const frameId = requestAnimationFrame(tick);
  state.statAnimations.set(key, { frameId });
}

function animateManaText(element, mana, maxMana) {
  if (!element) {
    return;
  }

  const current = element.textContent || "0/0";
  const [currentManaRaw, currentMaxRaw] = current.split("/");
  const currentMana = Number.parseInt(currentManaRaw, 10);
  const currentMax = Number.parseInt(currentMaxRaw, 10);

  if (!Number.isFinite(currentMana) || !Number.isFinite(currentMax)) {
    element.textContent = `${mana}/${maxMana}`;
    return;
  }

  const key = `${element.id || "mana"}:compound`;
  const previousAnimation = state.statAnimations.get(key);
  if (previousAnimation) {
    cancelAnimationFrame(previousAnimation.frameId);
  }

  const startedAt = performance.now();
  const duration = 320;
  const tick = (now) => {
    const progress = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    const manaValue = currentMana + (mana - currentMana) * eased;
    const maxValue = currentMax + (maxMana - currentMax) * eased;
    element.textContent = `${Math.round(manaValue)}/${Math.round(maxValue)}`;

    if (progress < 1) {
      const frameId = requestAnimationFrame(tick);
      state.statAnimations.set(key, { frameId });
    } else {
      element.textContent = `${mana}/${maxMana}`;
      state.statAnimations.delete(key);
    }
  };

  const frameId = requestAnimationFrame(tick);
  state.statAnimations.set(key, { frameId });
}

function pulseText(element, className, duration = 420) {
  if (!element) {
    return;
  }
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
  setTimeout(() => {
    element.classList.remove(className);
  }, duration);
}

function setButtonLoading(button, loading) {
  if (!button) {
    return;
  }
  if (loading) {
    button.classList.add("loading");
    button.disabled = true;
  } else {
    button.classList.remove("loading");
    button.disabled = false;
  }
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "请求失败。");
  }
  return payload;
}

function saveSession() {
  sessionStorage.setItem(storageKey, JSON.stringify({
    roomCode: state.roomCode,
    playerId: state.playerId
  }));
}

function clearSession() {
  sessionStorage.removeItem(storageKey);
}

function closeEvents() {
  if (state.eventSource) {
    state.eventSource.close();
    state.eventSource = null;
  }
}

function leaveRoom() {
  closeEvents();
  state.roomCode = "";
  state.playerId = "";
  state.snapshot = null;
  state.lastAnimatedActionId = null;
  state.cardEventListeners.clear();
  state.renderedLogIds = new Set();
  state.pendingCastOrigin = null;
  state.lastSoundActionId = null;
  elements.battleFxLayer?.replaceChildren();
  clearSession();
  render();
  setStatus("已退出房间。");
}

function connectEvents() {
  closeEvents();
  if (!state.roomCode || !state.playerId) {
    return;
  }

  const source = new EventSource(`/api/events?roomCode=${encodeURIComponent(state.roomCode)}&playerId=${encodeURIComponent(state.playerId)}`);

  let renderTimeout = null;
  source.addEventListener("state", (event) => {
    const previous = state.snapshot;
    state.snapshot = normalizeSnapshot(JSON.parse(event.data));

    if (renderTimeout) {
      clearTimeout(renderTimeout);
    }

    renderTimeout = setTimeout(() => {
      render();
      animateDelta(previous, state.snapshot);
      renderTimeout = null;
    }, 16);
  });

  source.onerror = () => {
    setStatus("连接中断，正在自动重连……", true);
  };

  state.eventSource = source;
}

function getSelf(snapshot) {
  return snapshot?.players.find((player) => player.isSelf) || null;
}

function getOpponent(snapshot) {
  return snapshot?.players.find((player) => !player.isSelf) || null;
}

function getActionTone(snapshot) {
  const tags = Array.isArray(snapshot?.lastAction?.tags) ? snapshot.lastAction.tags : [];

  if (tags.includes("damage") || tags.includes("poison") || tags.includes("vulnerable") || tags.includes("bleed")) {
    return "damage";
  }
  if (tags.includes("heal") || tags.includes("regen")) {
    return "heal";
  }
  if (tags.includes("armor") || tags.includes("ward")) {
    return "guard";
  }
  if (tags.includes("empower") || tags.includes("frenzy") || tags.includes("turn")) {
    return "arcane";
  }
  return "neutral";
}

function getActionGlyph(snapshot) {
  const tags = Array.isArray(snapshot?.lastAction?.tags) ? snapshot.lastAction.tags : [];

  if (tags.includes("damage")) {
    return "✦";
  }
  if (tags.includes("poison") || tags.includes("vulnerable")) {
    return "✶";
  }
  if (tags.includes("heal") || tags.includes("regen")) {
    return "❈";
  }
  if (tags.includes("armor") || tags.includes("ward")) {
    return "◈";
  }
  if (tags.includes("empower")) {
    return "✧";
  }
  return "✦";
}

function inferToneFromText(text = "") {
  if (!text) {
    return "neutral";
  }

  if (/(伤害|中毒|易伤|击碎|失去|流血)/.test(text)) {
    return "damage";
  }
  if (/(恢复|再生|治疗|净化)/.test(text)) {
    return "heal";
  }
  if (/(护甲|法盾|反刺)/.test(text)) {
    return "guard";
  }
  if (/(回合|摸了|抽取|充能|狂热|法力|加入了房间|创建了房间)/.test(text)) {
    return "arcane";
  }
  return "neutral";
}

function getToneLabel(tone) {
  switch (tone) {
    case "damage":
      return "创伤";
    case "heal":
      return "恢复";
    case "guard":
      return "护御";
    case "arcane":
      return "流转";
    default:
      return "战报";
  }
}

function applyActionTone(snapshot) {
  const tone = getActionTone(snapshot);
  elements.duelStage.dataset.tone = tone;
  elements.battleDock.dataset.tone = tone;
}

function getStatusMap(player) {
  return new Map((player?.statuses || []).map((status) => [status.key, status.value]));
}

function getStatusDeltaLabel(key, value) {
  const name = statusNames[key] || key;
  return `${name} ${value > 0 ? `+${value}` : value}`;
}

function statusChip(status) {
  const chip = document.createElement("div");
  chip.className = `status-chip ${status.key}`;
  chip.textContent = `${statusNames[status.key] || status.key} ${status.value}`;
  return chip;
}

function createManaTrack(player) {
  const container = document.createDocumentFragment();
  for (let index = 0; index < 8; index += 1) {
    const orb = document.createElement("div");
    orb.className = "mana-orb";
    orb.dataset.effectKey = `${player.id || player.name || "player"}-mana-${index}`;
    orb.style.setProperty("--orb-index", String(index));
    if (index >= player.maxMana) {
      orb.classList.add("locked");
    } else if (index < player.mana) {
      orb.classList.add("available");
    } else {
      orb.classList.add("spent");
    }
    container.appendChild(orb);
  }
  return container;
}

function createBoard(player, snapshot) {
  const fragment = elements.playerBoardTemplate.content.cloneNode(true);
  fragment.querySelector(".board-label").textContent = player.isSelf ? "你的英雄" : "对手";
  fragment.querySelector(".board-name").textContent = player.name;
  fragment.querySelector(".health-value").textContent = player.health;
  fragment.querySelector(".armor-value").textContent = player.armor;
  fragment.querySelector(".mana-value").textContent = `${player.mana}/${player.maxMana}`;
  fragment.querySelector(".deck-value").textContent = `${player.deckCount} / ${player.handCount}`;
  fragment.querySelector(".turn-indicator").textContent =
    snapshot.currentTurnPlayerId === player.id ? "当前行动方" : "等待行动";

  if (player.connected) {
    fragment.querySelector(".connect-indicator").classList.add("online");
  }

  const manaTrack = fragment.querySelector(".mana-track");
  manaTrack.appendChild(createManaTrack(player));

  const statusList = fragment.querySelector(".status-list");
  if (player.statuses.length > 0) {
    player.statuses.forEach((status) => {
      statusList.appendChild(statusChip(status));
    });
  } else {
    const neutral = document.createElement("div");
    neutral.className = "status-chip";
    neutral.textContent = "无持续状态";
    statusList.appendChild(neutral);
  }

  // Gothic health bar and armor bar updates
  const healthBarFill = fragment.querySelector(".gothic-health-bar-fill");
  if (healthBarFill) {
    const healthPercent = Math.max(0, Math.min(100, (player.health / 30) * 100));
    healthBarFill.style.width = `${healthPercent}%`;
    healthBarFill.style.backgroundColor = getHealthBarColor(player.health);
  }

  const armorBarFill = fragment.querySelector(".gothic-armor-bar-fill");
  if (armorBarFill) {
    const armorPercent = Math.max(0, Math.min(100, (player.armor / 30) * 100));
    armorBarFill.style.width = `${armorPercent}%`;
    armorBarFill.style.background = "linear-gradient(90deg, #b8860b, #ffd700, #daa520)";
  }

  return fragment;
}

// === SCREEN SHAKE SYSTEM ===
function screenShake(intensity = "medium") {
  const app = document.querySelector(".app") || document.querySelector(".gothic-app") || document.body;
  const cls = `screen-shake-${intensity}`;
  app.classList.remove("screen-shake-light", "screen-shake-medium", "screen-shake-heavy", "screen-shake-critical");
  void app.offsetWidth; // force reflow
  app.classList.add(cls);
  setTimeout(() => app.classList.remove(cls), 700);
}

// === SCREEN FLASH SYSTEM ===
function screenFlash(type = "damage") {
  const existing = document.querySelector(".screen-flash");
  if (existing) existing.remove();
  const flash = document.createElement("div");
  flash.className = `screen-flash ${type}-flash`;
  document.body.appendChild(flash);
  setTimeout(() => flash.remove(), 500);
}

function spawnImpact(boardElement, text, type) {
  const layer = boardElement.querySelector(".impact-layer");
  if (!layer) {
    return;
  }

  const impact = document.createElement("div");
  impact.className = `impact-value ${type}`;
  impact.textContent = text;
  layer.appendChild(impact);

  setTimeout(() => {
    impact.remove();
  }, 1100);
}

function updateBoardBars(boardElement, player) {
  if (!boardElement || !player) return;

  const healthBarFill = boardElement.querySelector(".gothic-health-bar-fill");
  if (healthBarFill) {
    const healthPercent = Math.max(0, Math.min(100, (player.health / 30) * 100));
    healthBarFill.style.width = `${healthPercent}%`;
    healthBarFill.style.backgroundColor = getHealthBarColor(player.health);
    // Low health visual effects
    healthBarFill.classList.toggle("low-health", player.health > 0 && player.health <= 10);
    healthBarFill.classList.toggle("critical-health", player.health > 0 && player.health <= 5);
  }

  const armorBarFill = boardElement.querySelector(".gothic-armor-bar-fill");
  if (armorBarFill) {
    const armorPercent = Math.max(0, Math.min(100, (player.armor / 30) * 100));
    armorBarFill.style.width = `${armorPercent}%`;
    armorBarFill.style.background = "linear-gradient(90deg, #b8860b, #ffd700, #daa520)";
  }
}

function renderBoards(snapshot) {
  const self = getSelf(snapshot);
  const opponent = getOpponent(snapshot);

  elements.selfBoard.innerHTML = "";
  elements.opponentBoard.innerHTML = "";

  if (self) {
    elements.selfBoard.appendChild(createBoard(self, snapshot));
    elements.selfBoard.classList.toggle("active-turn", snapshot.currentTurnPlayerId === self.id);
    updateBoardBars(elements.selfBoard, self);
  } else {
    elements.selfBoard.classList.remove("active-turn");
  }

  if (opponent) {
    elements.opponentBoard.appendChild(createBoard(opponent, snapshot));
    elements.opponentBoard.classList.toggle("active-turn", snapshot.currentTurnPlayerId === opponent.id);
    updateBoardBars(elements.opponentBoard, opponent);
  } else {
    elements.opponentBoard.classList.remove("active-turn");
    elements.opponentBoard.innerHTML = '<div class="empty-state">等待第二位玩家加入。</div>';
  }
}

async function playCard(cardUid) {
  void ensureAudioContext();
  const cardButton = document.querySelector(`[data-card-uid="${cardUid}"]`);

  if (cardButton && cardButton.disabled) {
    cardButton.classList.add("card-invalid-shake");
    const self = getSelf(state.snapshot);
    const card = self?.hand.find(c => c.uid === cardUid);
    if (card) {
      showToast(`法力不足：需要 ${card.cost} 点法力`, "error");
    } else {
      showToast("无法出牌", "error");
    }
    setTimeout(() => {
      cardButton.classList.remove("card-invalid-shake");
    }, 500);
    return;
  }

  if (cardButton) {
    cardButton.classList.add("card-playing");
    setButtonLoading(cardButton, true);
    const rect = cardButton.getBoundingClientRect();
    state.pendingCastOrigin = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      time: performance.now()
    };
    spawnCardGhost(cardButton);
  }

  try {
    await api("/api/action", {
      method: "POST",
      body: JSON.stringify({
        roomCode: state.roomCode,
        playerId: state.playerId,
        type: "play",
        cardUid
      })
    });
  } catch (error) {
    setStatus(error.message, true);
    showToast(error.message, "error");
  } finally {
    if (cardButton) {
      setButtonLoading(cardButton, false);
      setTimeout(() => {
        cardButton.classList.remove("card-playing");
      }, 420);
    }
  }
}

async function endTurn() {
  void ensureAudioContext();
  setButtonLoading(elements.endTurnButton, true);

  try {
    await api("/api/action", {
      method: "POST",
      body: JSON.stringify({
        roomCode: state.roomCode,
        playerId: state.playerId,
        type: "end"
      })
    });
  } catch (error) {
    setStatus(error.message, true);
    showToast(error.message, "error");
  } finally {
    setButtonLoading(elements.endTurnButton, false);
  }
}

function renderHand(snapshot) {
  const self = getSelf(snapshot);

  elements.endTurnButton.classList.toggle("hidden", !snapshot.actions.canEndTurn);
  elements.endTurnButton.disabled = !snapshot.actions.canEndTurn;

  if (!self || self.hand.length === 0) {
    const canEndTurn = snapshot.actions.canEndTurn;
    elements.endTurnButton.classList.toggle("urgent-ready", canEndTurn);
    elements.handGrid.innerHTML = `<div class="empty-state">${
      canEndTurn ? "你已没有手牌可打，可以直接结束回合。" : "等待下一轮补牌。"
    }</div>`;
    state.cardEventListeners.clear();
    return;
  }

  const hasPlayableCard = self.hand.some((card) => card.playable);
  elements.endTurnButton.classList.toggle("urgent-ready", snapshot.actions.canEndTurn && !hasPlayableCard);
  if (snapshot.actions.canEndTurn && !hasPlayableCard) {
    setStatus("这回合法力不够出牌，点\"结束回合\"交给对手。", true);
  }

  const currentCardUids = new Set(self.hand.map(card => card.uid));
  const existingCards = Array.from(elements.handGrid.querySelectorAll(".card"));
  const centerIndex = (self.hand.length - 1) / 2;

  elements.handGrid.style.setProperty("--hand-count", String(self.hand.length));

  existingCards.forEach(cardElement => {
    const uid = cardElement.dataset.cardUid;
    if (!currentCardUids.has(uid)) {
      const listeners = state.cardEventListeners.get(uid);
      if (listeners) {
        cardElement.removeEventListener("click", listeners.clickHandler);
        cardElement.removeEventListener("mouseenter", listeners.mouseEnterHandler);
        cardElement.removeEventListener("mouseleave", listeners.mouseLeaveHandler);
        state.cardEventListeners.delete(uid);
      }
      cardElement.remove();
    }
  });

  const fragment = document.createDocumentFragment();

  self.hand.forEach((card, index) => {
    let button = elements.handGrid.querySelector(`[data-card-uid="${card.uid}"]`);
    const motif = cardMotifs[card.id] || { mark: "✦", motif: card.kind };
    const rarity = getCardRarity(card.cost);
    const typeIcon = getTypeIcon(card.kind);

    if (!button) {
      const templateFragment = elements.cardTemplate.content.cloneNode(true);
      button = templateFragment.querySelector(".card");
      button.dataset.kind = card.kind;
      button.dataset.cardUid = card.uid;
      button.classList.add("card-entering");

      const clickHandler = () => playCard(card.uid);
      button.addEventListener("click", clickHandler, { passive: true });

      const mouseEnterHandler = () => showCardTooltip(button, card);
      const mouseLeaveHandler = () => hideCardTooltip();
      button.addEventListener("mouseenter", mouseEnterHandler);
      button.addEventListener("mouseleave", mouseLeaveHandler);

      state.cardEventListeners.set(card.uid, { clickHandler, mouseEnterHandler, mouseLeaveHandler });

      button.style.setProperty("--card-index", String(index));
      button.style.setProperty("--fan-offset", String(index - centerIndex));
      button.style.setProperty("--fan-abs", String(Math.abs(index - centerIndex)));
      button.style.zIndex = String(index + 1);
      button.dataset.cardId = card.id || "";
      button.dataset.motif = motif.motif;
      button.querySelector(".card-cost").textContent = `${card.cost} 费`;
      button.querySelector(".card-type").textContent = card.kind;
      button.querySelector(".card-name").textContent = card.name;
      button.querySelector(".card-description").textContent = card.description;
      button.querySelector(".card-state").textContent = card.playable ? "可施放" : `需要 ${card.cost} 点法力`;
      button.querySelector(".card-glyph-mark").textContent = motif.mark;
      button.disabled = !card.playable;
      button.classList.toggle("playable", card.playable);

      // Gothic rarity enhancements
      const rarityLabel = button.querySelector(".rarity-label");
      if (rarityLabel) {
        rarityLabel.textContent = rarity.label;
      }

      const rarityGem = button.querySelector(".rarity-gem");
      if (rarityGem) {
        rarityGem.style.setProperty("--rarity-color", rarity.color);
        rarityGem.style.setProperty("--rarity-glow-color", rarity.color + "66");
        rarityGem.style.background = rarity.color;
        rarityGem.style.boxShadow = `0 0 6px ${rarity.color}`;
      }

      const rarityGlow = button.querySelector(".rarity-glow");
      if (rarityGlow) {
        rarityGlow.style.background = `radial-gradient(circle, ${rarity.color}33, transparent)`;
      }

      const rarityLabelEl = button.querySelector(".rarity-label");
      if (rarityLabelEl) {
        rarityLabelEl.style.color = rarity.color;
      }

      const typeIconSymbol = button.querySelector(".type-icon-symbol");
      if (typeIconSymbol) {
        typeIconSymbol.textContent = typeIcon;
      }

      fragment.appendChild(templateFragment);

      requestAnimationFrame(() => {
        const addedButton = elements.handGrid.querySelector(`[data-card-uid="${card.uid}"]`);
        if (addedButton) {
          requestAnimationFrame(() => {
            addedButton.classList.remove("card-entering");
          });
        }
      });
    } else {
      button.style.setProperty("--card-index", String(index));
      button.style.setProperty("--fan-offset", String(index - centerIndex));
      button.style.setProperty("--fan-abs", String(Math.abs(index - centerIndex)));
      button.style.zIndex = String(index + 1);
      button.dataset.cardId = card.id || "";
      button.dataset.motif = motif.motif;

      const costEl = button.querySelector(".card-cost");
      const typeEl = button.querySelector(".card-type");
      const nameEl = button.querySelector(".card-name");
      const descEl = button.querySelector(".card-description");
      const stateEl = button.querySelector(".card-state");
      const glyphEl = button.querySelector(".card-glyph-mark");

      if (costEl.textContent !== `${card.cost} 费`) costEl.textContent = `${card.cost} 费`;
      if (typeEl.textContent !== card.kind) typeEl.textContent = card.kind;
      if (nameEl.textContent !== card.name) nameEl.textContent = card.name;
      if (descEl.textContent !== card.description) descEl.textContent = card.description;
      const stateText = card.playable ? "可施放" : `需要 ${card.cost} 点法力`;
      if (stateEl.textContent !== stateText) stateEl.textContent = stateText;
      if (glyphEl.textContent !== motif.mark) glyphEl.textContent = motif.mark;

      button.disabled = !card.playable;
      button.classList.toggle("playable", card.playable);

      // Gothic rarity enhancements (update for existing cards)
      const rarityLabel = button.querySelector(".rarity-label");
      if (rarityLabel) {
        rarityLabel.textContent = rarity.label;
      }

      const rarityGem = button.querySelector(".rarity-gem");
      if (rarityGem) {
        rarityGem.style.color = rarity.color;
        rarityGem.style.textShadow = `0 0 6px ${rarity.color}`;
      }

      const typeIconSymbol = button.querySelector(".type-icon-symbol");
      if (typeIconSymbol) {
        typeIconSymbol.textContent = typeIcon;
      }
    }
  });

  if (fragment.hasChildNodes()) {
    elements.handGrid.appendChild(fragment);
  }
}

function renderLog(snapshot) {
  const previousIds = state.renderedLogIds;
  const shouldAnimateEntries = previousIds.size > 0;
  const nextIds = new Set(snapshot.log.map((entry) => entry.id));
  const fragment = document.createDocumentFragment();

  snapshot.log.forEach((entry, index) => {
    const tone = index === 0 && snapshot.lastAction
      ? getActionTone(snapshot)
      : inferToneFromText(entry.text);
    const item = document.createElement("div");
    item.className = `log-item tone-${tone}`;
    item.style.setProperty("--log-index", String(index));

    const head = document.createElement("div");
    head.className = "log-item-head";

    const badge = document.createElement("span");
    badge.className = `log-item-badge tone-${tone}`;
    badge.textContent = getToneLabel(tone);

    const line = document.createElement("p");
    line.className = "log-item-text";
    line.textContent = entry.text;

    head.appendChild(badge);
    item.append(head, line);

    if (shouldAnimateEntries && !previousIds.has(entry.id)) {
      item.classList.add("log-item-entering");
    }
    if (index === 0 && snapshot.lastAction) {
      item.classList.add("log-item-latest");
    }

    fragment.appendChild(item);
  });

  elements.logList.replaceChildren(fragment);
  state.renderedLogIds = nextIds;

  if (shouldAnimateEntries && snapshot.log[0] && !previousIds.has(snapshot.log[0].id)) {
    elements.logList.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function renderStage(snapshot) {
  const self = getSelf(snapshot);
  const winner = snapshot.players.find((player) => player.id === snapshot.winnerId);
  const lastAction = snapshot.lastAction;

  elements.phasePill.textContent = phaseText[snapshot.phase] || snapshot.phase.toUpperCase();
  elements.roomHeading.textContent = `房间 ${snapshot.roomCode}`;
  elements.roomCodeBadge.textContent = snapshot.roomCode;
  animateNumericText(elements.turnCounter, snapshot.turnNumber, {
    formatter: (value) => `TURN ${Math.round(value)}`,
    duration: 360
  });

  if (lastAction) {
    elements.actionBannerTitle.textContent = lastAction.cardName
      ? `${lastAction.actorName || "未知玩家"} 使用了 ${lastAction.cardName}`
      : lastAction.text;
    elements.actionBannerMeta.textContent = lastAction.text;
  } else if (snapshot.phase === "waiting") {
    elements.actionBannerTitle.textContent = "等待第二位玩家加入";
    elements.actionBannerMeta.textContent = "房主创建房间后，将房间码发给另一位玩家。";
  } else {
    elements.actionBannerTitle.textContent = "战局已同步";
    elements.actionBannerMeta.textContent = "等待下一次行动。";
  }

  if (snapshot.phase === "waiting") {
    elements.turnHint.textContent = "等待第二位玩家加入房间。";
  } else if (snapshot.phase === "active") {
    elements.turnHint.textContent = snapshot.isYourTurn
      ? `你的回合。当前法力 ${self ? `${self.mana}/${self.maxMana}` : "0/0"}。`
      : "对手正在规划本回合行动。";
  } else if (winner) {
    elements.turnHint.textContent = winner.isSelf ? "你赢了。" : `${winner.name} 获胜。`;
    if (winner.isSelf && !state.victoryShown) {
      state.victoryShown = true;
      setTimeout(() => showVictoryOverlay(), 300);
      screenShake("heavy");
    } else if (!winner.isSelf && !state.defeatShown) {
      state.defeatShown = true;
      setTimeout(() => showDefeatOverlay(), 300);
    }
  } else {
    elements.turnHint.textContent = "本局平局。";
  }

  applyActionTone(snapshot);
}

function renderBattleDock(snapshot) {
  const self = getSelf(snapshot);
  if (!self) {
    elements.battleDock.classList.add("hidden");
    return;
  }

  elements.battleDock.classList.remove("hidden");
  animateNumericText(elements.dockHealth, self.health);
  animateNumericText(elements.dockArmor, self.armor);
  animateManaText(elements.dockMana, self.mana, self.maxMana);
  animateNumericText(elements.dockHand, self.hand.length);
  elements.dockTurnState.textContent = snapshot.isYourTurn ? "你的回合" : "对手回合";
  elements.dockTurnState.classList.toggle("active", snapshot.isYourTurn);
  elements.endTurnButton.classList.toggle("turn-ready", snapshot.isYourTurn && snapshot.actions.canEndTurn);
  updateSoundToggleButton();
}

// === LOBBY ROOM LIST ===
let lobbyPollTimer = null;

async function fetchLobbyRooms() {
  try {
    const data = await api("/api/rooms");
    renderLobbyRooms(data.rooms || []);
  } catch {
    // silently fail
  }
}

function renderLobbyRooms(rooms) {
  if (!elements.lobbyRoomsList) return;

  if (rooms.length === 0) {
    elements.lobbyRoomsList.innerHTML = '<p class="lobby-rooms-empty">暂无等待中的房间，创建一个吧。</p>';
    return;
  }

  elements.lobbyRoomsList.innerHTML = rooms.map(room => {
    const ago = Math.floor((Date.now() - room.createdAt) / 1000);
    const timeStr = ago < 60 ? `${ago}秒前` : `${Math.floor(ago / 60)}分钟前`;
    return `
      <div class="lobby-room-item" data-room-code="${room.roomCode}">
        <div class="lobby-room-info">
          <span class="lobby-room-code">${room.roomCode}</span>
          <span class="lobby-room-host">${room.hostName} 的房间</span>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          <span class="lobby-room-meta"><span class="dot"></span>${timeStr}</span>
          <button class="lobby-room-join" data-room-code="${room.roomCode}">加入</button>
        </div>
      </div>
    `;
  }).join('');

  // Bind join buttons
  elements.lobbyRoomsList.querySelectorAll(".lobby-room-join").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const code = btn.dataset.roomCode;
      const nameInput = elements.joinForm.querySelector('input[name="name"]');
      if (nameInput && nameInput.value.trim()) {
        quickJoinRoom(code, nameInput.value.trim());
      } else {
        // Focus the name input in join form
        nameInput?.focus();
        elements.joinForm.querySelector('input[name="roomCode"]').value = code;
        showToast("请输入你的昵称后加入房间", "info");
      }
    });
  });

  // Also allow clicking the whole row
  elements.lobbyRoomsList.querySelectorAll(".lobby-room-item").forEach(item => {
    item.addEventListener("click", () => {
      const code = item.dataset.roomCode;
      const nameInput = elements.joinForm.querySelector('input[name="name"]');
      if (nameInput && nameInput.value.trim()) {
        quickJoinRoom(code, nameInput.value.trim());
      } else {
        nameInput?.focus();
        elements.joinForm.querySelector('input[name="roomCode"]').value = code;
      }
    });
  });
}

async function quickJoinRoom(roomCode, name) {
  try {
    setStatus("正在加入房间...");
    const response = await api("/api/rooms/join", {
      method: "POST",
      body: JSON.stringify({ name, roomCode })
    });
    state.roomCode = response.roomCode;
    state.playerId = response.playerId;
    state.snapshot = response.state;
    saveSession();
    connectEvents();
    render();
    setStatus("已加入房间，对局即将开始。");
  } catch (error) {
    setStatus(error.message, true);
    showToast(error.message, "error");
  }
}

function startLobbyPolling() {
  if (lobbyPollTimer) return;
  fetchLobbyRooms();
  lobbyPollTimer = setInterval(fetchLobbyRooms, 5000);
}

function stopLobbyPolling() {
  if (lobbyPollTimer) {
    clearInterval(lobbyPollTimer);
    lobbyPollTimer = null;
  }
}

// Bind refresh button
if (elements.lobbyRefreshBtn) {
  elements.lobbyRefreshBtn.addEventListener("click", () => {
    fetchLobbyRooms();
  });
}

function render() {
  const hasRoom = Boolean(state.roomCode && state.playerId && state.snapshot);
  document.body.classList.toggle("battle-active", hasRoom);
  elements.heroPanel.classList.toggle("battle-hidden", hasRoom);
  elements.lobbyPanel.classList.toggle("hidden", hasRoom);
  elements.gamePanel.classList.toggle("hidden", !hasRoom);

  if (hasRoom) {
    stopLobbyPolling();
    renderStage(state.snapshot);
    renderBoards(state.snapshot);
    renderHand(state.snapshot);
    renderBattleDock(state.snapshot);
    renderLog(state.snapshot);
  } else {
    elements.endTurnButton.classList.add("hidden");
    startLobbyPolling();
  }
}

function effectKey(element, className) {
  const baseKey = element.id || element.dataset.effectKey || element.dataset.animKey;
  if (baseKey) {
    return `${baseKey}:${className}`;
  }

  if (!element.dataset.effectKey) {
    element.dataset.effectKey = `fx-${Math.random().toString(36).slice(2)}`;
  }

  return `${element.dataset.effectKey}:${className}`;
}

function pulseClass(element, className, duration = 700) {
  const key = effectKey(element, className);
  const timer = state.effectTimers.get(key);
  if (timer) {
    clearTimeout(timer);
  }
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
  state.effectTimers.set(key, setTimeout(() => {
    element.classList.remove(className);
    state.effectTimers.delete(key);
  }, duration));
}

function animateBoardChange(element, previousPlayer, currentPlayer) {
  if (!previousPlayer || !currentPlayer) {
    return;
  }
  if (currentPlayer.health < previousPlayer.health) {
    pulseClass(element, "board-hit");
    pulseBoardResource(element, "health", "resource-drop");
    spawnImpact(element, `-${previousPlayer.health - currentPlayer.health}`, "damage");
    const dmg = previousPlayer.health - currentPlayer.health;
    if (dmg >= 8) {
      screenShake("critical");
      screenFlash("damage");
    } else if (dmg >= 5) {
      screenShake("heavy");
      screenFlash("damage");
    } else if (dmg >= 3) {
      screenShake("medium");
    } else {
      screenShake("light");
    }
  } else if (currentPlayer.health > previousPlayer.health) {
    pulseClass(element, "board-heal");
    pulseBoardResource(element, "health", "resource-rise");
    spawnImpact(element, `+${currentPlayer.health - previousPlayer.health}`, "heal");
    screenFlash("heal");
  } else if (currentPlayer.armor > previousPlayer.armor) {
    pulseClass(element, "board-shield");
    pulseBoardResource(element, "armor", "resource-guard");
    spawnImpact(element, `+${currentPlayer.armor - previousPlayer.armor} 甲`, "armor");
    screenFlash("armor");
  } else if (currentPlayer.armor < previousPlayer.armor) {
    pulseBoardResource(element, "armor", "resource-fade");
  }

  // Sync gothic health bar and armor bar animations on change
  if (currentPlayer.health !== previousPlayer.health || currentPlayer.armor !== previousPlayer.armor) {
    updateBoardBars(element, currentPlayer);
  }
}

function pulseBoardResource(boardElement, resource, className, duration = 620) {
  if (!boardElement) {
    return;
  }

  const chip = boardElement.querySelector(`.resource-chip[data-resource="${resource}"]`);
  if (!chip) {
    return;
  }

  pulseClass(chip, className, duration);
}

function getViewportCenter(element) {
  if (!element) {
    return null;
  }

  const rect = element.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2
  };
}

function spawnCardGhost(cardButton) {
  if (!elements.battleFxLayer || !cardButton) {
    return;
  }

  const rect = cardButton.getBoundingClientRect();
  const target =
    getViewportCenter(elements.duelStage) ||
    { x: rect.left + rect.width / 2, y: rect.top - 120 };

  const ghost = cardButton.cloneNode(true);
  ghost.className = `card card-ghost tone-${cardButton.dataset.kind || "neutral"}`;
  ghost.style.left = `${rect.left}px`;
  ghost.style.top = `${rect.top}px`;
  ghost.style.width = `${rect.width}px`;
  ghost.style.height = `${rect.height}px`;
  ghost.style.setProperty("--ghost-x", `${target.x - (rect.left + rect.width / 2)}px`);
  ghost.style.setProperty("--ghost-y", `${target.y - (rect.top + rect.height / 2)}px`);
  ghost.disabled = true;
  ghost.setAttribute("aria-hidden", "true");

  elements.battleFxLayer.appendChild(ghost);
  setTimeout(() => {
    ghost.remove();
  }, 760);
}

function getBoardAnchorByPlayerId(snapshot, playerId) {
  if (!snapshot || !playerId) {
    return null;
  }

  const self = getSelf(snapshot);
  const board =
    self && self.id === playerId
      ? elements.selfBoard
      : elements.opponentBoard;

  if (!board || !board.children.length) {
    return null;
  }

  return getViewportCenter(board);
}

function spawnActionTrail(snapshot) {
  if (!elements.battleFxLayer || !snapshot?.lastAction) {
    return;
  }

  const tone = getActionTone(snapshot);
  const glyph = getActionGlyph(snapshot);
  const self = getSelf(snapshot);
  const actorPoint = getBoardAnchorByPlayerId(snapshot, snapshot.lastAction.actorId);
  const targetPoint =
    getBoardAnchorByPlayerId(snapshot, snapshot.lastAction.targetId) ||
    getViewportCenter(elements.duelStage) ||
    actorPoint;

  if (!actorPoint || !targetPoint) {
    state.pendingCastOrigin = null;
    return;
  }

  const pendingOrigin = state.pendingCastOrigin;
  const sourcePoint =
    pendingOrigin &&
    performance.now() - pendingOrigin.time < 1500 &&
    snapshot.lastAction.actorId === self?.id
      ? { x: pendingOrigin.x, y: pendingOrigin.y }
      : actorPoint;

  const deltaX = targetPoint.x - sourcePoint.x;
  const deltaY = targetPoint.y - sourcePoint.y;
  const distance = Math.hypot(deltaX, deltaY);
  if (distance < 20) {
    state.pendingCastOrigin = null;
    return;
  }

  const trail = document.createElement("div");
  trail.className = `action-trail tone-${tone}`;
  trail.style.setProperty("--trail-length", `${distance}px`);
  trail.style.setProperty("--trail-angle", `${Math.atan2(deltaY, deltaX)}rad`);
  trail.style.left = `${sourcePoint.x}px`;
  trail.style.top = `${sourcePoint.y}px`;

  const sigil = document.createElement("div");
  sigil.className = `action-sigil tone-${tone}`;
  sigil.textContent = glyph;
  sigil.style.setProperty("--travel-x", `${deltaX}px`);
  sigil.style.setProperty("--travel-y", `${deltaY}px`);
  sigil.style.left = `${sourcePoint.x}px`;
  sigil.style.top = `${sourcePoint.y}px`;

  const burst = document.createElement("div");
  burst.className = `action-burst tone-${tone}`;
  burst.style.left = `${targetPoint.x}px`;
  burst.style.top = `${targetPoint.y}px`;

  const sparks = Array.from({ length: 16 }, (_, index) => {
    const spark = document.createElement("div");
    const angle = (Math.PI * 2 * index) / 16 + Math.random() * 0.4;
    const distanceOffset = 30 + Math.random() * 50;
    spark.className = `action-spark tone-${tone}`;
    spark.style.left = `${targetPoint.x}px`;
    spark.style.top = `${targetPoint.y}px`;
    spark.style.setProperty("--spark-x", `${Math.cos(angle) * distanceOffset}px`);
    spark.style.setProperty("--spark-y", `${Math.sin(angle) * distanceOffset}px`);
    return spark;
  });

  elements.battleFxLayer.append(trail, sigil, burst, ...sparks);

  setTimeout(() => {
    trail.remove();
    sigil.remove();
    burst.remove();
    sparks.forEach((spark) => spark.remove());
  }, 1200);

  state.pendingCastOrigin = null;
}

function pulseStatusChip(boardElement, key, className, duration = 620) {
  if (!boardElement) {
    return;
  }

  const chip = boardElement.querySelector(`.status-chip.${key}`);
  if (!chip) {
    return;
  }

  pulseClass(chip, className, duration);
}

function animateStatusDelta(boardElement, previousPlayer, currentPlayer) {
  if (!boardElement || !previousPlayer || !currentPlayer) {
    return;
  }

  const previousStatuses = getStatusMap(previousPlayer);
  const currentStatuses = getStatusMap(currentPlayer);
  const keys = new Set([...previousStatuses.keys(), ...currentStatuses.keys()]);

  keys.forEach((key) => {
    const previousValue = previousStatuses.get(key) || 0;
    const currentValue = currentStatuses.get(key) || 0;
    if (previousValue === currentValue) {
      return;
    }

    if (currentValue > previousValue) {
      pulseStatusChip(boardElement, key, "status-rise");
      spawnImpact(boardElement, getStatusDeltaLabel(key, currentValue - previousValue), "status");
      pulseClass(
        boardElement,
        key === "poison" || key === "vulnerable" ? "board-curse" : "board-bless",
        620
      );
      return;
    }

    if (currentValue > 0) {
      pulseStatusChip(boardElement, key, "status-fade");
      return;
    }

    pulseClass(boardElement, "board-cleanse", 620);
  });
}

function manaOrbState(player, index) {
  if (!player) {
    return "locked";
  }
  if (index >= player.maxMana) {
    return "locked";
  }
  if (index < player.mana) {
    return "available";
  }
  return "spent";
}

function animateManaTrack(boardElement, previousPlayer, currentPlayer) {
  if (!boardElement || !previousPlayer || !currentPlayer) {
    return;
  }

  if (previousPlayer.mana !== currentPlayer.mana || previousPlayer.maxMana !== currentPlayer.maxMana) {
    pulseBoardResource(
      boardElement,
      "mana",
      currentPlayer.mana > previousPlayer.mana ? "resource-rise" : "resource-shift"
    );
  }

  const orbs = boardElement.querySelectorAll(".mana-orb");
  orbs.forEach((orb, index) => {
    const previousState = manaOrbState(previousPlayer, index);
    const currentState = manaOrbState(currentPlayer, index);
    if (previousState === currentState) {
      return;
    }

    if (currentState === "available") {
      pulseClass(orb, "mana-orb-gain", 520);
      return;
    }

    if (currentState === "spent") {
      pulseClass(orb, "mana-orb-spend", 520);
      return;
    }

    pulseClass(orb, "mana-orb-lock", 520);
  });
}

function pulseDockStat(element, className, duration = 620) {
  const chip = element?.closest(".dock-chip");
  if (!chip) {
    return;
  }
  pulseClass(chip, className, duration);
}

function animateDockDelta(previous, current) {
  const previousSelf = getSelf(previous);
  const currentSelf = getSelf(current);

  if (!previousSelf || !currentSelf) {
    return;
  }

  if (currentSelf.health !== previousSelf.health) {
    pulseDockStat(elements.dockHealth, currentSelf.health > previousSelf.health ? "stat-rise" : "stat-drop");
  }

  if (currentSelf.armor !== previousSelf.armor) {
    pulseDockStat(elements.dockArmor, currentSelf.armor > previousSelf.armor ? "stat-rise" : "stat-fade");
  }

  if (currentSelf.mana !== previousSelf.mana || currentSelf.maxMana !== previousSelf.maxMana) {
    pulseDockStat(elements.dockMana, currentSelf.mana > previousSelf.mana ? "stat-rise" : "stat-spend");
  }

  if (currentSelf.hand.length !== previousSelf.hand.length) {
    pulseDockStat(elements.dockHand, currentSelf.hand.length > previousSelf.hand.length ? "stat-rise" : "stat-spend");
    if (elements.handPanel) {
      pulseClass(
        elements.handPanel,
        currentSelf.hand.length > previousSelf.hand.length ? "panel-bloom" : "panel-settle",
        720
      );
    }
    pulseClass(
      elements.handGrid,
      currentSelf.hand.length > previousSelf.hand.length ? "hand-fan" : "hand-contract",
      680
    );
    pulseBoardResource(
      elements.selfBoard,
      "deck",
      currentSelf.hand.length > previousSelf.hand.length ? "resource-rise" : "resource-shift"
    );
  }

  if (previous.currentTurnPlayerId !== current.currentTurnPlayerId) {
    pulseClass(elements.battleDock, "dock-wave", 820);
    pulseClass(elements.turnCounter, "chip-flare", 520);
    if (current.isYourTurn) {
      pulseClass(elements.endTurnButton, "button-awaken", 620);
      pulseClass(elements.handGrid, "hand-fan", 680);
    }
  }
}

function animateAction(snapshot) {
  if (!snapshot.lastAction || snapshot.lastAction.id === state.lastAnimatedActionId) {
    return;
  }

  state.lastAnimatedActionId = snapshot.lastAction.id;
  const tags = Array.isArray(snapshot.lastAction.tags) ? snapshot.lastAction.tags : [];
  pulseClass(elements.duelStage, "stage-burst", 820);
  pulseText(elements.actionBannerTitle, "text-flash", 520);
  pulseText(elements.actionBannerMeta, "text-flash-soft", 520);
  pulseText(elements.turnHint, "text-flash-soft", 520);
  pulseText(elements.dockTurnState, "turn-surge", 520);
  pulseClass(elements.roomCodeBadge, "badge-glint", 520);
  pulseClass(elements.logList, "feed-surge", 620);
  spawnActionTrail(snapshot);

  if (tags.includes("damage") || tags.includes("poison") || tags.includes("vulnerable")) {
    screenShake("medium");
    screenFlash("damage");
  }

  const self = getSelf(snapshot);
  const opponent = getOpponent(snapshot);
  if (self && snapshot.lastAction.actorId === self.id) {
    pulseClass(elements.selfBoard, "board-cast");
    pulseClass(elements.selfBoard, "board-ignite", 720);
  }
  if (opponent && snapshot.lastAction.actorId === opponent.id) {
    pulseClass(elements.opponentBoard, "board-cast");
    pulseClass(elements.opponentBoard, "board-ignite", 720);
  }

  if (self && snapshot.lastAction.targetId === self.id) {
    pulseClass(
      elements.selfBoard,
      tags.includes("damage") || tags.includes("poison") || tags.includes("vulnerable") || tags.includes("bleed")
        ? "board-target-hostile"
        : "board-target-benevolent",
      760
    );
  }
  if (opponent && snapshot.lastAction.targetId === opponent.id) {
    pulseClass(
      elements.opponentBoard,
      tags.includes("damage") || tags.includes("poison") || tags.includes("vulnerable") || tags.includes("bleed")
        ? "board-target-hostile"
        : "board-target-benevolent",
      760
    );
  }
}

// === VICTORY / DEFEAT ANIMATIONS ===
function showVictoryOverlay() {
  const existing = document.querySelector(".victory-overlay, .defeat-overlay");
  if (existing) existing.remove();
  const overlay = document.createElement("div");
  overlay.className = "victory-overlay";
  overlay.innerHTML = '<div class="victory-text">VICTORY</div>';
  document.body.appendChild(overlay);
}

function showDefeatOverlay() {
  const existing = document.querySelector(".victory-overlay, .defeat-overlay");
  if (existing) existing.remove();
  const overlay = document.createElement("div");
  overlay.className = "defeat-overlay";
  overlay.innerHTML = '<div class="defeat-text">DEFEAT</div>';
  document.body.appendChild(overlay);
}

function animateDelta(previous, current) {
  if (!current) {
    return;
  }

  const previousSelf = getSelf(previous);
  const currentSelf = getSelf(current);
  animateBoardChange(elements.selfBoard, previousSelf, currentSelf);
  animateStatusDelta(elements.selfBoard, previousSelf, currentSelf);
  animateManaTrack(elements.selfBoard, previousSelf, currentSelf);

  const previousOpponent = getOpponent(previous);
  const currentOpponent = getOpponent(current);
  animateBoardChange(elements.opponentBoard, previousOpponent, currentOpponent);
  animateStatusDelta(elements.opponentBoard, previousOpponent, currentOpponent);
  animateManaTrack(elements.opponentBoard, previousOpponent, currentOpponent);

  animateDockDelta(previous, current);
  animateAction(current);
  void playBattleSound(current);
}

async function enterRoom(response) {
  state.roomCode = response.roomCode;
  state.playerId = response.playerId;
  state.snapshot = normalizeSnapshot(response.state);
  state.lastAnimatedActionId = response.state.lastAction?.id || null;
  state.renderedLogIds = new Set();
  state.pendingCastOrigin = null;
  saveSession();
  render();
  connectEvents();
  setStatus(`已进入房间 ${state.roomCode}。`);
  void playUiSound("success");
}

elements.createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  void ensureAudioContext();
  const formData = new FormData(elements.createForm);
  const name = String(formData.get("name") || "").trim();

  if (!name) {
    showToast("请输入昵称", "error");
    return;
  }

  const submitButton = elements.createForm.querySelector('button[type="submit"]');
  setButtonLoading(submitButton, true);

  try {
    const response = await api("/api/rooms", {
      method: "POST",
      body: JSON.stringify({ name })
    });
    await enterRoom(response);
    showToast("房间创建成功", "success");
  } catch (error) {
    setStatus(error.message, true);
    showToast(error.message, "error");
  } finally {
    setButtonLoading(submitButton, false);
  }
});

elements.joinForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  void ensureAudioContext();
  const formData = new FormData(elements.joinForm);
  const name = String(formData.get("name") || "").trim();
  const roomCode = String(formData.get("roomCode") || "").trim().toUpperCase();

  if (!name) {
    showToast("请输入昵称", "error");
    return;
  }

  if (!roomCode || roomCode.length !== 5) {
    showToast("请输入有效的5位房间码", "error");
    return;
  }

  const submitButton = elements.joinForm.querySelector('button[type="submit"]');
  setButtonLoading(submitButton, true);

  try {
    const response = await api("/api/rooms/join", {
      method: "POST",
      body: JSON.stringify({ name, roomCode })
    });
    await enterRoom(response);
    showToast("成功加入房间", "success");
  } catch (error) {
    setStatus(error.message, true);
    showToast(error.message, "error");
  } finally {
    setButtonLoading(submitButton, false);
  }
});

elements.leaveButton.addEventListener("click", leaveRoom);
elements.endTurnButton.addEventListener("click", endTurn);
elements.soundToggleButton?.addEventListener("click", async () => {
  state.soundEnabled = !state.soundEnabled;
  localStorage.setItem(soundStorageKey, state.soundEnabled ? "1" : "0");
  updateSoundToggleButton();
  if (state.soundEnabled) {
    await ensureAudioContext();
  }
  void playUiSound("toggle");
});

async function restoreSession() {
  const raw = sessionStorage.getItem(storageKey);
  if (!raw) {
    render();
    return;
  }

  try {
    const saved = JSON.parse(raw);
    if (!saved.roomCode || !saved.playerId) {
      render();
      return;
    }
    const response = await api("/api/reconnect", {
      method: "POST",
      body: JSON.stringify(saved)
    });
    state.roomCode = saved.roomCode;
    state.playerId = saved.playerId;
    state.snapshot = normalizeSnapshot(response.state);
    state.lastAnimatedActionId = response.state.lastAction?.id || null;
    state.renderedLogIds = new Set();
    state.pendingCastOrigin = null;
    state.lastSoundActionId = null;
    render();
    connectEvents();
    setStatus(`已恢复到房间 ${state.roomCode}。`);
  } catch (error) {
    clearSession();
    render();
    setStatus("历史房间已失效，请重新创建或加入。", true);
  }
}

render();
updateSoundToggleButton();
restoreSession();
initParticleCanvas();
