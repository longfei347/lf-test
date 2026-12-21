/* 切水果 · 零依赖 Canvas 重写版
 * 原版问题:核心逻辑依赖 ajax.googleapis.com 的 jQuery/jQuery UI(国内不可达,
 * file:// 下必挂),全部水果/背景图片走 raw.githubusercontent.com(同样不可达),
 * 音效链接指向 GitHub 网页而非音频文件——三重外部依赖全断,表现为"没法玩"。
 * 重写特性:
 *  - 纯 Canvas + requestAnimationFrame,水果用系统 emoji 绘制,零外部资源
 *  - 真刀光:按住拖动划出渐隐轨迹,轨迹线段与水果圆相交才判定切开(不是 hover)
 *  - 水果从底部抛物线飞出、旋转;切开时裂成两半 + 果汁粒子飞溅
 *  - 连斩(一次挥刀 ≥3 个)额外加分;💣 炸弹扣命;✨金苹果 +5
 *  - 生命 ❤️×3,漏接落地扣命;难度随得分递增;最高分持久化;Web Audio 合成音效
 */
(() => {
  "use strict";

  const W = 800;
  const H = 520;
  const GRAVITY = 1300;            // px/s²
  const TRAIL_LIFE = 260;          // 刀光残留 ms
  const LIVES_MAX = 3;
  const STORE_BEST = "lf.fs.best";
  const STORE_MUTE = "lf.fs.muted";

  // 水果图鉴:e=emoji c=果汁色 r=半径 p=分值
  const FRUITS = [
    { e: "🍉", c: "#ff6b81", r: 38, p: 1 },
    { e: "🍎", c: "#ff5a5f", r: 30, p: 1 },
    { e: "🍊", c: "#ffa502", r: 30, p: 1 },
    { e: "🍋", c: "#ffd32a", r: 28, p: 1 },
    { e: "🍇", c: "#a55eea", r: 28, p: 1 },
    { e: "🍌", c: "#f9ca24", r: 28, p: 1 },
    { e: "🍓", c: "#ff4757", r: 24, p: 1 },
    { e: "🍑", c: "#ff7f50", r: 28, p: 1 },
    { e: "🥝", c: "#9acd32", r: 24, p: 1 },
    { e: "🍍", c: "#f6b93b", r: 34, p: 2 },
  ];
  const GOLDEN = { e: "🍏", c: "#ffd700", r: 27, p: 5 };
  const BOMB = { e: "💣", c: "#ff5252", r: 30, p: 0 };

  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);
  const scoreEl = $("score");
  const bestEl = $("best");
  const maxComboEl = $("max-combo");
  const livesEl = $("lives");
  const banner = $("banner");
  const hint = $("hint");
  const ovHelp = $("overlay-help");
  const ovOver = $("overlay-over");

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
    tone(freq, dur, type = "square", vol = 0.1, delay = 0, slide = 0) {
      const ac = this.ensure();
      if (!ac) return;
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    },
    slice() { this.tone(950, 0.06, "triangle", 0.05, 0, -520); this.tone(170, 0.08, "square", 0.08); },
    golden() { this.tone(1320, 0.1, "triangle", 0.12); this.tone(1760, 0.12, "triangle", 0.12, 0.09); },
    combo(n) { [660, 880, 1175].forEach((f, i) => this.tone(f + Math.min(n, 6) * 40, 0.09, "triangle", 0.12, i * 0.07)); },
    boom() { this.tone(95, 0.45, "sawtooth", 0.2, 0, -55); this.tone(52, 0.5, "square", 0.16); },
    miss() { this.tone(320, 0.12, "triangle", 0.07, 0, -110); this.tone(210, 0.14, "triangle", 0.07, 0.1, -70); },
    over() { [440, 330, 220].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.1, i * 0.14)); },
  };

  // ===== 状态 =====
  const state = {
    mode: "idle",          // idle | play | over
    score: 0,
    lives: LIVES_MAX,
    sliced: 0,
    maxCombo: 0,
    strokeCount: 0,        // 本次挥刀已切数
    isDown: false,
    fruits: [],            // {x,y,vx,vy,rot,vr,type,r,c,p,dead}
    halves: [],            // {x,y,vx,vy,rot,vr,type,r,c,side,life}
    juice: [],             // {x,y,vx,vy,r,c,life}
    trail: [],             // {x,y,t}
    spawnAcc: 0,
    shakeT: 0,
    flashA: 0,
  };
  const best = () => Number(localStorage.getItem(STORE_BEST) || 0);
  const level = () => 1 + Math.floor(state.score / 15);

  function updateHUD() {
    scoreEl.textContent = state.score;
    bestEl.textContent = best();
    maxComboEl.textContent = state.maxCombo;
    livesEl.textContent = "❤️".repeat(state.lives) + "🤍".repeat(LIVES_MAX - state.lives);
  }

  function showBanner(text, color) {
    banner.textContent = text;
    banner.style.color = color || "#ffc861";
    banner.classList.remove("show");
    void banner.offsetWidth;
    banner.classList.add("show");
  }

  // ===== 生成水果 =====
  function spawnFruit(forceType) {
    let type = forceType;
    if (!type) {
      const roll = Math.random();
      if (state.mode === "play" && state.score >= 6 && roll < bombChance()) type = BOMB;
      else if (state.mode === "play" && roll < bombChance() + 0.045) type = GOLDEN;
      else type = FRUITS[Math.floor(Math.random() * FRUITS.length)];
    }
    const x = W * (0.12 + Math.random() * 0.76);
    const lvl = state.mode === "play" ? level() : 1;
    let vy = -(880 + Math.random() * 260 + lvl * 16);
    vy = Math.max(vy, -1120);                       // 别飞出天外
    state.fruits.push({
      x, y: H + 40,
      vx: (W / 2 - x) * 0.5 + (Math.random() - 0.5) * 120,
      vy,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 4,
      type, r: type.r, c: type.c, p: type.p,
      dead: false,
    });
  }
  const bombChance = () => Math.min(0.22, 0.09 + level() * 0.012);

  function spawnWave() {
    if (state.mode === "idle") return spawnFruit();
    const n = 1 + (Math.random() < 0.42 ? 1 : 0) + (Math.random() < 0.16 ? 1 : 0);
    for (let i = 0; i < n; i++) spawnFruit();
  }

  function spawnInterval() {
    if (state.mode === "idle") return 1700;
    const base = Math.max(620, 1500 - 75 * level());
    return base * (0.85 + Math.random() * 0.3);
  }

  // ===== 切割 =====
  function pointSegDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
    const cx = ax + t * dx, cy = ay + t * dy;
    return Math.hypot(px - cx, py - cy);
  }

  function trySlice(ax, ay, bx, by) {
    if (Math.hypot(bx - ax, by - ay) < 4) return;   // 刀光只在移动中生效
    for (const f of state.fruits) {
      if (f.dead) continue;
      if (pointSegDist(f.x, f.y, ax, ay, bx, by) <= f.r * 0.95) sliceFruit(f, bx - ax, by - ay);
    }
    state.fruits = state.fruits.filter((f) => !f.dead);
  }

  function sliceFruit(f, sx, sy) {
    f.dead = true;
    const cutAng = Math.atan2(sy, sx);
    spawnHalves(f, cutAng);
    spawnJuice(f);

    if (f.type === BOMB) return bombHit();
    state.score += f.p;
    state.sliced++;
    state.strokeCount++;
    if (f.type === GOLDEN) {
      showBanner("✨ 金苹果 +5");
      sound.golden();
    } else {
      sound.slice();
    }
    if (state.strokeCount >= 3) {
      state.score += 2;
      if (state.strokeCount > state.maxCombo) state.maxCombo = state.strokeCount;
      showBanner(`🔪 ${state.strokeCount} 连斩!额外 +2`);
      sound.combo(state.strokeCount);
    }
    updateHUD();
  }

  function spawnHalves(f, cutAng) {
    if (f.type === BOMB) return;                    // 炸弹是爆开,不裂半
    const perp = cutAng + Math.PI / 2;
    const kick = 130 + Math.random() * 80;
    for (const side of [0, 1]) {
      const dir = side === 0 ? 1 : -1;
      state.halves.push({
        x: f.x + Math.cos(perp) * dir * 6,
        y: f.y + Math.sin(perp) * dir * 6,
        vx: f.vx * 0.4 + Math.cos(perp) * dir * kick,
        vy: f.vy * 0.35 + Math.sin(perp) * dir * kick - 60,
        rot: f.rot,
        vr: f.vr + dir * (1.5 + Math.random() * 2),
        type: f.type, r: f.r, c: f.c,
        side, cutAng,
        life: 1,
      });
    }
  }

  function spawnJuice(f) {
    const n = f.type === BOMB ? 0 : 12;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 240;
      state.juice.push({
        x: f.x, y: f.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        r: 2 + Math.random() * 4,
        c: f.c,
        life: 0.55 + Math.random() * 0.3,
      });
    }
  }

  function bombHit() {
    state.lives--;
    state.shakeT = 1;
    state.flashA = 0.5;
    sound.boom();
    showBanner("💣 炸弹!-1 生命", "#ff7b72");
    updateHUD();
    if (state.lives <= 0) gameOver();
  }

  function missFruit() {
    state.lives--;
    state.shakeT = 0.35;
    sound.miss();
    showBanner("哎呀,漏了一个 -1❤️", "#ff7b72");
    updateHUD();
    if (state.lives <= 0) gameOver();
  }

  // ===== 流程 =====
  function startGame(keepFruits) {
    state.score = 0;
    state.lives = LIVES_MAX;
    state.sliced = 0;
    state.maxCombo = 0;
    state.strokeCount = 0;
    state.mode = "play";
    state.spawnAcc = 0;
    if (!keepFruits) {
      state.fruits = [];
      state.halves = [];
      state.juice = [];
    }
    ovOver.hidden = true;
    hint.classList.add("gone");
    updateHUD();
    spawnWave();
  }

  function gameOver() {
    state.mode = "over";
    state.isDown = false;
    state.trail = [];
    const isNew = state.score > best();
    if (isNew) localStorage.setItem(STORE_BEST, String(state.score));
    $("over-score").textContent = state.score;
    $("over-best").textContent = best();
    $("over-combo").textContent = state.maxCombo;
    $("over-title").textContent = isNew ? "🎉 新纪录!" : "本局结束";
    ovOver.hidden = false;
    updateHUD();
    sound.over();
  }

  // ===== 输入 =====
  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }

  canvas.addEventListener("pointerdown", (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件可忽略 */ }
    const p = canvasPos(e);
    state.isDown = true;
    state.strokeCount = 0;
    state.trail = [{ x: p.x, y: p.y, t: performance.now() }];
    if (state.mode === "idle") startGame(true);     // 第一刀开局,场上水果保留
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!state.isDown) return;
    const p = canvasPos(e);
    const last = state.trail[state.trail.length - 1];
    state.trail.push({ x: p.x, y: p.y, t: performance.now() });
    if (state.mode === "play" && last) trySlice(last.x, last.y, p.x, p.y);
  });

  const endStroke = () => {
    state.isDown = false;
    state.strokeCount = 0;
  };
  canvas.addEventListener("pointerup", endStroke);
  canvas.addEventListener("pointercancel", endStroke);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ===== 绘制 =====
  const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

  function drawEmoji(e, size) {
    ctx.font = `${Math.round(size)}px ${EMOJI_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(e, 0, 0);
  }

  function render(now) {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (state.shakeT > 0) {
      ctx.translate((Math.random() * 2 - 1) * 11 * state.shakeT, (Math.random() * 2 - 1) * 9 * state.shakeT);
    }

    // 果汁粒子
    for (const j of state.juice) {
      ctx.globalAlpha = Math.max(0, Math.min(1, j.life / 0.5));
      ctx.fillStyle = j.c;
      ctx.beginPath();
      ctx.arc(j.x, j.y, j.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 切开的半边水果
    for (const h of state.halves) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, h.life * 1.6);
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);
      const s = h.r * 1.25;
      ctx.beginPath();
      ctx.rect(-s, h.side === 0 ? -s : 0, s * 2, s);
      ctx.clip();
      drawEmoji(h.type.e, h.r * 2.05);
      ctx.restore();
    }

    // 整水果
    for (const f of state.fruits) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      drawEmoji(f.type.e, f.r * 2.05);
      ctx.restore();
    }

    // 炸弹红闪
    if (state.flashA > 0) {
      ctx.globalAlpha = state.flashA;
      ctx.fillStyle = "#ff3b30";
      ctx.fillRect(-20, -20, W + 40, H + 40);
      ctx.globalAlpha = 1;
    }

    // 刀光(两层:光晕 + 亮芯)
    const pts = state.trail;
    if (state.isDown && pts.length > 1) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const pass of [[2.4, "rgba(255,214,150,0.25)"], [1, "rgba(255,255,255,0.9)"]]) {
        for (let i = 1; i < pts.length; i++) {
          const age = now - pts[i].t;
          if (age > TRAIL_LIFE) continue;
          const a = 1 - age / TRAIL_LIFE;
          const w = (2 + 6 * (i / pts.length)) * pass[0];
          ctx.strokeStyle = pass[1];
          ctx.globalAlpha = a;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  // ===== 主循环 =====
  function loop(now) {
    const dt = Math.min(50, now - (loop.last || now));
    loop.last = now;

    if (state.mode !== "over") {
      state.spawnAcc += dt;
      if (state.spawnAcc >= spawnInterval()) {
        state.spawnAcc = 0;
        spawnWave();
      }
    }

    const s = dt / 1000;
    for (const f of state.fruits) {
      f.vy += GRAVITY * s;
      f.x += f.vx * s;
      f.y += f.vy * s;
      f.rot += f.vr * s;
    }
    // 落出底部 = 漏接
    for (const f of state.fruits) {
      if (!f.dead && f.y - f.r > H + 30) {
        f.dead = true;
        if (state.mode === "play" && f.type !== BOMB) missFruit();
      }
    }
    state.fruits = state.fruits.filter((f) => !f.dead);

    for (const h of state.halves) {
      h.vy += GRAVITY * s;
      h.x += h.vx * s;
      h.y += h.vy * s;
      h.rot += h.vr * s;
      h.life -= s * 0.9;
    }
    state.halves = state.halves.filter((h) => h.life > 0 && h.y < H + 80);

    for (const j of state.juice) {
      j.vy += GRAVITY * 0.8 * s;
      j.x += j.vx * s;
      j.y += j.vy * s;
      j.life -= s;
    }
    state.juice = state.juice.filter((j) => j.life > 0);

    state.shakeT = Math.max(0, state.shakeT - dt / 380);
    state.flashA = Math.max(0, state.flashA - dt / 500);
    state.trail = state.trail.filter((p) => now - p.t <= TRAIL_LIFE);

    render(now);
    requestAnimationFrame(loop);
  }

  // ===== 按钮 =====
  $("btn-restart").addEventListener("click", () => startGame(false));
  $("btn-again").addEventListener("click", () => startGame(false));
  $("btn-help").addEventListener("click", () => { ovHelp.hidden = false; });
  $("btn-help-close").addEventListener("click", () => { ovHelp.hidden = true; });
  $("btn-mute").addEventListener("click", () => {
    sound.muted = !sound.muted;
    localStorage.setItem(STORE_MUTE, sound.muted ? "1" : "0");
    $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";
  });
  $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";

  // ===== 启动 =====
  updateHUD();
  spawnWave();
  requestAnimationFrame(loop);
})();
