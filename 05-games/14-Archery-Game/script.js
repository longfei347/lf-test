/* 射箭 · 零依赖 Canvas 重写版
 * 原版问题:核心射箭逻辑依赖托管在个人 S3 上的 GSAP 付费插件
 * (MorphSVGPlugin,协议相对 URL,file:// 下必挂,国内网络不可达),
 * 脚本加载失败时松手即抛 ReferenceError —— 表现为"没法玩"。
 * 重写特性:
 *  - 纯 Canvas + requestAnimationFrame 固定步长物理(抛物线 + 风力),零外部依赖
 *  - 弹弓式拉弓:按住向左下拖拽,拖得越远力度越大;虚线弹道预览(不含风,风力靠自己估)
 *  - 环带计分:靶心 +50 / 内环 +30 / 外环 +10,连续靶心额外 +10×(连击-1)
 *  - 每局 10 支箭,命中后靶子换位置;风力每局随机;最高分持久化
 *  - 中文界面与玩法说明、Web Audio 音效、鼠标/触屏统一 Pointer 输入
 */
(() => {
  "use strict";

  // ===== 常量(逻辑坐标 1000×420) =====
  const W = 1000;
  const H = 420;
  const GROUND = 368;
  const PIVOT = { x: 100, y: 250 };     // 弓的位置
  const MAX_PULL = 60;                  // 最大拉弓距离
  const GRAVITY = 0.5;                  // 每步重力
  const ARROWS_PER_GAME = 10;
  const RING = { bullseye: 9, inner: 22, outer: 36 };
  const STORE_BEST = "lf.archery.best";
  const STORE_MUTE = "lf.archery.muted";

  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);
  const scoreEl = $("score");
  const bestEl = $("best");
  const arrowsEl = $("arrows-left");
  const windEl = $("wind");
  const banner = $("banner");
  const ovStart = $("overlay-start");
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
    draw() { this.tone(160, 0.05, "triangle", 0.06); },
    shoot() { this.tone(500, 0.1, "triangle", 0.1, 0, -320); },
    hit() { this.tone(220, 0.1, "square", 0.12); this.tone(440, 0.08, "triangle", 0.1, 0.08); },
    bullseye() { [660, 880, 1175].forEach((f, i) => this.tone(f, 0.1, "triangle", 0.13, i * 0.08)); },
    miss() { this.tone(150, 0.16, "sawtooth", 0.08, 0, -60); },
  };

  // ===== 状态 =====
  const state = {
    mode: "ready",            // ready | aiming | flying | over
    started: false,           // 本局是否已开始(区分"首箭自动开始"与"两箭之间")
    score: 0,
    hits: 0,
    arrowsLeft: ARROWS_PER_GAME,
    combo: 0,
    wind: 0,
    dragStart: null,          // 按下点
    pull: { x: 0, y: 0 },     // 当前拉弓向量(按下点 → 当前点)
    arrow: null,              // {x, y, vx, vy, trail: []}
    target: { x: 900, y: 250, wobble: 0 },
    stuck: [],                // 插在靶上的箭 {dx, dy, angle}
    prevTipX: 0,
  };

  const best = () => Number(localStorage.getItem(STORE_BEST) || 0);

  function rollWind() {
    const w = (Math.random() * 2 - 1) * 0.035;
    state.wind = w;
    const level = Math.abs(w);
    const dir = w > 0 ? "→" : "←";
    windEl.textContent = level < 0.005 ? "无" : `${dir} ${level < 0.018 ? "弱" : "强"}`;
  }

  function moveTarget() {
    state.target.x = 870 + Math.random() * 60;
    state.target.y = 120 + Math.random() * 200;
    state.stuck = [];
  }

  function updateHUD() {
    scoreEl.textContent = state.score;
    bestEl.textContent = best();
    arrowsEl.textContent = state.arrowsLeft;
  }

  function showBanner(text, color) {
    banner.textContent = text;
    banner.style.color = color || "#ffd76e";
    banner.classList.remove("show");
    void banner.offsetWidth;
    banner.classList.add("show");
  }

  // ===== 输入(鼠标/触屏统一 Pointer) =====
  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (state.mode === "over") return;
    if (state.mode === "flying") return;        // 箭在飞时不允许拉弓
    if (!state.started) startGame();            // 仅首箭前自动开始
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件无激活指针时可忽略 */ }
    state.dragStart = canvasPos(e);
    state.pull = { x: 0, y: 0 };
    state.mode = "aiming";
    sound.draw();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (state.mode !== "aiming" || !state.dragStart) return;
    const p = canvasPos(e);
    let dx = p.x - state.dragStart.x;
    let dy = p.y - state.dragStart.y;
    const len = Math.hypot(dx, dy);
    if (len > MAX_PULL) { dx = dx / len * MAX_PULL; dy = dy / len * MAX_PULL; }
    state.pull = { x: dx, y: dy };
  });

  function releasePointer() {
    if (state.mode !== "aiming") return;
    const pull = state.pull;
    const power = Math.hypot(pull.x, pull.y);
    if (power < 10) {                          // 误触:取消,不浪费箭
      state.mode = "ready";
      state.dragStart = null;
      return;
    }
    // 弹弓:向左下拉 → 朝右上射
    const dir = { x: -pull.x / power, y: -pull.y / power };
    const speed = 9 + (power / MAX_PULL) * 12; // 9 ~ 21
    state.arrow = {
      x: PIVOT.x, y: PIVOT.y,
      vx: dir.x * speed, vy: dir.y * speed,
      trail: [],
    };
    state.prevTipX = state.arrow.x;
    state.mode = "flying";
    state.dragStart = null;
    sound.shoot();
  }

  canvas.addEventListener("pointerup", releasePointer);
  canvas.addEventListener("pointercancel", () => {
    if (state.mode === "aiming") { state.mode = "ready"; state.dragStart = null; }
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ===== 物理推进(固定步长,与渲染解耦) =====
  function stepArrow() {
    const a = state.arrow;
    if (!a) return;
    a.vx += state.wind;
    a.vy += GRAVITY;
    a.x += a.vx;
    a.y += a.vy;
    a.trail.push({ x: a.x, y: a.y });
    if (a.trail.length > 26) a.trail.shift();

    const t = state.target;
    // 跨过靶面 x:判定命中环带(按插值 y 与靶心的垂直距离)
    if (state.prevTipX < t.x && a.x >= t.x) {
      const k = (t.x - state.prevTipX) / (a.x - state.prevTipX);
      const yAt = a.y - a.vy * (1 - k);
      const dy = Math.abs(yAt - t.y);
      if (dy <= RING.outer) return resolveHit(dy, yAt);
    }
    state.prevTipX = a.x;

    if (a.y >= GROUND) return resolveMiss();
    if (a.x > W + 120 || a.x < -120) return resolveMiss();
  }

  function resolveHit(dy, yAt) {
    const a = state.arrow;
    const t = state.target;
    state.stuck.push({ dx: 0, dy: yAt - t.y, angle: Math.atan2(a.vy, a.vx) });
    state.arrow = null;
    state.hits++;

    let pts;
    let text;
    if (dy <= RING.bullseye) {
      state.combo++;
      pts = 50 + (state.combo > 1 ? 10 * (state.combo - 1) : 0);
      text = state.combo > 1 ? `🎯 靶心!连击 ×${state.combo} +${pts}` : "🎯 靶心!+50";
      sound.bullseye();
    } else if (dy <= RING.inner) {
      state.combo = 0;
      pts = 30;
      text = "👍 内环 +30";
      sound.hit();
    } else {
      state.combo = 0;
      pts = 10;
      text = "🟠 外环 +10";
      sound.hit();
    }
    state.score += pts;
    showBanner(text, dy <= RING.bullseye ? "#ffd76e" : "#7ee0ff");
    t.wobble = 1;                              // 中靶晃动
    moveTarget();
    afterShot();
  }

  function resolveMiss() {
    state.arrow = null;
    state.combo = 0;
    sound.miss();
    showBanner("💨 脱靶…", "#f87171");
    afterShot();
  }

  function afterShot() {
    state.arrowsLeft--;
    updateHUD();
    if (state.arrowsLeft <= 0) {
      state.mode = "over";
      const isNew = state.score > best();
      if (isNew) localStorage.setItem(STORE_BEST, String(state.score));
      $("over-score").textContent = state.score;
      $("over-best").textContent = best();
      $("over-hits").textContent = `${state.hits}/${ARROWS_PER_GAME}`;
      $("new-record").hidden = !isNew;
      ovOver.hidden = false;
      updateHUD();
    } else {
      state.mode = "ready";
    }
  }

  // ===== 绘制 =====
  function drawBackground() {
    // 星空 + 地面
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    for (let i = 0; i < 40; i++) {
      const x = (i * 137) % W;
      const y = (i * 89) % 300;
      ctx.globalAlpha = 0.15 + 0.25 * Math.abs(Math.sin(performance.now() / 900 + i));
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#0a0f1a";
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.strokeStyle = "rgba(120,160,220,0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND);
    ctx.lineTo(W, GROUND);
    ctx.stroke();
    // 风向示意(右上角箭头)
    if (Math.abs(state.wind) > 0.005) {
      const cx = W - 120, cy = 40, len = state.wind * 600;
      ctx.strokeStyle = "rgba(255,215,110,0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - len / 2, cy);
      ctx.lineTo(cx + len / 2, cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + len / 2, cy);
      ctx.lineTo(cx + len / 2 - Math.sign(len) * 7, cy - 4);
      ctx.lineTo(cx + len / 2 - Math.sign(len) * 7, cy + 4);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,215,110,0.55)";
      ctx.fill();
    }
  }

  function drawTarget() {
    const t = state.target;
    const wob = Math.sin(performance.now() / 60) * t.wobble * 4;
    t.wobble = Math.max(0, t.wobble - 0.02);
    ctx.save();
    ctx.translate(t.x + wob, t.y);
    // 支杆
    ctx.strokeStyle = "#5a6a86";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, RING.outer);
    ctx.lineTo(0, GROUND - t.y);
    ctx.stroke();
    // 环带(侧面视角为竖椭圆)
    const rings = [
      { r: RING.outer, fill: "#f5f0e8" },
      { r: (RING.outer + RING.inner) / 2, fill: "#f4531c" },
      { r: (RING.inner + RING.bullseye) / 2, fill: "#f5f0e8" },
      { r: RING.bullseye, fill: "#f4531c" },
    ];
    rings.forEach(({ r, fill }) => {
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, r, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    });
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, RING.outer, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    // 插在靶上的箭
    state.stuck.forEach((s) => {
      ctx.save();
      ctx.translate(0, s.dy);
      ctx.rotate(s.angle);
      drawArrowShape(false);
      ctx.restore();
    });
    ctx.restore();
  }

  function drawArrowShape() {
    ctx.strokeStyle = "#c9d4e4";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-58, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();
    // 箭头
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-2, -4);
    ctx.lineTo(-2, 4);
    ctx.closePath();
    ctx.fillStyle = "#c9d4e4";
    ctx.fill();
    // 尾羽
    ctx.strokeStyle = "#88ce02";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-58, 0); ctx.lineTo(-64, -5);
    ctx.moveTo(-54, 0); ctx.lineTo(-60, -5);
    ctx.moveTo(-58, 0); ctx.lineTo(-64, 5);
    ctx.moveTo(-54, 0); ctx.lineTo(-60, 5);
    ctx.stroke();
  }

  function drawBow() {
    const pull = state.pull;
    const power = Math.hypot(pull.x, pull.y);
    let angle = 0;
    if (state.mode === "aiming" && power > 4) {
      angle = Math.atan2(-pull.y, -pull.x);
    }
    ctx.save();
    ctx.translate(PIVOT.x, PIVOT.y);

    // 弓身
    ctx.save();
    ctx.rotate(angle);
    ctx.strokeStyle = "#88ce02";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(14, 0, 46, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    // 弦(随拉力后弯)
    const nock = state.mode === "aiming" ? -Math.min(power, MAX_PULL) : 4;
    ctx.strokeStyle = "#dfe7f2";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14 + Math.cos(-Math.PI * 0.42) * 46, Math.sin(-Math.PI * 0.42) * 46);
    ctx.lineTo(nock, 0);
    ctx.lineTo(14 + Math.cos(Math.PI * 0.42) * 46, Math.sin(Math.PI * 0.42) * 46);
    ctx.stroke();
    // 搭在弦上的箭
    ctx.save();
    ctx.translate(nock, 0);
    drawArrowShape();
    ctx.restore();
    ctx.restore();

    // 弓架(装饰小杆)
    ctx.strokeStyle = "rgba(120,160,220,0.4)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, GROUND - PIVOT.y);
    ctx.stroke();
    ctx.restore();

    // 弹道预览(不含风:风要自己体会)
    if (state.mode === "aiming" && power > 10) {
      const dir = { x: -pull.x / power, y: -pull.y / power };
      const speed = 9 + (power / MAX_PULL) * 12;
      let px = PIVOT.x, py = PIVOT.y;
      let vx = dir.x * speed, vy = dir.y * speed;
      ctx.fillStyle = "rgba(126,224,255,0.8)";
      for (let i = 0; i < 55; i++) {
        vy += GRAVITY;
        px += vx;
        py += vy;
        if (py > GROUND || px > W) break;
        if (i % 4 === 0) {
          ctx.globalAlpha = 0.75 * (1 - i / 60);
          ctx.beginPath();
          ctx.arc(px, py, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      // 力度条
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      ctx.fillRect(PIVOT.x - 40, PIVOT.y + 70, 80, 6);
      ctx.fillStyle = "#88ce02";
      ctx.fillRect(PIVOT.x - 40, PIVOT.y + 70, 80 * Math.min(1, power / MAX_PULL), 6);
    }
  }

  function drawFlyingArrow() {
    const a = state.arrow;
    if (!a) return;
    // 尾迹
    a.trail.forEach((p, i) => {
      ctx.globalAlpha = (i / a.trail.length) * 0.4;
      ctx.fillStyle = "#7ee0ff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(Math.atan2(a.vy, a.vx));
    drawArrowShape();
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);   // 每帧先清空画布,否则旧帧残留叠加成重影
    drawBackground();
    drawTarget();
    drawBow();
    drawFlyingArrow();
  }

  // ===== 主循环(固定步长物理) =====
  let acc = 0;
  function loop(now) {
    const dt = Math.min(50, now - (loop.last || now));
    loop.last = now;
    if (state.mode === "flying") {
      acc += dt;
      const STEP = 1000 / 60;
      let n = 0;
      while (acc >= STEP && n < 5) {
        stepArrow();
        acc -= STEP;
        n++;
        if (state.mode !== "flying") { acc = 0; break; }
      }
    } else {
      acc = 0;
    }
    render();
    requestAnimationFrame(loop);
  }

  // ===== 流程 =====
  function startGame() {
    state.score = 0;
    state.hits = 0;
    state.arrowsLeft = ARROWS_PER_GAME;
    state.combo = 0;
    state.arrow = null;
    state.stuck = [];
    state.started = true;
    state.target = { x: 900, y: 250, wobble: 0 };
    rollWind();
    ovStart.hidden = true;
    ovOver.hidden = true;
    state.mode = "ready";
    updateHUD();
  }

  // 游戏中打开说明:继续时只关闭面板,不重置本局
  let helpMidGame = false;
  function onStartClick() {
    if (helpMidGame) {
      helpMidGame = false;
      ovStart.hidden = true;
      $("btn-start").textContent = "开 始 射 箭";
      return;
    }
    startGame();
  }
  $("btn-start").addEventListener("click", onStartClick);
  $("btn-again").addEventListener("click", startGame);
  $("btn-help").addEventListener("click", () => {
    if (state.mode === "over") return;
    helpMidGame = state.started;               // 未开局:说明后按钮=开始;已开局:按钮=继续
    ovStart.hidden = false;
    $("btn-start").textContent = helpMidGame ? "继 续" : "开 始 射 箭";
    state.mode = "ready";
    state.arrow = null;
  });
  $("btn-mute").addEventListener("click", () => {
    sound.muted = !sound.muted;
    localStorage.setItem(STORE_MUTE, sound.muted ? "1" : "0");
    $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";
  });
  $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";

  // ===== 启动 =====
  updateHUD();
  rollWind();
  requestAnimationFrame(loop);
})();
