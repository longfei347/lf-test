/* 猜颜色密码(Mastermind)· 中文增强重写版
 * 原版:英文界面、依赖 Google Fonts(Outfit),功能完整但缺少趣味元素。
 * 本次重写:
 *  - 全中文界面,单屏布局(顶栏内联难度切换),去掉全部外部依赖
 *  - 趣味增强:💡提示道具(每局 1 次,锁定一位正确颜色)、每难度最少步数纪录与连胜、
 *    胜利彩带、反馈钉逐个弹出、临近胜利飘字、数字键快捷操作、Web Audio 音效
 *  - 计分核心沿用标准 Mastermind 算法:先算对色对位(黑钉),剩余算对色错位(白钉)
 */
(() => {
  "use strict";

  const COLORS = [
    "#e74c3c", "#3498db", "#2ecc71", "#f1c40f",
    "#9b59b6", "#e67e22", "#1abc9c", "#ecf0f1",
  ];
  const LEVELS = {
    easy: { pegs: 4, colors: 4, maxGuesses: 12 },
    medium: { pegs: 4, colors: 6, maxGuesses: 10 },
    hard: { pegs: 5, colors: 8, maxGuesses: 8 },
  };
  const STORE_LEVEL = "lf.mm.level";
  const STORE_MUTE = "lf.mm.mute";
  const bestKey = (l) => `lf.mm.best.${l}`;
  const streakKey = (l) => `lf.mm.streak.${l}`;

  const $ = (id) => document.getElementById(id);
  const secretRow = $("secret-row");
  const historyEl = $("history");
  const currentEl = $("current-guess");
  const paletteEl = $("palette");
  const chancesEl = $("chances");
  const statsEl = $("stats");
  const banner = $("banner");
  const ovHelp = $("overlay-help");
  const ovOver = $("overlay-over");
  const hintBtn = $("btn-hint");
  const submitBtn = $("btn-submit");

  const state = {
    level: localStorage.getItem(STORE_LEVEL) in LEVELS ? localStorage.getItem(STORE_LEVEL) : "easy",
    secret: [],
    current: [],
    locked: [],
    history: [],
    gameOver: false,
    hintUsed: false,
  };
  const cfg = () => LEVELS[state.level];
  const best = () => {
    const v = Number(localStorage.getItem(bestKey(state.level)));
    return v > 0 ? v : null;
  };
  const streak = () => Number(localStorage.getItem(streakKey(state.level)) || 0);

  // ===== 音效 =====
  const sound = {
    ctx: null,
    muted: localStorage.getItem(STORE_MUTE) === "1",
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      return !this.muted && this.ctx;
    },
    tone(freq, dur, type = "triangle", vol = 0.09, delay = 0, slide = 0) {
      const ac = this.ensure();
      if (!ac) return;
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    },
    pick(i) { this.tone(420 + i * 70, 0.07, "triangle", 0.07); },
    submit() { this.tone(520, 0.08, "square", 0.07); this.tone(660, 0.09, "square", 0.07, 0.09); },
    hint() { this.tone(980, 0.1, "triangle", 0.1); this.tone(1470, 0.12, "triangle", 0.1, 0.09); },
    near() { this.tone(740, 0.1, "triangle", 0.1); this.tone(880, 0.12, "triangle", 0.1, 0.1); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, "triangle", 0.12, i * 0.1)); },
    lose() { [392, 311, 262].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.1, i * 0.15)); },
  };

  // ===== 计分:黑钉(对色对位)+ 白钉(对色错位) =====
  function scoreGuess(guess, secret) {
    const n = secret.length;
    let blacks = 0;
    const secretLeft = [];
    const guessLeft = [];
    for (let i = 0; i < n; i++) {
      if (guess[i] === secret[i]) blacks++;
      else { secretLeft.push(secret[i]); guessLeft.push(guess[i]); }
    }
    let whites = 0;
    const used = new Array(secretLeft.length).fill(false);
    for (let i = 0; i < guessLeft.length; i++) {
      for (let j = 0; j < secretLeft.length; j++) {
        if (!used[j] && guessLeft[i] === secretLeft[j]) {
          used[j] = true;
          whites++;
          break;
        }
      }
    }
    return { blacks, whites };
  }

  // ===== 渲染 =====
  function peg(colorIndex, extra) {
    const d = document.createElement("div");
    d.className = "peg" + (extra ? " " + extra : "");
    if (colorIndex === null || colorIndex === undefined) d.classList.add("empty");
    else d.style.background = COLORS[colorIndex];
    return d;
  }

  function renderSecret(reveal) {
    secretRow.innerHTML = "";
    const label = document.createElement("span");
    label.className = "secret-label";
    label.textContent = reveal ? "密码揭晓" : "🔒 密码";
    secretRow.appendChild(label);
    const { pegs } = cfg();
    for (let i = 0; i < pegs; i++) {
      if (reveal) {
        const p = peg(state.secret[i], "reveal-pop");
        p.style.animationDelay = `${i * 0.09}s`;
        secretRow.appendChild(p);
      } else {
        secretRow.appendChild(peg(null, "covered"));
      }
    }
  }

  function renderHistory() {
    historyEl.innerHTML = "";
    if (!state.history.length) {
      const empty = document.createElement("div");
      empty.className = "history-empty";
      empty.textContent = "尚无记录 · 填好颜色点「提交」开始推理";
      historyEl.appendChild(empty);
      return;
    }
    state.history.forEach((entry, idx) => {
      const row = document.createElement("div");
      row.className = "guess-row";
      const no = document.createElement("span");
      no.className = "guess-no";
      no.textContent = `#${idx + 1}`;
      row.appendChild(no);
      const pegsBox = document.createElement("div");
      pegsBox.className = "guess-pegs";
      entry.guess.forEach((c) => pegsBox.appendChild(peg(c)));
      row.appendChild(pegsBox);
      const fb = document.createElement("div");
      fb.className = "feedback";
      const total = cfg().pegs;
      const seq = [];
      for (let i = 0; i < entry.blacks; i++) seq.push("black");
      for (let i = 0; i < entry.whites; i++) seq.push("white");
      while (seq.length < total) seq.push("empty");
      seq.forEach((cls, i) => {
        const p = document.createElement("div");
        p.className = "fb-peg " + cls;
        p.style.animationDelay = `${i * 0.07}s`;
        p.title = cls === "black" ? "颜色对,位置也对" : cls === "white" ? "颜色对,位置不对" : "无";
        fb.appendChild(p);
      });
      row.appendChild(fb);
      historyEl.appendChild(row);
    });
    historyEl.scrollTop = historyEl.scrollHeight;
  }

  function renderCurrent() {
    currentEl.innerHTML = "";
    const { pegs } = cfg();
    for (let i = 0; i < pegs; i++) {
      const p = peg(state.current[i] ?? null, state.locked[i] ? "locked" : "");
      p.title = state.locked[i] ? "提示锁定,不可更改" : "点击移除";
      if (!state.locked[i]) {
        p.addEventListener("click", () => {
          if (state.gameOver) return;
          state.current[i] = undefined;
          renderCurrent();
        });
      }
      currentEl.appendChild(p);
    }
    const filled = state.current.filter((c) => c !== undefined).length;
    submitBtn.disabled = state.gameOver || filled !== pegs;
  }

  function renderPalette() {
    paletteEl.innerHTML = "";
    const { colors } = cfg();
    for (let i = 0; i < colors; i++) {
      const p = peg(i);
      const key = document.createElement("span");
      key.className = "key";
      key.textContent = String(i + 1);
      p.appendChild(key);
      p.addEventListener("click", () => pickColor(i));
      paletteEl.appendChild(p);
    }
  }

  function renderChances() {
    const { maxGuesses } = cfg();
    const used = state.history.length;
    chancesEl.innerHTML = "";
    for (let i = 0; i < maxGuesses; i++) {
      const d = document.createElement("span");
      d.className = "chance-dot" + (i < used ? " used" : "");
      chancesEl.appendChild(d);
    }
    const left = maxGuesses - used;
    chancesEl.classList.toggle("danger", !state.gameOver && left <= 2);
    chancesEl.title = `剩余 ${left} 次机会`;
  }

  function renderStats() {
    statsEl.textContent = `最佳 ${best() ?? "—"} 步 · 连胜 ${streak()}`;
  }

  function showBanner(text, color) {
    banner.textContent = text;
    banner.style.color = color || "";
    banner.classList.remove("show");
    void banner.offsetWidth;
    banner.classList.add("show");
  }

  // ===== 操作 =====
  function pickColor(colorIndex) {
    if (state.gameOver || colorIndex >= cfg().colors) return;
    const { pegs } = cfg();
    const idx = state.current.findIndex((c, i) => c === undefined && !state.locked[i]);
    if (idx === -1 || idx >= pegs) return;
    state.current[idx] = colorIndex;
    sound.pick(colorIndex);
    renderCurrent();
  }

  function clearAll() {
    if (state.gameOver) return;
    state.current = state.current.map((c, i) => (state.locked[i] ? c : undefined));
    renderCurrent();
  }

  function submitGuess() {
    if (state.gameOver) return;
    const { pegs, maxGuesses } = cfg();
    if (state.current.filter((c) => c !== undefined).length !== pegs) return;
    const guess = state.current.slice();
    const { blacks, whites } = scoreGuess(guess, state.secret);
    state.history.push({ guess, blacks, whites });
    state.current = Array(pegs).fill(undefined);
    const lockedKept = state.locked.slice();       // 保留提示锁定的位置
    state.current = state.current.map((c, i) => (lockedKept[i] ? state.secret[i] : c));
    sound.submit();
    renderHistory();
    renderCurrent();
    renderChances();

    if (blacks === pegs) {
      endGame(true);
    } else if (state.history.length >= maxGuesses) {
      endGame(false);
    } else if (blacks === pegs - 1) {
      showBanner("🔍 只差一颗了!");
      sound.near();
    }
  }

  function useHint() {
    if (state.gameOver || state.hintUsed) return;
    const { pegs } = cfg();
    const candidates = [];
    for (let i = 0; i < pegs; i++) {
      if (!state.locked[i]) candidates.push(i);
    }
    if (!candidates.length) return;
    const i = candidates[Math.floor(Math.random() * candidates.length)];
    state.locked[i] = true;
    state.current[i] = state.secret[i];
    state.hintUsed = true;
    hintBtn.disabled = true;
    hintBtn.textContent = "💡 已用";
    showBanner(`💡 第 ${i + 1} 位已锁定`);
    sound.hint();
    renderCurrent();
  }

  function endGame(won) {
    state.gameOver = true;
    renderSecret(true);
    renderCurrent();
    renderChances();
    hintBtn.disabled = true;

    const steps = state.history.length;
    if (won) {
      const b = best();
      const isNew = !b || steps < b;
      if (isNew) localStorage.setItem(bestKey(state.level), String(steps));
      localStorage.setItem(streakKey(state.level), String(streak() + 1));
      $("over-title").textContent = isNew ? "🎉 新纪录!密码破译" : "🎉 密码破译成功";
      $("over-msg").textContent = `用了 ${steps} 步${state.hintUsed ? "(含 1 次提示)" : ""}`;
      confetti();
      sound.win();
    } else {
      localStorage.setItem(streakKey(state.level), "0");
      $("over-title").textContent = "😵 机会用完";
      $("over-msg").textContent = "密码已在顶部揭示,再推理一次?";
      sound.lose();
    }
    $("over-steps").textContent = steps;
    $("over-best").textContent = best() ?? "—";
    $("over-streak").textContent = streak();
    renderStats();
    setTimeout(() => { ovOver.hidden = false; }, 750);
  }

  function confetti() {
    const layer = $("confetti");
    layer.innerHTML = "";
    for (let i = 0; i < 30; i++) {
      const bit = document.createElement("div");
      bit.className = "confetti-bit";
      bit.style.left = `${4 + Math.random() * 92}%`;
      bit.style.background = COLORS[Math.floor(Math.random() * COLORS.length)];
      bit.style.setProperty("--dx", `${(Math.random() - 0.5) * 120}px`);
      bit.style.setProperty("--rot", `${(Math.random() - 0.5) * 720}deg`);
      bit.style.setProperty("--dur", `${1.1 + Math.random() * 0.8}s`);
      bit.style.setProperty("--delay", `${Math.random() * 0.35}s`);
      layer.appendChild(bit);
    }
    setTimeout(() => { layer.innerHTML = ""; }, 2400);
  }

  // ===== 流程 =====
  function startNewGame() {
    const { pegs } = cfg();
    state.secret = Array.from({ length: pegs }, () => Math.floor(Math.random() * cfg().colors));
    state.current = Array(pegs).fill(undefined);
    state.locked = Array(pegs).fill(false);
    state.history = [];
    state.gameOver = false;
    state.hintUsed = false;
    hintBtn.disabled = false;
    hintBtn.textContent = "💡 提示 ×1";
    ovOver.hidden = true;
    renderSecret(false);
    renderHistory();
    renderPalette();
    renderCurrent();
    renderChances();
    renderStats();
  }

  function switchLevel(level) {
    if (level === state.level) return;
    state.level = level;
    localStorage.setItem(STORE_LEVEL, level);
    document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.level === level);
    });
    startNewGame();
  }

  // ===== 键盘 =====
  document.addEventListener("keydown", (e) => {
    if (!ovHelp.hidden) {
      if (e.key === "Escape" || e.key === "Enter") ovHelp.hidden = true;
      return;
    }
    if (!ovOver.hidden) {
      if (e.key === "Enter") startNewGame();
      return;
    }
    if (/^[1-8]$/.test(e.key)) {
      pickColor(Number(e.key) - 1);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      for (let i = state.current.length - 1; i >= 0; i--) {
        if (state.current[i] !== undefined && !state.locked[i]) {
          state.current[i] = undefined;
          renderCurrent();
          break;
        }
      }
    } else if (e.key === "Enter") {
      submitGuess();
    }
  });

  // ===== 事件 =====
  document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
    b.addEventListener("click", () => switchLevel(b.dataset.level));
  });
  $("btn-clear").addEventListener("click", clearAll);
  submitBtn.addEventListener("click", submitGuess);
  hintBtn.addEventListener("click", useHint);
  $("btn-again").addEventListener("click", startNewGame);
  $("btn-help").addEventListener("click", () => { ovHelp.hidden = false; });
  $("btn-help-close").addEventListener("click", () => { ovHelp.hidden = true; });
  $("btn-mute").addEventListener("click", () => {
    sound.muted = !sound.muted;
    localStorage.setItem(STORE_MUTE, sound.muted ? "1" : "0");
    $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";
  });
  $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";

  // ===== 启动 =====
  document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.level === state.level);
  });
  startNewGame();
})();
