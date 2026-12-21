/*
 * 太空侵略者(增强版)
 * 原版问题:
 *  - 界面全英文,外链 Google Fonts 与外链 favicon(国内不可达);
 *  - 难度选择不记忆、无任何成绩记录;
 *  - 「下一波」按钮靠读取按钮文字判断,逻辑脆弱;
 *  - 外星人触底/生命归零后当帧循环未中止,可能重复结算;
 *  - 打开帮助面板时游戏不暂停,看着说明就会被击落;
 *  - 敌方开火概率按"每只外星人每帧"计算,难度高时弹幕爆炸式失控;
 *  - 逻辑全部绑定 60fps 帧计数,高刷新率屏幕上整体加速。
 * 增强:
 *  - 三档难度(编队规模/移速/敌弹频率/生命),选择记忆在 localStorage;
 *  - 各难度最高分纪录(lf.spaceinvaders.best.<diff>),终局破纪录 🎉 提示;
 *  - dt 时间步进(高刷屏速度一致),打开说明自动暂停,切走标签页重置按键;
 *  - 敌方开火改为"每帧按总概率随机选一只",弹幕密度与编队人数解耦;
 *  - 按行计分(越靠上分越高),受击后短暂无敌闪烁;
 *  - Web Audio 合成音效(射击/命中/受击/过关),🔊 开关并记忆设置。
 */
(() => {
  "use strict";

  const LEVELS = {
    easy:   { rows: 3, cols: 8,  speed: 0.6, lives: 3, fireRate: 0.02,  bulletV: 4.2, label: "简单" },
    medium: { rows: 4, cols: 10, speed: 0.9, lives: 3, fireRate: 0.035, bulletV: 4.8, label: "中等" },
    hard:   { rows: 5, cols: 11, speed: 1.3, lives: 2, fireRate: 0.05,  bulletV: 5.4, label: "困难" },
  };
  const KEY = "lf.spaceinvaders";
  const bestKey = (d) => KEY + ".best." + d;

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  let level = localStorage.getItem(KEY + ".diff");
  if (!LEVELS[level]) level = "easy";
  let soundOn = localStorage.getItem(KEY + ".sound") !== "0";
  const cfg = () => LEVELS[level];

  const canvas = $("#gameCanvas");
  const ctx = canvas.getContext("2d");
  const hudEl = $("#hud");
  const resultOverlay = $("#resultOverlay");
  const playAgainBtn = $("#playAgainBtn");

  /* ---------- 音效:Web Audio 合成,零外部文件 ---------- */
  let audioCtx = null;
  function beep(freq, dur, type, vol, slideTo) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (e) { /* 无音频环境时静默 */ }
  }
  const sfx = {
    shoot: () => beep(880, 0.06, "square", 0.03, 440),
    kill:  () => beep(320, 0.07, "sawtooth", 0.05, 120),
    hurt:  () => beep(140, 0.25, "sawtooth", 0.07, 50),
    wave:  () => {
      beep(523, 0.09, "square", 0.05);
      setTimeout(() => beep(659, 0.09, "square", 0.05), 110);
      setTimeout(() => beep(784, 0.14, "square", 0.05), 220);
    },
  };

  /* ---------- 游戏状态 ---------- */
  const state = {
    score: 0,
    lives: 3,
    wave: 1,
    running: false,          // 本波是否进行中
    paused: false,           // 帮助面板打开时暂停
    resultMode: null,        // 终局类型:'over' 真结束 | 'wave' 过一波 | null
    ship: { x: 220, y: 520, w: 40, h: 16 },
    bullets: [],
    enemyBullets: [],
    aliens: [],
    bunkers: [],
    dir: 1,
    stepTimer: 0,
    shootCooldown: 0,
    invuln: 0,               // 受击后无敌剩余帧数(60fps 单位)
    keys: { left: false, right: false },
  };

  function createAliens() {
    const { rows, cols } = cfg();
    const aliens = [];
    const gapX = Math.min(42, (canvas.width - 40) / cols);
    const startX = (canvas.width - cols * gapX) / 2 + 10;
    const dropY = Math.min(state.wave - 1, 6) * 8; // 波次越高出生越低,封顶防触底
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        aliens.push({
          x: startX + c * gapX,
          y: 40 + r * 36 + dropY,
          w: 28,
          h: 20,
          alive: true,
          pts: (rows - r) * 10, // 越靠上分越高
        });
      }
    }
    return aliens;
  }

  function createBunkers() {
    const bunkers = [];
    [70, 200, 330].forEach((bx) => {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
          if (r === 2 && c > 0 && c < 4) continue; // 底部留门
          bunkers.push({ x: bx + c * 12, y: 440 + r * 10, w: 11, h: 9, hp: 3 });
        }
      }
    });
    return bunkers;
  }

  const aliveAliens = () => state.aliens.filter((a) => a.alive);

  function hit(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function updateHud() {
    const lives = "❤".repeat(Math.max(0, state.lives)) || "—";
    hudEl.textContent = "得分 " + state.score + " · 生命 " + lives + " · 波次 " + state.wave;
  }

  function refreshBest() {
    $$("[data-best]").forEach((el) => {
      const v = localStorage.getItem(bestKey(el.dataset.best));
      el.textContent = v ? "🏆 最高分 " + v : "尚无纪录";
    });
  }

  function firePlayer() {
    if (state.shootCooldown > 0 || !state.running || state.paused) return;
    state.bullets.push({ x: state.ship.x + state.ship.w / 2 - 2, y: state.ship.y, w: 4, h: 10, vy: -8 });
    state.shootCooldown = 12;
    sfx.shoot();
  }

  function resetRound(full) {
    if (full) {
      state.score = 0;
      state.lives = cfg().lives;
      state.wave = 1;
    }
    state.ship.x = canvas.width / 2 - state.ship.w / 2;
    state.bullets = [];
    state.enemyBullets = [];
    state.aliens = createAliens();
    state.bunkers = createBunkers();
    state.dir = 1;
    state.stepTimer = 0;
    state.shootCooldown = 0;
    state.invuln = 0;
    state.running = true;
    state.resultMode = null;
    updateHud();
    resultOverlay.classList.add("hidden");
  }

  function endRun(waveCleared) {
    state.running = false;
    $("#recordLine").classList.add("hidden");
    if (waveCleared) {
      state.resultMode = "wave";
      $("#resultTitle").textContent = "第 " + state.wave + " 波肃清!";
      $("#resultMsg").textContent = "得分 " + state.score + ",下一波更快";
      playAgainBtn.textContent = "下一波 ▶";
      sfx.wave();
    } else {
      state.resultMode = "over";
      const prev = Number(localStorage.getItem(bestKey(level))) || 0;
      const isRecord = state.score > prev;
      if (isRecord) localStorage.setItem(bestKey(level), state.score);
      $("#resultTitle").textContent = "游戏结束";
      $("#resultMsg").textContent = "得分 " + state.score + " · 抵达第 " + state.wave + " 波";
      $("#recordLine").classList.toggle("hidden", !isRecord);
      playAgainBtn.textContent = "再来一局";
      sfx.hurt();
      if (isRecord) setTimeout(sfx.wave, 300);
    }
    resultOverlay.classList.remove("hidden");
  }

  /* ---------- 主循环:dt 归一化到 60fps 帧数,帧率无关 ---------- */
  let rafId = null;
  let lastTs = 0;

  function loop(ts) {
    const dt = Math.min((ts - lastTs) / (1000 / 60), 3);
    lastTs = ts;
    update(dt);
    draw();
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (rafId != null) return;
    lastTs = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function update(dt) {
    if (!state.running || state.paused) return;
    const c = cfg();
    const speed = c.speed * (1 + (state.wave - 1) * 0.15);

    if (state.keys.left) state.ship.x -= 5 * dt;
    if (state.keys.right) state.ship.x += 5 * dt;
    state.ship.x = Math.max(8, Math.min(canvas.width - state.ship.w - 8, state.ship.x));
    if (state.shootCooldown > 0) state.shootCooldown -= dt;
    if (state.invuln > 0) state.invuln -= dt;

    // 编队横移,触边整体下压
    state.stepTimer += dt;
    if (state.stepTimer >= Math.max(18, 40 - speed * 10)) {
      state.stepTimer = 0;
      const living = aliveAliens();
      let hitEdge = false;
      living.forEach((a) => {
        a.x += state.dir * 12 * Math.min(speed, 2);
        if (a.x < 8 || a.x + a.w > canvas.width - 8) hitEdge = true;
      });
      if (hitEdge) {
        state.dir *= -1;
        living.forEach((a) => { a.y += 16; });
      }
    }

    // 敌方开火:每帧按总概率随机选一只存活外星人,密度与人数解耦
    if (Math.random() < c.fireRate * (1 + (state.wave - 1) * 0.12) * dt) {
      const living = aliveAliens();
      if (living.length) {
        const a = living[(Math.random() * living.length) | 0];
        state.enemyBullets.push({ x: a.x + a.w / 2 - 2, y: a.y + a.h, w: 4, h: 10, vy: c.bulletV + speed });
      }
    }

    // 外星人触底判负,当帧立即中止
    if (aliveAliens().some((a) => a.y + a.h >= state.ship.y)) {
      endRun(false);
      return;
    }

    state.bullets.forEach((b) => { b.y += b.vy * dt; });
    state.enemyBullets.forEach((b) => { b.y += b.vy * dt; });

    // 我方子弹 vs 外星人 / 掩体
    state.bullets = state.bullets.filter((b) => {
      if (b.y + b.h < 0) return false;
      for (const a of state.aliens) {
        if (a.alive && hit(b, a)) {
          a.alive = false;
          state.score += a.pts;
          updateHud();
          sfx.kill();
          return false;
        }
      }
      for (const bk of state.bunkers) {
        if (bk.hp > 0 && hit(b, bk)) {
          bk.hp--;
          return false;
        }
      }
      return true;
    });

    // 敌方子弹 vs 飞船(无敌期穿过)/ 掩体
    state.enemyBullets = state.enemyBullets.filter((b) => {
      if (b.y > canvas.height) return false;
      if (state.invuln <= 0 && hit(b, state.ship)) {
        state.lives--;
        updateHud();
        state.invuln = 100;
        if (state.lives <= 0) endRun(false);
        return false;
      }
      for (const bk of state.bunkers) {
        if (bk.hp > 0 && hit(b, bk)) {
          bk.hp--;
          return false;
        }
      }
      return true;
    });
    if (!state.running) return; // 上方可能已触发终局

    if (aliveAliens().length === 0) endRun(true);
  }

  function draw() {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 星空
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    for (let i = 0; i < 40; i++) {
      ctx.fillRect((i * 97) % canvas.width, (i * 53) % canvas.height, 2, 2);
    }

    // 掩体(血量越高越绿)
    state.bunkers.forEach((bk) => {
      if (bk.hp <= 0) return;
      ctx.fillStyle = bk.hp === 3 ? "#22c55e" : bk.hp === 2 ? "#84cc16" : "#a3e635";
      ctx.fillRect(bk.x, bk.y, bk.w, bk.h);
    });

    // 外星人
    state.aliens.forEach((a) => {
      if (!a.alive) return;
      ctx.fillStyle = "#a855f7";
      ctx.fillRect(a.x, a.y, a.w, a.h);
      ctx.fillStyle = "#e9d5ff";
      ctx.fillRect(a.x + 6, a.y + 6, 6, 6);
      ctx.fillRect(a.x + 16, a.y + 6, 6, 6);
    });

    // 飞船(无敌期闪烁)
    if (!(state.invuln > 0 && Math.floor(state.invuln / 8) % 2 === 0)) {
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(state.ship.x, state.ship.y, state.ship.w, state.ship.h);
      ctx.fillRect(state.ship.x + 14, state.ship.y - 8, 12, 8);
    }

    // 子弹
    ctx.fillStyle = "#f8fafc";
    state.bullets.forEach((b) => ctx.fillRect(b.x, b.y, b.w, b.h));
    ctx.fillStyle = "#ef4444";
    state.enemyBullets.forEach((b) => ctx.fillRect(b.x, b.y, b.w, b.h));
  }

  /* ---------- 界面切换 ---------- */
  function startGame(lv) {
    level = lv;
    localStorage.setItem(KEY + ".diff", lv);
    $("#levelScreen").classList.add("hidden");
    $("#gameScreen").classList.remove("hidden");
    $("#levelBadge").textContent = cfg().label;
    resetRound(true);
    startLoop();
  }

  function goToLevelScreen() {
    stopLoop();
    state.running = false;
    refreshBest();
    $("#gameScreen").classList.add("hidden");
    resultOverlay.classList.add("hidden");
    $("#levelScreen").classList.remove("hidden");
  }

  /* ---------- 事件绑定 ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    $$(".level-btn").forEach((btn) => {
      btn.classList.toggle("current", btn.dataset.level === level);
      btn.addEventListener("click", () => startGame(btn.dataset.level));
    });
    refreshBest();

    $("#newGameBtn").addEventListener("click", () => resetRound(true));

    $("#changeLevelBtn").addEventListener("click", goToLevelScreen);
    $("#changeLevelFromResultBtn").addEventListener("click", goToLevelScreen);

    playAgainBtn.addEventListener("click", () => {
      const nextWave = state.resultMode === "wave";
      if (nextWave) state.wave++; // 保留得分与生命,进入下一波
      resetRound(!nextWave);
    });

    // 音效开关
    const soundBtn = $("#soundBtn");
    soundBtn.textContent = soundOn ? "🔊" : "🔇";
    soundBtn.addEventListener("click", () => {
      soundOn = !soundOn;
      localStorage.setItem(KEY + ".sound", soundOn ? "1" : "0");
      soundBtn.textContent = soundOn ? "🔊" : "🔇";
    });

    // 键盘
    window.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === " ") e.preventDefault();
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") state.keys.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") state.keys.right = true;
      if (e.key === " ") firePlayer();
    });
    window.addEventListener("keyup", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") state.keys.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") state.keys.right = false;
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) state.keys = { left: false, right: false }; // 防切页后按键卡死
    });

    // 触屏/鼠标长按方向键
    const bindHold = (el, key) => {
      const set = (v) => () => { state.keys[key] = v; };
      ["touchstart"].forEach((ev) => el.addEventListener(ev, (e) => { e.preventDefault(); set(true)(); }, { passive: false }));
      ["touchend", "touchcancel"].forEach((ev) => el.addEventListener(ev, set(false)));
      el.addEventListener("mousedown", set(true));
      ["mouseup", "mouseleave"].forEach((ev) => el.addEventListener(ev, set(false)));
    };
    bindHold($("#leftBtn"), "left");
    bindHold($("#rightBtn"), "right");
    $("#fireBtn").addEventListener("click", firePlayer);
    $("#fireBtn").addEventListener("touchstart", (e) => {
      e.preventDefault();
      firePlayer();
    }, { passive: false });

    // 帮助面板:打开即暂停
    const helpOverlay = $("#helpOverlay");
    const setHelp = (show) => {
      helpOverlay.classList.toggle("hidden", !show);
      state.paused = show;
    };
    $("#helpBtnLevel").addEventListener("click", () => setHelp(true));
    $("#helpBtnGame").addEventListener("click", () => setHelp(true));
    $("#helpClose").addEventListener("click", () => setHelp(false));
    helpOverlay.addEventListener("click", (e) => {
      if (e.target === helpOverlay) setHelp(false);
    });
  });
})();
