(function () {
  "use strict";

  const LEVELS = {
    easy: {
      label: "简单",
      lives: 5,
      startRocks: 3,
      wavesToWin: 3,
      speed: 0.8,
      fireCd: 220,
      ufoFromWave: 0,
      hyperspace: 3,
      ufoFireMs: 1400,
    },
    medium: {
      label: "中等",
      lives: 3,
      startRocks: 4,
      wavesToWin: 5,
      speed: 1.0,
      fireCd: 180,
      ufoFromWave: 3,
      hyperspace: 1,
      ufoFireMs: 1100,
    },
    hard: {
      label: "困难",
      lives: 2,
      startRocks: 5,
      wavesToWin: 7,
      speed: 1.35,
      fireCd: 140,
      ufoFromWave: 2,
      hyperspace: 0,
      ufoFireMs: 700,
    },
  };

  const ROCK_RADII = { large: 40, medium: 24, small: 12 };
  const ROCK_SCORES = { large: 20, medium: 50, small: 100 };
  const BULLET_LIFE = 1.15;
  const BULLET_SPEED = 420;
  const SHIP_RADIUS = 12;
  const INVULN_MS = 2000;
  const ROT_SPEED = 3.6;
  const THRUST = 260;
  const DRAG = 0.985;
  const MAX_SPEED = 320;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  let lastTime = 0;

  const state = {
    level: "easy",
    score: 0,
    lives: 5,
    wave: 1,
    hyperspaceLeft: 3,
    running: false,
    gameOver: false,
    won: false,
    ship: null,
    rocks: [],
    bullets: [],
    ufo: null,
    ufoBullets: [],
    particles: [],
    floats: [],
    waveBanner: null,
    fireCooldown: 0,
    keys: {
      left: false,
      right: false,
      thrust: false,
      fire: false,
    },
  };

  // 预生成闪烁星空,避免每帧重复计算
  const stars = [];
  for (let i = 0; i < 60; i++) {
    stars.push({
      x: Math.random() * 480,
      y: Math.random() * 560,
      size: Math.random() < 0.75 ? 1.5 : 2.2,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // ---------- 特效:爆炸粒子 / 得分飘字 / 波次横幅 ----------
  function addExplosion(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random();
      const speed = 40 + Math.random() * 120;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        size: 1.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  function addFloat(x, y, text, color) {
    state.floats.push({ x, y, text, color, life: 0.9 });
  }

  function showWaveBanner(text) {
    state.waveBanner = { text, until: performance.now() + 1600 };
  }

  function cfg() {
    return LEVELS[state.level];
  }

  function wrap(v, max) {
    if (v < 0) return v + max;
    if (v >= max) return v - max;
    return v;
  }

  function dist(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function circleHit(ax, ay, ar, bx, by, br) {
    return dist(ax, ay, bx, by) < ar + br;
  }

  function makeShip() {
    return {
      x: canvas.width / 2,
      y: canvas.height / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      invulnUntil: performance.now() + INVULN_MS,
      alive: true,
    };
  }

  function rockVerts(radius) {
    const verts = [];
    const n = 8 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const jagged = radius * (0.75 + Math.random() * 0.35);
      verts.push({ x: Math.cos(a) * jagged, y: Math.sin(a) * jagged });
    }
    return verts;
  }

  function makeRock(size, x, y, speedMul) {
    const radius = ROCK_RADII[size];
    const angle = Math.random() * Math.PI * 2;
    const speed = (20 + Math.random() * 50) * speedMul;
    return {
      size,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 1.5,
      verts: rockVerts(radius),
    };
  }

  function spawnRocks(count) {
    const rocks = [];
    const speedMul = cfg().speed * (1 + (state.wave - 1) * 0.08);
    const ship = state.ship;
    let attempts = 0;
    while (rocks.length < count && attempts < count * 40) {
      attempts++;
      // 多次尝试后放宽限制,靠重生无敌兜底,避免死循环
      const relaxed = attempts > count * 20;
      const x = Math.random() * canvas.width;
      const y = Math.random() * canvas.height;
      if (!relaxed && ship && dist(x, y, ship.x, ship.y) < 120) continue;
      rocks.push(makeRock("large", x, y, speedMul));
    }
    return rocks;
  }

  function splitRock(rock) {
    const next = rock.size === "large" ? "medium" : rock.size === "medium" ? "small" : null;
    if (!next) return [];
    const speedMul = cfg().speed * (1 + (state.wave - 1) * 0.08);
    return [
      makeRock(next, rock.x, rock.y, speedMul * 1.15),
      makeRock(next, rock.x, rock.y, speedMul * 1.15),
    ];
  }

  function updateHud() {
    $("#scoreText").textContent = state.score;
    $("#livesText").textContent = state.lives;
    $("#waveText").textContent = state.wave + "/" + cfg().wavesToWin;
    $("#hsText").textContent = cfg().hyperspace > 0 ? state.hyperspaceLeft : "—";
  }

  function updateHyperspaceBtn() {
    const btn = $("#hyperspaceBtn");
    if (cfg().hyperspace <= 0) {
      btn.classList.add("hidden");
    } else {
      btn.classList.remove("hidden");
    }
  }

  function resetGame() {
    const c = cfg();
    state.score = 0;
    state.lives = c.lives;
    state.wave = 1;
    state.hyperspaceLeft = c.hyperspace;
    state.gameOver = false;
    state.won = false;
    state.ship = makeShip();
    state.rocks = spawnRocks(c.startRocks);
    state.bullets = [];
    state.ufo = null;
    state.ufoBullets = [];
    state.particles = [];
    state.floats = [];
    state.fireCooldown = 0;
    state.running = true;
    updateHud();
    updateHyperspaceBtn();
    showWaveBanner("第 1 波");
    $("#resultOverlay").classList.add("hidden");
    $("#resultTitle").classList.remove("lose");
    lastTime = performance.now();
  }

  function startNextWave() {
    state.wave++;
    const count = cfg().startRocks + (state.wave - 1);
    state.rocks = spawnRocks(count);
    state.bullets = [];
    state.ufoBullets = [];
    state.ufo = null;
    state.ship.invulnUntil = performance.now() + INVULN_MS;
    showWaveBanner("第 " + state.wave + " 波");
    updateHud();
  }

  function endGame(won) {
    state.running = false;
    state.gameOver = true;
    state.won = won;
    const title = $("#resultTitle");
    title.textContent = won ? "🎉 通关!" : "💥 游戏结束";
    title.classList.toggle("lose", !won);
    $("#resultMsg").textContent =
      "得分 " + state.score + " · 清除 " + (won ? cfg().wavesToWin : state.wave - 1) + "/" + cfg().wavesToWin + " 波";
    $("#resultOverlay").classList.remove("hidden");
  }

  function fireBullet() {
    if (!state.running || !state.ship || !state.ship.alive) return;
    if (state.fireCooldown > 0) return;
    const s = state.ship;
    state.bullets.push({
      x: s.x + Math.cos(s.angle) * 16,
      y: s.y + Math.sin(s.angle) * 16,
      vx: Math.cos(s.angle) * BULLET_SPEED + s.vx * 0.2,
      vy: Math.sin(s.angle) * BULLET_SPEED + s.vy * 0.2,
      life: BULLET_LIFE,
    });
    state.fireCooldown = cfg().fireCd / 1000;
  }

  function tryHyperspace() {
    if (!state.running || !state.ship || !state.ship.alive) return;
    if (state.hyperspaceLeft <= 0) return;
    const ship = state.ship;
    let placed = false;
    for (let i = 0; i < 12; i++) {
      const x = 30 + Math.random() * (canvas.width - 60);
      const y = 30 + Math.random() * (canvas.height - 60);
      let ok = true;
      for (let r = 0; r < state.rocks.length; r++) {
        const rock = state.rocks[r];
        if (circleHit(x, y, SHIP_RADIUS + 8, rock.x, rock.y, rock.radius)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        ship.x = x;
        ship.y = y;
        ship.vx = 0;
        ship.vy = 0;
        ship.invulnUntil = performance.now() + INVULN_MS * 0.5;
        placed = true;
        break;
      }
    }
    state.hyperspaceLeft--;
    updateHud();
    if (!placed) {
      // 多次尝试都找不到安全点:照样消耗次数,并提示玩家
      addFloat(ship.x, ship.y - 18, "跳跃失败!", "#ef4444");
      return;
    }
    addExplosion(ship.x, ship.y, "#22c55e", 10);
  }

  function spawnUfoIfNeeded() {
    const c = cfg();
    if (!c.ufoFromWave || state.wave < c.ufoFromWave) return;
    if (state.ufo) return;
    if (Math.random() > 0.008) return;
    const fromLeft = Math.random() < 0.5;
    state.ufo = {
      x: fromLeft ? -20 : canvas.width + 20,
      y: 60 + Math.random() * (canvas.height * 0.5),
      vx: (fromLeft ? 1 : -1) * (70 + Math.random() * 40) * c.speed,
      vy: (Math.random() - 0.5) * 30,
      r: 14,
      fireTimer: 0.6,
    };
  }

  function killShip() {
    const now = performance.now();
    if (now < state.ship.invulnUntil) return;
    addExplosion(state.ship.x, state.ship.y, "#fbbf24", 14);
    addExplosion(state.ship.x, state.ship.y, "#ef4444", 10);
    state.lives--;
    updateHud();
    state.bullets = [];
    state.ufoBullets = [];
    if (state.lives <= 0) {
      endGame(false);
      return;
    }
    state.ship = makeShip();
  }

  function update(dt) {
    if (!state.running) return;
    const ship = state.ship;
    const speedScale = cfg().speed;

    if (state.fireCooldown > 0) state.fireCooldown -= dt;
    if (state.keys.fire) fireBullet();

    if (ship && ship.alive) {
      if (state.keys.left) ship.angle -= ROT_SPEED * dt;
      if (state.keys.right) ship.angle += ROT_SPEED * dt;
      if (state.keys.thrust) {
        ship.vx += Math.cos(ship.angle) * THRUST * speedScale * dt;
        ship.vy += Math.sin(ship.angle) * THRUST * speedScale * dt;
      }
      const sp = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
      const maxSp = MAX_SPEED * speedScale;
      if (sp > maxSp) {
        ship.vx = (ship.vx / sp) * maxSp;
        ship.vy = (ship.vy / sp) * maxSp;
      }
      const drag = Math.pow(DRAG, dt * 60);
      ship.vx *= drag;
      ship.vy *= drag;
      ship.x = wrap(ship.x + ship.vx * dt, canvas.width);
      ship.y = wrap(ship.y + ship.vy * dt, canvas.height);
    }

    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      b.life -= dt;
      b.x = wrap(b.x + b.vx * dt, canvas.width);
      b.y = wrap(b.y + b.vy * dt, canvas.height);
      if (b.life <= 0) state.bullets.splice(i, 1);
    }

    for (let i = 0; i < state.rocks.length; i++) {
      const r = state.rocks[i];
      r.x = wrap(r.x + r.vx * dt, canvas.width);
      r.y = wrap(r.y + r.vy * dt, canvas.height);
      r.rot += r.rotSpeed * dt;
    }

    spawnUfoIfNeeded();
    if (state.ufo) {
      const u = state.ufo;
      u.x += u.vx * dt;
      u.y += u.vy * dt;
      if (u.y < 40 || u.y > canvas.height * 0.7) u.vy *= -1;
      u.fireTimer -= dt;
      if (u.fireTimer <= 0 && ship) {
        const ang = Math.atan2(ship.y - u.y, ship.x - u.x);
        const spd = 180 * speedScale;
        state.ufoBullets.push({
          x: u.x,
          y: u.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 2.2,
        });
        u.fireTimer = cfg().ufoFireMs / 1000;
      }
      if (u.x < -40 || u.x > canvas.width + 40) state.ufo = null;
    }

    for (let i = state.ufoBullets.length - 1; i >= 0; i--) {
      const b = state.ufoBullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < -20 || b.x > canvas.width + 20 || b.y < -20 || b.y > canvas.height + 20) {
        state.ufoBullets.splice(i, 1);
      }
    }

    // 爆炸粒子与得分飘字
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i--) {
      const f = state.floats[i];
      f.life -= dt;
      f.y -= 34 * dt;
      if (f.life <= 0) state.floats.splice(i, 1);
    }

    // bullets vs rocks
    for (let bi = state.bullets.length - 1; bi >= 0; bi--) {
      const b = state.bullets[bi];
      let hit = false;
      for (let ri = state.rocks.length - 1; ri >= 0; ri--) {
        const r = state.rocks[ri];
        if (circleHit(b.x, b.y, 2, r.x, r.y, r.radius)) {
          const gained = ROCK_SCORES[r.size];
          state.score += gained;
          addExplosion(r.x, r.y, "#cbd5e1", r.size === "large" ? 12 : r.size === "medium" ? 9 : 6);
          addFloat(r.x, r.y - r.radius - 6, "+" + gained, "#fbbf24");
          const pieces = splitRock(r);
          state.rocks.splice(ri, 1);
          for (let p = 0; p < pieces.length; p++) state.rocks.push(pieces[p]);
          state.bullets.splice(bi, 1);
          hit = true;
          updateHud();
          break;
        }
      }
      if (hit) continue;
      if (state.ufo && circleHit(b.x, b.y, 2, state.ufo.x, state.ufo.y, state.ufo.r)) {
        state.score += 200;
        addExplosion(state.ufo.x, state.ufo.y, "#a78bfa", 16);
        addFloat(state.ufo.x, state.ufo.y - 22, "+200", "#a78bfa");
        state.ufo = null;
        state.bullets.splice(bi, 1);
        updateHud();
      }
    }

    // ship vs rocks / ufo / ufo bullets
    if (ship && ship.alive) {
      for (let i = 0; i < state.rocks.length; i++) {
        const r = state.rocks[i];
        if (circleHit(ship.x, ship.y, SHIP_RADIUS, r.x, r.y, r.radius)) {
          killShip();
          break;
        }
      }
      if (state.running && state.ufo && circleHit(ship.x, ship.y, SHIP_RADIUS, state.ufo.x, state.ufo.y, state.ufo.r)) {
        killShip();
      }
      if (state.running) {
        for (let i = 0; i < state.ufoBullets.length; i++) {
          const b = state.ufoBullets[i];
          if (circleHit(ship.x, ship.y, SHIP_RADIUS, b.x, b.y, 3)) {
            killShip();
            break;
          }
        }
      }
    }

    if (state.running && state.rocks.length === 0) {
      if (state.wave >= cfg().wavesToWin) {
        endGame(true);
      } else {
        startNextWave();
      }
    }
  }

  function drawShip(ship, now) {
    const blinking = now < ship.invulnUntil;
    if (blinking && Math.floor(now / 100) % 2 === 0) return;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    ctx.strokeStyle = "#f8fafc";
    ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-12, 10);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (state.keys.thrust) {
      ctx.strokeStyle = "#fbbf24";
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(-18 - Math.random() * 6, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRock(rock) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.rot);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < rock.verts.length; i++) {
      const v = rock.verts[i];
      if (i === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0b1224";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 闪烁星空
    const now = performance.now();
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(now / 700 + s.phase));
      ctx.fillStyle = "rgba(255,255,255," + alpha.toFixed(2) + ")";
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }

    // 波次横幅
    if (state.waveBanner && now < state.waveBanner.until) {
      const remain = (state.waveBanner.until - now) / 1600;
      ctx.save();
      ctx.globalAlpha = Math.min(1, remain * 2.5);
      ctx.fillStyle = "#38bdf8";
      ctx.font = "700 34px Outfit, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(state.waveBanner.text, canvas.width / 2, canvas.height / 2 - 30);
      ctx.restore();
    }

    for (let i = 0; i < state.rocks.length; i++) drawRock(state.rocks[i]);

    ctx.fillStyle = "#f8fafc";
    for (let i = 0; i < state.bullets.length; i++) {
      const b = state.bullets[i];
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "#ef4444";
    for (let i = 0; i < state.ufoBullets.length; i++) {
      const b = state.ufoBullets[i];
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.ufo) {
      const u = state.ufo;
      ctx.save();
      ctx.translate(u.x, u.y);
      ctx.fillStyle = "#a78bfa";
      ctx.strokeStyle = "#e9d5ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -4, 8, 6, 0, Math.PI, 0);
      ctx.stroke();
      ctx.restore();
    }

    if (state.ship && state.ship.alive) drawShip(state.ship, now);

    // 爆炸粒子
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 得分飘字
    for (let i = 0; i < state.floats.length; i++) {
      const f = state.floats[i];
      ctx.globalAlpha = Math.min(1, f.life / 0.5);
      ctx.fillStyle = f.color;
      ctx.font = "700 15px Outfit, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function loop(ts) {
    if (!state.running) return;
    if (!lastTime) lastTime = ts;
    let dt = (ts - lastTime) / 1000;
    lastTime = ts;
    if (dt > 0.05) dt = 0.05;
    update(dt);
    draw();
    if (state.running) requestAnimationFrame(loop);
  }

  function startGame(level) {
    state.level = level;
    $("#levelScreen").classList.add("hidden");
    $("#gameScreen").classList.remove("hidden");
    $("#levelBadge").textContent = cfg().label;
    resetGame();
    requestAnimationFrame(loop);
  }

  function goToLevelScreen() {
    state.running = false;
    $("#gameScreen").classList.add("hidden");
    $("#resultOverlay").classList.add("hidden");
    $("#levelScreen").classList.remove("hidden");
  }

  function bindHold(el, key) {
    const on = (e) => {
      e.preventDefault();
      state.keys[key] = true;
    };
    const off = () => {
      state.keys[key] = false;
    };
    el.addEventListener("touchstart", on, { passive: false });
    el.addEventListener("touchend", off);
    el.addEventListener("touchcancel", off);
    el.addEventListener("mousedown", on);
    el.addEventListener("mouseup", off);
    el.addEventListener("mouseleave", off);
  }

  document.addEventListener("DOMContentLoaded", () => {
    $$(".level-btn").forEach((btn) =>
      btn.addEventListener("click", () => startGame(btn.dataset.level))
    );

    $("#newGameBtn").addEventListener("click", () => {
      const needsRestart = !state.running;
      resetGame();
      if (needsRestart) requestAnimationFrame(loop);
    });

    $("#changeLevelBtn").addEventListener("click", goToLevelScreen);

    $("#playAgainBtn").addEventListener("click", () => {
      const needsRestart = !state.running;
      resetGame();
      if (needsRestart) requestAnimationFrame(loop);
    });

    $("#changeLevelFromResultBtn").addEventListener("click", goToLevelScreen);

    window.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") state.keys.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") state.keys.right = true;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        state.keys.thrust = true;
      }
      if (e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        state.keys.fire = true;
        fireBullet();
      }
      if ((e.key === "Shift" || e.code === "ShiftLeft" || e.code === "ShiftRight") && !e.repeat) {
        e.preventDefault();
        tryHyperspace();
      }
    });

    window.addEventListener("keyup", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") state.keys.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") state.keys.right = false;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") state.keys.thrust = false;
      if (e.key === " " || e.key === "Spacebar") state.keys.fire = false;
    });

    bindHold($("#rotLeftBtn"), "left");
    bindHold($("#rotRightBtn"), "right");
    bindHold($("#thrustBtn"), "thrust");
    bindHold($("#fireBtn"), "fire"); // 按住即连发(受射速冷却限制)

    $("#hyperspaceBtn").addEventListener("click", tryHyperspace);
    $("#hyperspaceBtn").addEventListener("touchstart", (e) => {
      e.preventDefault();
      tryHyperspace();
    }, { passive: false });

    const showHelp = () => $("#helpOverlay").classList.remove("hidden");
    const hideHelp = () => $("#helpOverlay").classList.add("hidden");
    $("#helpBtnLevel").addEventListener("click", showHelp);
    $("#helpBtnGame").addEventListener("click", showHelp);
    $("#helpClose").addEventListener("click", hideHelp);
    $("#helpOverlay").addEventListener("click", (e) => {
      if (e.target.id === "helpOverlay") hideHelp();
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") hideHelp();
    });
  });
})();
