const gridElement = document.getElementById("grid");
const scoreElement = document.getElementById("score");
const timeElement = document.getElementById("time-left");
const comboElement = document.getElementById("combo");
const hitsElement = document.getElementById("hits");
const startOverlay = document.getElementById("start-overlay");
const endOverlay = document.getElementById("end-overlay");
const endScoreElement = document.getElementById("end-score");
const endDetailElement = document.getElementById("end-detail");
const newRecordElement = document.getElementById("new-record");
const rankListElement = document.getElementById("rank-list");
const howToPlayOverlay = document.getElementById("howToPlayOverlay");

// ---------- 表情类型:分值、出现权重、寿命 ----------
const TYPES = {
  common: { emojis: ["😊", "😍", "😂", "🥳", "😎", "🤩", "😅", "😆"], score: 1, weight: 62 },
  ghost: { emojis: ["👻", "👽", "🦇"], score: 3, weight: 12, lifetimeRatio: 0.55 },
  gem: { emojis: ["💎", "👑", "🏆"], score: 5, weight: 9 },
  bomb: { emojis: ["💣", "💥"], score: -3, weight: 17 },
};

const GAME_SECONDS = 60;
const CELL_COUNT = 12;

let playing = false;
let score = 0;
let combo = 0;
let maxCombo = 0;
let hits = 0;
let timeLeft = GAME_SECONDS;
let spawnTimer = null;
let tickTimer = null;
let ghostTimers = [];

// ---------- 音效:WebAudio 合成 ----------
let audioCtx = null;

function beep(freq, duration, delay = 0, type = "sine", volume = 0.1) {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const startAt = audioCtx.currentTime + delay;

  oscillator.type = type;
  oscillator.frequency.value = freq;
  gain.gain.setValueAtTime(volume, startAt);
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

  oscillator.connect(gain);
  gain.connect(audioCtx.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration);
}

function playCatch(comboCount) {
  const base = 540 + Math.min(comboCount, 12) * 30;
  beep(base, 0.07);
  beep(base * 1.25, 0.09, 0.06);
}

function playBomb() {
  beep(120, 0.25, 0, "sawtooth", 0.14);
  beep(70, 0.3, 0.05, "square", 0.1);
}

function playTick() {
  beep(950, 0.05, 0, "sine", 0.05);
}

function playEnd() {
  beep(520, 0.15);
  beep(390, 0.15, 0.15);
  beep(650, 0.3, 0.3);
}

// ---------- 生成格子 ----------
for (let i = 0; i < CELL_COUNT; i++) {
  const cell = document.createElement("div");
  cell.className = "cell";
  cell.dataset.index = i;
  cell.addEventListener("mousedown", () => catchCell(cell));
  gridElement.appendChild(cell);
}
const cells = Array.from(document.querySelectorAll(".cell"));

function pickType() {
  const entries = Object.entries(TYPES);
  const total = entries.reduce((sum, [, t]) => sum + t.weight, 0);
  let roll = Math.random() * total;
  for (const [name, t] of entries) {
    roll -= t.weight;
    if (roll < 0) return name;
  }
  return "common";
}

function clearCells() {
  ghostTimers.forEach(clearTimeout);
  ghostTimers = [];
  cells.forEach((cell) => {
    cell.innerHTML = "";
    cell.dataset.type = "";
    cell.dataset.captured = "";
  });
}

// ---------- 表情生成循环 ----------
function spawnLoop() {
  if (!playing) return;
  clearCells();

  // 剩余时间越少换位越快:900ms → 420ms;最后 10 秒常同时出现两个
  const progress = 1 - timeLeft / GAME_SECONDS;
  const interval = Math.round(900 - progress * 480);
  const spawnCount = timeLeft <= 10 && Math.random() < 0.45 ? 2 : 1;

  for (let n = 0; n < spawnCount; n++) {
    const candidates = cells.filter((c) => !c.dataset.type);
    const cell = candidates[Math.floor(Math.random() * candidates.length)];
    const typeName = pickType();
    const type = TYPES[typeName];

    const emoji = document.createElement("span");
    emoji.className = "emoji " + typeName + "-type";
    emoji.textContent = type.emojis[Math.floor(Math.random() * type.emojis.length)];
    cell.appendChild(emoji);
    cell.dataset.type = typeName;

    // 幽灵停留时间只有普通表情的一半多,超时自动消失
    if (type.lifetimeRatio) {
      ghostTimers.push(
        setTimeout(() => {
          if (cell.dataset.type === typeName && !cell.dataset.captured) {
            cell.innerHTML = "";
            cell.dataset.type = "";
          }
        }, interval * type.lifetimeRatio)
      );
    }
  }

  spawnTimer = setTimeout(spawnLoop, interval);
}

// ---------- 捕捉 ----------
function catchCell(cell) {
  if (!playing || cell.dataset.captured || !cell.dataset.type) return;
  cell.dataset.captured = "1";

  const typeName = cell.dataset.type;
  const type = TYPES[typeName];
  cell.innerHTML = ""; // 先移除表情,再叠加特效,避免特效被清掉

  if (typeName === "bomb") {
    score = Math.max(0, score - 3);
    combo = 0;
    playBomb();
    gridElement.classList.remove("shake");
    void gridElement.offsetWidth;
    gridElement.classList.add("shake");
    floatScore(cell, "−3 💥", true);
    burst(cell, ["#ff6b6b", "#ffa94d", "#495057"]);
  } else {
    combo++;
    maxCombo = Math.max(maxCombo, combo);
    hits++;
    const multiplier = 1 + Math.floor((combo - 1) / 5); // 每 5 连击加成一档
    const gain = type.score * multiplier;
    score += gain;

    playCatch(combo);
    bumpStat(scoreElement);
    bumpStat(comboElement);
    floatScore(cell, `+${gain}${multiplier > 1 ? " ×" + multiplier : ""}`, false);
    burst(
      cell,
      typeName === "gem" ? ["#ffd166", "#fff", "#74c0fc"] : typeName === "ghost" ? ["#b197fc", "#d0bfff", "#fff"] : ["#ffd166", "#7be495", "#ff5e9c"]
    );
  }

  scoreElement.textContent = score;
  comboElement.textContent = combo;
  hitsElement.textContent = hits;
  cell.dataset.type = "";
}

function bumpStat(element) {
  element.classList.remove("bump");
  void element.offsetWidth;
  element.classList.add("bump");
}

function floatScore(cell, text, bad) {
  const float = document.createElement("span");
  float.className = "float-score" + (bad ? " bad" : "");
  float.textContent = text;
  cell.appendChild(float);
  setTimeout(() => float.remove(), 800);
}

function burst(cell, colors) {
  for (let i = 0; i < 8; i++) {
    const particle = document.createElement("span");
    particle.className = "particle";
    const angle = (Math.PI * 2 * i) / 8 + Math.random();
    const distance = 30 + Math.random() * 40;
    particle.style.backgroundColor = colors[i % colors.length];
    particle.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    particle.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    particle.style.setProperty("--rot", `${Math.random() * 360}deg`);
    cell.appendChild(particle);
    setTimeout(() => particle.remove(), 550);
  }
}

// ---------- 计时 ----------
function tick() {
  timeLeft--;
  timeElement.textContent = timeLeft;

  if (timeLeft <= 10 && timeLeft > 0) {
    timeElement.classList.add("danger");
    playTick();
  }

  if (timeLeft <= 0) {
    gameOver();
  }
}

// ---------- 排行榜 ----------
function loadRank() {
  try {
    return JSON.parse(localStorage.getItem("emoji_catcher_rank") || "[]");
  } catch {
    return [];
  }
}

function saveRankEntry(entry) {
  const rank = loadRank();
  rank.push(entry);
  rank.sort((a, b) => b.score - a.score || new Date(b.ts) - new Date(a.ts));
  const top = rank.slice(0, 5);
  localStorage.setItem("emoji_catcher_rank", JSON.stringify(top));
  return top;
}

function renderRank(list) {
  rankListElement.innerHTML = "";
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "暂无纪录,来创造第一个吧!";
    rankListElement.appendChild(li);
    return;
  }
  list.forEach((entry, i) => {
    const li = document.createElement("li");
    const pos = document.createElement("span");
    pos.className = "rank-pos";
    pos.textContent = ["🥇", "🥈", "🥉"][i] || ` ${i + 1}.`;
    const scoreEl = document.createElement("span");
    scoreEl.className = "rank-score";
    scoreEl.textContent = entry.score + " 分";
    const dateEl = document.createElement("span");
    dateEl.className = "rank-date";
    dateEl.textContent = entry.date;
    li.append(pos, scoreEl, dateEl);
    rankListElement.appendChild(li);
  });
}

// ---------- 游戏流程 ----------
function startGame() {
  playing = true;
  score = 0;
  combo = 0;
  maxCombo = 0;
  hits = 0;
  timeLeft = GAME_SECONDS;

  scoreElement.textContent = "0";
  comboElement.textContent = "0";
  hitsElement.textContent = "0";
  timeElement.textContent = timeLeft;
  timeElement.classList.remove("danger");

  startOverlay.classList.add("hidden");
  endOverlay.classList.add("hidden");

  spawnLoop();
  tickTimer = setInterval(tick, 1000);
}

function gameOver() {
  playing = false;
  clearTimeout(spawnTimer);
  clearInterval(tickTimer);
  clearCells();
  playEnd();

  const previousBest = loadRank()[0] ? loadRank()[0].score : 0;
  const now = new Date();
  const date = `${now.getMonth() + 1}月${now.getDate()}日`;
  const rank = saveRankEntry({ score, date, ts: now.toISOString() });
  renderRank(rank);

  const place = rank.findIndex((e) => e.ts === now.toISOString()) + 1;
  endScoreElement.textContent = score;
  endDetailElement.textContent = `捕捉 ${hits} 次 · 最高连击 ${maxCombo}${place ? ` · 排行榜第 ${place} 名` : " · 未进前五"}`;
  newRecordElement.classList.toggle("hidden", !(score > previousBest && score > 0));

  endOverlay.classList.remove("hidden");
}

document.getElementById("start-btn").addEventListener("click", startGame);
document.getElementById("restart-btn").addEventListener("click", startGame);
document.getElementById("start-help-btn").addEventListener("click", openHowToPlay);
document.getElementById("clear-rank").addEventListener("click", () => {
  localStorage.removeItem("emoji_catcher_rank");
  renderRank([]);
});

// ---------- 玩法说明弹窗 ----------
function openHowToPlay() {
  howToPlayOverlay.classList.remove("hidden");
  howToPlayOverlay.setAttribute("aria-hidden", "false");
}

function closeHowToPlay() {
  howToPlayOverlay.classList.add("hidden");
  howToPlayOverlay.setAttribute("aria-hidden", "true");
}

document.getElementById("howToPlayBtn").addEventListener("click", openHowToPlay);
document.getElementById("howToPlayClose").addEventListener("click", closeHowToPlay);
howToPlayOverlay.addEventListener("click", (event) => {
  if (event.target === howToPlayOverlay) closeHowToPlay();
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeHowToPlay();
});

// ---------- 初始化 ----------
renderRank(loadRank());
