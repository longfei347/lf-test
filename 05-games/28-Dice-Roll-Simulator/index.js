const sceneElement = document.getElementById("scene");
const rollButton = document.getElementById("roll-button");
const countSeg = document.getElementById("countSeg");
const betSeg = document.getElementById("betSeg");
const winsElement = document.getElementById("wins");
const streakElement = document.getElementById("streak");
const bestElement = document.getElementById("best");
const rollsElement = document.getElementById("rolls");
const bannerElement = document.getElementById("banner");
const historyElement = document.getElementById("history");
const ruleNoteElement = document.getElementById("ruleNote");

// 每个点数停面时骰子的旋转角 [rotateX, rotateY]
const FACES = {
  1: [0, 0],
  2: [0, -90],
  3: [-90, 0],
  4: [90, 0],
  5: [0, 90],
  6: [0, 180],
};

// 每个面 9 宫格里圆点的位置(1~9 对应九宫格序号)
const PIPS = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

let diceCount = 2;
let bet = "none";
let rolling = false;
let wins = 0;
let streak = 0;
let rolls = 0;
let bestStreak = Number(localStorage.getItem("dice_best_streak") || 0);

// ---------- 音效:WebAudio 合成,无外部文件 ----------
let audioCtx = null;
let soundOn = true;

function beep(freq, duration, delay = 0, type = "sine", volume = 0.1) {
  if (!soundOn) return;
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

function playRattle(durationMs) {
  // 翻滚期间的咔哒声:随机间隔的短促敲击
  const endAt = Date.now() + durationMs;
  (function rattle() {
    if (Date.now() > endAt) return;
    beep(140 + Math.random() * 90, 0.03, 0, "square", 0.05);
    setTimeout(rattle, 90 + Math.random() * 190);
  })();
}

function playWin() {
  beep(523, 0.12);
  beep(659, 0.12, 0.11);
  beep(784, 0.2, 0.22);
}

function playLose() {
  beep(220, 0.18);
  beep(150, 0.3, 0.16);
}

function playSettle() {
  beep(660, 0.06, 0, "triangle", 0.08);
  beep(880, 0.08, 0.06, "triangle", 0.08);
}

// ---------- 3D 骰子构建 ----------
function buildDice() {
  sceneElement.innerHTML = "";
  for (let i = 0; i < diceCount; i++) {
    const dice = document.createElement("div");
    dice.className = "dice";
    for (let face = 1; face <= 6; face++) {
      const faceEl = document.createElement("div");
      faceEl.className = "face f" + face + (face === 1 || face === 4 ? " red" : "");
      for (let cell = 1; cell <= 9; cell++) {
        const cellEl = document.createElement("div");
        if (PIPS[face].includes(cell)) cellEl.className = "pip";
        faceEl.appendChild(cellEl);
      }
      dice.appendChild(faceEl);
    }
    dice.style.transform = "rotateX(-18deg) rotateY(22deg)"; // 初始摆一个好看的角度
    dice.addEventListener("click", () => roll());
    sceneElement.appendChild(dice);
  }
}

// ---------- 掷骰 ----------
function roll() {
  if (rolling) return;
  rolling = true;
  rollButton.disabled = true;
  bannerElement.className = "banner";

  const diceElements = document.querySelectorAll(".dice");
  let maxDuration = 0;

  diceElements.forEach((dice) => {
    const value = Math.floor(Math.random() * 6) + 1;
    dice.dataset.value = value;
    const [faceX, faceY] = FACES[value];
    // 目标角度叠加 3~5 整圈,每颗骰子圈数和时长随机,停得错落有致
    const spinX = 360 * (3 + Math.floor(Math.random() * 3));
    const spinY = 360 * (3 + Math.floor(Math.random() * 3));
    const duration = 1.2 + Math.random() * 0.6;
    maxDuration = Math.max(maxDuration, duration);

    dice.style.transition = `transform ${duration}s cubic-bezier(0.16, 0.72, 0.19, 1)`;
    dice.style.transform = `rotateX(${faceX + spinX}deg) rotateY(${faceY + spinY}deg)`;
  });

  playRattle(maxDuration * 1000 - 250);
  setTimeout(settle, maxDuration * 1000 + 60);
}

// ---------- 结算 ----------
function settle() {
  const diceElements = document.querySelectorAll(".dice");
  const sum = Array.from(diceElements).reduce((total, d) => total + Number(d.dataset.value), 0);
  const result = judgeSum(sum);
  rolls++;
  rollsElement.textContent = rolls;

  let bannerText = `掷出 ${sum} 点`;
  let bannerType = "draw";

  if (bet !== "none") {
    if (result === bet) {
      wins++;
      streak++;
      if (streak > bestStreak) {
        bestStreak = streak;
        localStorage.setItem("dice_best_streak", bestStreak);
      }
      winsElement.textContent = wins;
      bumpStat(winsElement);
      bannerText = `🎉 ${sum} 点 · 押${bet === "small" ? "小" : "大"}命中!`;
      bannerType = "win";
      playWin();
      if (streak >= 2) bannerText += ` ${streak} 连胜!`;
      if (streak >= 2 || sum >= diceCount * 6 - 2) throwConfetti();
    } else if (result === "draw") {
      bannerText = `⚖️ ${sum} 点 · 平局退还`;
      playSettle();
    } else {
      streak = 0;
      bannerText = `💧 ${sum} 点 · 押${bet === "small" ? "小" : "大"}落空`;
      bannerType = "lose";
      playLose();
    }
  } else {
    playSettle();
    bannerText += result === "small" ? " · 小" : result === "big" ? " · 大" : " · 平";
    if (diceCount === 3 && sum >= 15) {
      bannerText = `🔥 三骰 ${sum} 点,大爆发!`;
      throwConfetti();
    }
  }

  streakElement.textContent = streak;
  bestElement.textContent = bestStreak;
  bannerElement.textContent = bannerText;
  bannerElement.className = "banner show " + bannerType;

  addHistoryChip(sum, result);
  rolling = false;
  rollButton.disabled = false;
}

// 判定总和属于小 / 大 / 平(平局按骰子数定义)
function judgeSum(sum) {
  if (diceCount === 1) {
    return sum <= 3 ? "small" : "big";
  }
  const drawZone = { 2: [7, 7], 3: [10, 11] }[diceCount];
  if (sum >= drawZone[0] && sum <= drawZone[1]) return "draw";
  return sum < drawZone[0] ? "small" : "big";
}

function bumpStat(element) {
  element.classList.remove("bump");
  void element.offsetWidth;
  element.classList.add("bump");
}

// ---------- 历史 ----------
function addHistoryChip(sum, result) {
  const chip = document.createElement("span");
  chip.className = "chip " + result;
  chip.textContent = sum;
  historyElement.prepend(chip);
  while (historyElement.children.length > 22) historyElement.lastChild.remove();
}

// ---------- 彩带 ----------
function throwConfetti() {
  const colors = ["#FFD166", "#FF6B6B", "#4CC9F0", "#7BE495", "#B388FF", "#fff"];
  for (let i = 0; i < 36; i++) {
    const piece = document.createElement("span");
    piece.className = "confetti";
    piece.style.left = Math.random() * 100 + "vw";
    piece.style.backgroundColor = colors[i % colors.length];
    piece.style.animationDuration = 1.4 + Math.random() * 1.2 + "s";
    piece.style.animationDelay = Math.random() * 0.5 + "s";
    piece.style.transform = `rotate(${Math.random() * 360}deg)`;
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 3400);
  }
}

// ---------- 控件 ----------
function updateRuleNote() {
  const rules = {
    1: "单骰:押小 = 1~3 点,押大 = 4~6 点",
    2: "双骰:押小 = 2~6 点,押大 = 8~12 点,恰好 7 点平局退还",
    3: "三骰:押小 = 3~9 点,押大 = 12~18 点,10~11 点平局退还",
  };
  ruleNoteElement.textContent = rules[diceCount];
}

countSeg.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn || rolling) return;
  diceCount = Number(btn.dataset.count);
  countSeg.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
  buildDice();
  updateRuleNote();
});

betSeg.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn || rolling) return;
  bet = btn.dataset.bet;
  betSeg.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
});

rollButton.addEventListener("click", roll);

window.addEventListener("keydown", (e) => {
  if (e.key === " " && !e.repeat) {
    e.preventDefault();
    roll();
  }
});

// ---------- 初始化 ----------
bestElement.textContent = bestStreak;
updateRuleNote();
buildDice();
