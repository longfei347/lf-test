const wordElement = document.getElementById("word");
const textElement = document.getElementById("text");
const scoreElement = document.getElementById("score");
const timeElement = document.getElementById("time");
const comboElement = document.getElementById("combo");
const wpmElement = document.getElementById("wpm");
const endgameElement = document.getElementById("end-game-container");
const wordWrapElement = document.querySelector(".word-wrap");
const settingsButton = document.getElementById("settings-btn");
const settings = document.getElementById("settings");
const settingsForm = document.getElementById("settings-form");
const difficultySelect = document.getElementById("difficulty");
const soundToggle = document.getElementById("sound-toggle");

// 按难度分档的词库:简单出短词,中等出中词,困难出长词
const WORDS = {
  easy: [
    "cat", "dog", "sun", "run", "jump", "tree", "book", "fish", "milk", "star",
    "moon", "rain", "snow", "wind", "fire", "bird", "cake", "door", "foot", "hand",
    "head", "king", "life", "love", "mind", "nest", "park", "ring", "ship", "team",
    "time", "wave", "west", "blue", "gold", "road", "song", "lake", "corn", "farm",
    "game", "jump", "lamp", "maple", "note", "oven", "piano", "queen", "rice", "soap",
  ],
  medium: [
    "window", "garden", "silver", "morning", "picture", "weather", "journey", "network",
    "teacher", "station", "library", "monster", "castle", "diamond", "element", "fortune",
    "gravity", "horizon", "island", "jungle", "kitchen", "lantern", "machine", "nature",
    "orange", "planet", "quality", "river", "season", "thunder", "utility", "victory",
    "whisper", "yellow", "zenith", "anchor", "bridge", "candle", "dragon", "engine",
    "forest", "guitar", "hazard", "impact", "jacket", "kernel", "legend", "mirror",
  ],
  hard: [
    "adventure", "television", "university", "basketball", "chocolate", "dictionary",
    "temperature", "imagination", "extraordinary", "consequence", "magnificent", "wilderness",
    "architect", "butterfly", "challenge", "difference", "earthquake", "fascinating",
    "geography", "headquarters", "impossible", "journalist", "knowledge", "laboratory",
    "mechanism", "negotiate", "operations", "philosophy", "quarantine", "restaurant",
    "strawberry", "technology", "understand", "vocabulary", "watermelon", "xylophone",
    "playground", "framework", "lightning", "mountains", "nightmare", "overnight",
    "programming", "quickness", "revolution", "scientist", "triangular", "veteran",
  ],
};

const BONUS_TIME = { easy: 5, medium: 3, hard: 2 };

let randomWord = "";
let score = 0;
let combo = 0;
let maxCombo = 0;
let timeLeft = 10;
let playing = true;
let correctChars = 0;
let typedChars = 0;
let startTime = null;

let difficulty =
  localStorage.getItem("difficulty") !== null
    ? localStorage.getItem("difficulty")
    : "medium";

let soundOn =
  localStorage.getItem("soundOn") !== null
    ? localStorage.getItem("soundOn") === "true"
    : true;

// ---------- 音效:WebAudio 现场合成,不需要任何音频文件 ----------
let audioCtx = null;

function beep(freq, duration, delay = 0, type = "sine", volume = 0.12) {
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

function playOk(comboCount) {
  // 连击越高音调越亮,连击有实际听感反馈
  const base = 620 + Math.min(comboCount, 10) * 28;
  beep(base, 0.08);
  beep(base * 1.3, 0.1, 0.07);
}

function playError() {
  beep(160, 0.12, 0, "square", 0.08);
}

function playTick() {
  beep(980, 0.05, 0, "sine", 0.06);
}

function playEnd() {
  beep(520, 0.15);
  beep(390, 0.15, 0.15);
  beep(260, 0.3, 0.3);
}

// ---------- 词与逐字符渲染 ----------
function getRandomWord() {
  const pool = WORDS[difficulty];
  let next = pool[Math.floor(Math.random() * pool.length)];
  if (next === randomWord) next = pool[(pool.indexOf(next) + 1) % pool.length];
  return next;
}

function addWordToDom() {
  randomWord = getRandomWord();
  wordElement.innerHTML = "";
  randomWord.split("").forEach(() => {
    const charSpan = document.createElement("span");
    wordElement.appendChild(charSpan);
  });
  renderTyped("");
}

// 按当前已输入内容给每个字符着色:对绿错红,未输入保持白色
function renderTyped(value) {
  const spans = wordElement.querySelectorAll("span");
  spans.forEach((span, i) => {
    const char = value[i];
    if (char == null) {
      span.className = "";
      span.textContent = randomWord[i];
    } else if (char === randomWord[i]) {
      span.className = "right";
      span.textContent = char;
    } else {
      span.className = "wrong";
      span.textContent = char;
    }
  });
}

// ---------- 打对一词的庆祝:弹跳 + 飘字 + 粒子 ----------
function celebrate(points, comboCount) {
  wordElement.classList.remove("pop");
  void wordElement.offsetWidth; // 重置动画
  wordElement.classList.add("pop");

  const floatText = document.createElement("div");
  floatText.className = "float-score";
  floatText.textContent = comboCount >= 5 ? `+${points} 🔥×${comboCount}` : `+${points}`;
  wordWrapElement.appendChild(floatText);
  setTimeout(() => floatText.remove(), 800);

  const colors = ["#FFD166", "#7BE495", "#FF6B6B", "#4CC9F0", "#F8F0E3"];
  for (let i = 0; i < 10; i++) {
    const particle = document.createElement("span");
    particle.className = "particle";
    const angle = (Math.PI * 2 * i) / 10 + Math.random();
    const distance = 45 + Math.random() * 45;
    particle.style.left = "50%";
    particle.style.top = "50%";
    particle.style.backgroundColor = colors[i % colors.length];
    particle.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    particle.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    particle.style.setProperty("--rot", `${Math.random() * 360}deg`);
    wordWrapElement.appendChild(particle);
    setTimeout(() => particle.remove(), 600);
  }
}

function bumpStat(element) {
  element.classList.remove("bump");
  void element.offsetWidth;
  element.classList.add("bump");
}

function updateWpm() {
  if (!startTime) return;
  const minutes = Math.max((Date.now() - startTime) / 60000, 1 / 60);
  const wpm = Math.round(correctChars / 5 / minutes);
  wpmElement.textContent = wpm;
}

// ---------- 计时 ----------
let timeInterval = null;

function renderTime() {
  timeElement.innerText = timeLeft + "s";
  timeElement.classList.toggle("danger", playing && timeLeft <= 5);
}

function tick() {
  timeLeft--;
  renderTime();
  if (timeLeft <= 0) {
    clearInterval(timeInterval);
    gameOver();
  } else if (timeLeft <= 5) {
    playTick();
  }
}

function addTime(extra) {
  timeLeft += extra;
  renderTime();
}

function startTimer() {
  clearInterval(timeInterval);
  timeInterval = setInterval(tick, 1000);
}

// ---------- 游戏结束 ----------
function gameOver() {
  playing = false;
  playEnd();

  const bestKey = "best_" + difficulty;
  const best = Number(localStorage.getItem(bestKey) || 0);
  const isNewRecord = score > best;
  if (isNewRecord) localStorage.setItem(bestKey, score);

  const accuracy = typedChars > 0 ? Math.round((correctChars / typedChars) * 100) : 100;
  const minutes = startTime ? Math.max((Date.now() - startTime) / 60000, 1 / 60) : 1;
  const finalWpm = Math.round(correctChars / 5 / minutes);

  endgameElement.innerHTML = `
    <h1>⏰ 时间到!</h1>
    ${isNewRecord ? '<p class="new-record">🏆 新纪录!</p>' : ""}
    <div class="end-stats">
      <div>得分 <span>${score}</span></div>
      <div>历史最佳 <span>${Math.max(best, score)}</span></div>
      <div>最高连击 <span>🔥 ×${maxCombo}</span></div>
      <div>打字速度 <span>${finalWpm} WPM</span></div>
      <div>正确率 <span>${accuracy}%</span></div>
      <div>难度 <span>${{ easy: "简单", medium: "中等", hard: "困难" }[difficulty]}</span></div>
    </div>
    <button id="restart">再来一局</button>
  `;
  endgameElement.style.display = "flex";
  document.getElementById("restart").addEventListener("click", restartGame);
}

function restartGame() {
  score = 0;
  combo = 0;
  maxCombo = 0;
  timeLeft = 10;
  correctChars = 0;
  typedChars = 0;
  startTime = null;
  playing = true;

  scoreElement.textContent = "0";
  comboElement.textContent = "0";
  wpmElement.textContent = "0";
  timeElement.classList.remove("danger");
  endgameElement.style.display = "none";
  textElement.value = "";
  textElement.disabled = false;
  textElement.focus();

  addWordToDom();
  renderTime();
  startTimer();
}

// ---------- 输入 ----------
textElement.addEventListener("input", (e) => {
  if (!playing) {
    e.target.value = "";
    return;
  }
  if (!startTime) startTime = Date.now();

  const value = e.target.value;

  // 统计按键:只看新增的字符,退格不回退计数
  if (value.length > 0) {
    const lastChar = value[value.length - 1];
    typedChars++;
    if (lastChar === randomWord[value.length - 1]) {
      correctChars++;
      updateWpm();
    } else {
      playError();
      textElement.classList.remove("err-flash");
      void textElement.offsetWidth;
      textElement.classList.add("err-flash");
    }
  }

  renderTyped(value);

  if (value === randomWord) {
    combo++;
    maxCombo = Math.max(maxCombo, combo);
    const points = 1 + Math.floor(combo / 5); // 每 5 连击额外 +1 分
    score += points;

    scoreElement.textContent = score;
    comboElement.textContent = combo;
    bumpStat(scoreElement);
    bumpStat(comboElement);
    celebrate(points, combo);
    playOk(combo);

    e.target.value = "";
    addWordToDom();
    addTime(BONUS_TIME[difficulty]);
  }
});

// ---------- 设置 ----------
settingsButton.addEventListener("click", () => {
  settings.classList.toggle("hide");
  textElement.focus();
});

settingsForm.addEventListener("change", (e) => {
  if (e.target === difficultySelect) {
    difficulty = e.target.value;
    localStorage.setItem("difficulty", difficulty);
    restartGame(); // 切难度直接开新局,词库马上生效
  } else if (e.target === soundToggle) {
    soundOn = e.target.checked;
    localStorage.setItem("soundOn", soundOn);
  }
});

// ---------- 初始化 ----------
difficultySelect.value = difficulty;
soundToggle.checked = soundOn;
settings.classList.add("hide");
addWordToDom();
textElement.focus();
renderTime();
startTimer();
