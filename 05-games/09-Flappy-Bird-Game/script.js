/* 像素鸟 · Flappy Bird 重写版
 * 原版致命问题:图片全部来自失效外链 s2js.com、管道位置写死可背板、
 * 无音效、无最高分、帧循环用 setInterval 与物理耦合。
 * 重写特性:
 *  - 全程序化 Canvas 绘制,零外部资源
 *  - dt 物理与 rAF 渲染分离;管道随机生成,间距与速度随分数渐进提升
 *  - 昼夜主题随分数切换(云 → 星空月色)、视差地面、翅膀扑动动画
 *  - 奖牌(10/25/50/100)、最高分、Web Audio 音效、失焦自动暂停
 */
(() => {
  'use strict';

  const W = 420;
  const H = 640;
  const GROUND_H = 88;
  const GRAVITY = 1500;
  const FLAP_V = -430;
  const MAX_FALL = 640;
  const BIRD_X = 130;
  const BIRD_R = 15;
  const PIPE_W = 72;
  const PIPE_SPACING = 232;
  const STORE_BEST = 'lf.flappy.best';
  const STORE_MUTE = 'lf.flappy.muted';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const overlayEl = $('overlay');
  const panelStart = $('panel-start');
  const panelOver = $('panel-over');

  // ===== 音效 =====
  const sound = {
    ctx: null,
    muted: localStorage.getItem(STORE_MUTE) === '1',
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return !this.muted && this.ctx;
    },
    tone(freq, dur, type = 'square', vol = 0.1, delay = 0, slide = 0) {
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
    flap() { this.tone(340, 0.07, 'triangle', 0.09, 0, -120); },
    score() { this.tone(880, 0.07, 'triangle', 0.12); this.tone(1175, 0.09, 'triangle', 0.1, 0.07); },
    hit() { this.tone(140, 0.14, 'sawtooth', 0.16); },
    die() { this.tone(500, 0.3, 'square', 0.08, 0, -380); },
    medal() { [659, 784, 988].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.13, 0.1 + i * 0.1)); },
  };

  // ===== 状态 =====
  const state = {
    mode: 'ready',            // ready | playing | dying | over | paused
    bird: { y: H / 2 - 60, v: 0, rot: 0, wing: 0 },
    pipes: [],                // {x, gapY, gapH, passed}
    clouds: [],
    score: 0,
    speed: 150,
    groundX: 0,
    scorePops: [],
    themeT: 0,                // 0 白天 → 1 夜晚
    pausedFrom: 'ready',
  };

  const best = () => Number(localStorage.getItem(STORE_BEST) || 0);

  function initClouds() {
    state.clouds = [];
    for (let i = 0; i < 6; i++) {
      state.clouds.push({
        x: Math.random() * W,
        y: 40 + Math.random() * 180,
        s: 0.6 + Math.random() * 0.9,
        spd: 8 + Math.random() * 14,
      });
    }
  }

  function reset() {
    state.bird = { y: H / 2 - 60, v: 0, rot: 0, wing: 0 };
    state.pipes = [];
    state.score = 0;
    state.speed = 150;
    state.scorePops = [];
    state.themeT = 0;
    // 预铺管道
    for (let i = 0; i < 4; i++) {
      state.pipes.push(makePipe(W + 160 + i * PIPE_SPACING));
    }
  }

  const gapH = () => Math.max(120, 172 - state.score * 1.1);

  function makePipe(x) {
    const gh = gapH();
    const margin = 90;
    const gapY = margin + Math.random() * (H - GROUND_H - gh - margin * 2);
    return { x, gapY, gapH: gh, passed: false };
  }

  // ===== 操作 =====
  function flap() {
    if (state.mode === 'ready') {
      state.mode = 'playing';
      overlayEl.classList.add('hidden');
    }
    if (state.mode !== 'playing') return;
    state.bird.v = FLAP_V;
    state.bird.wing = 1;
    sound.flap();
  }

  function hitAndDie() {
    if (state.mode !== 'playing') return;
    state.mode = 'dying';
    state.bird.v = Math.min(state.bird.v, -160);
    sound.hit();
    setTimeout(() => sound.die(), 120);
  }

  function gameOver() {
    state.mode = 'over';
    const isNew = state.score > best();
    if (isNew) localStorage.setItem(STORE_BEST, String(state.score));
    $('over-score').textContent = state.score;
    $('over-best').textContent = best();
    $('new-record').hidden = !isNew;
    const s = state.score;
    const medal = s >= 100 ? '🏆' : s >= 50 ? '🥇' : s >= 25 ? '🥈' : s >= 10 ? '🥉' : '🐤';
    $('medal').textContent = medal;
    overlayEl.classList.remove('hidden');
    panelStart.hidden = true;
    panelOver.hidden = false;
    if (s >= 10) sound.medal();
  }

  function togglePause() {
    if (state.mode === 'playing' || state.mode === 'dying') {
      state.pausedFrom = state.mode;
      state.mode = 'paused';
    } else if (state.mode === 'paused') {
      state.mode = state.pausedFrom;
      state.lastT = performance.now();
    }
  }

  // ===== 更新 =====
  function update(dt) {
    const b = state.bird;

    // 主题切换:每 20 分昼夜交替,1.2s 内平滑过渡
    const targetTheme = (Math.floor(state.score / 20) % 2 === 1) ? 1 : 0;
    const themeSpd = dt / 1.2;
    state.themeT += Math.sign(targetTheme - state.themeT) * Math.min(themeSpd, Math.abs(targetTheme - state.themeT));

    // 云永远飘
    for (const c of state.clouds) {
      c.x -= (c.spd + (state.mode === 'playing' ? state.speed * 0.15 : 0)) * dt;
      if (c.x < -90) { c.x = W + 90; c.y = 40 + Math.random() * 180; }
    }

    if (state.mode === 'ready') {
      b.y = H / 2 - 60 + Math.sin(performance.now() / 320) * 12;
      b.rot = Math.sin(performance.now() / 320) * 0.08;
      return;
    }

    if (state.mode === 'paused') return;

    // 鸟物理
    b.v = Math.min(MAX_FALL, b.v + GRAVITY * dt);
    b.y += b.v * dt;
    b.wing = Math.max(0, b.wing - dt * 3);

    const targetRot = b.v < 0 ? -0.42 : Math.min(1.5, b.v / 460);
    b.rot += (targetRot - b.rot) * Math.min(1, dt * 9);

    if (state.mode === 'dying') {
      if (b.y >= H - GROUND_H - BIRD_R) {
        b.y = H - GROUND_H - BIRD_R;
        gameOver();
      }
      return;
    }
    if (state.mode !== 'playing') return;

    // 难度渐进
    state.speed = Math.min(265, 150 + state.score * 2);

    // 地面滚动
    state.groundX = (state.groundX - state.speed * dt) % 48;

    // 管道移动与生成
    for (const p of state.pipes) p.x -= state.speed * dt;
    state.pipes = state.pipes.filter((p) => p.x > -PIPE_W - 10);
    const last = state.pipes[state.pipes.length - 1];
    if (!last || last.x < W - PIPE_SPACING) state.pipes.push(makePipe(Math.max(W + 40, (last ? last.x : W) + PIPE_SPACING)));

    // 得分判定(鸟身位越过管道中线)
    for (const p of state.pipes) {
      if (!p.passed && p.x + PIPE_W / 2 < BIRD_X) {
        p.passed = true;
        state.score++;
        sound.score();
        state.scorePops.push({ t: 0, x: BIRD_X + 40, y: b.y - 30 });
      }
    }

    // 顶部软限制
    if (b.y < BIRD_R + 2) { b.y = BIRD_R + 2; b.v = Math.max(b.v, 0); }

    // 碰撞:管道(圆略缩 3px 容错,按上/下管分别做 AABB 判定)
    const r = BIRD_R - 3;
    for (const p of state.pipes) {
      const overlapX = BIRD_X + r > p.x && BIRD_X - r < p.x + PIPE_W;
      if (!overlapX) continue;
      if (b.y - r < p.gapY || b.y + r > p.gapY + p.gapH) return hitAndDie();
    }

    // 碰撞:地面
    if (b.y + BIRD_R >= H - GROUND_H) {
      b.y = H - GROUND_H - BIRD_R;
      return hitAndDie();
    }
  }

  // ===== 绘制 =====
  function mixColor(c1, c2, t) {
    const p = (c) => c.match(/\d+/g).map(Number);
    const [r1, g1, b1] = p(c1);
    const [r2, g2, b2] = p(c2);
    return `rgb(${Math.round(r1 + (r2 - r1) * t)},${Math.round(g1 + (g2 - g1) * t)},${Math.round(b1 + (b2 - b1) * t)})`;
  }

  function drawSky() {
    const t = state.themeT;
    const top = mixColor('112,197,234', '16,24,58', t);
    const bottom = mixColor('186,228,244', '44,38,84', t);
    const grad = ctx.createLinearGradient(0, 0, 0, H - GROUND_H);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H - GROUND_H);

    if (t < 0.7) {
      // 云(白天)
      ctx.globalAlpha = 1 - t * 1.2;
      for (const c of state.clouds) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        const s = c.s;
        [[0, 0, 26], [22, 6, 20], [-22, 6, 18], [8, -12, 18]].forEach(([dx, dy, r]) => {
          ctx.beginPath();
          ctx.arc(c.x + dx * s, c.y + dy * s, r * s, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.globalAlpha = 1;
    }
    if (t > 0.3) {
      // 星与月(夜晚)
      ctx.globalAlpha = (t - 0.3) / 0.7;
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 26; i++) {
        const x = (i * 97) % W;
        const y = (i * 53) % 300;
        const tw = 0.5 + 0.5 * Math.sin(performance.now() / 400 + i);
        ctx.globalAlpha = ((t - 0.3) / 0.7) * (0.35 + 0.5 * tw);
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = (t - 0.3) / 0.7;
      ctx.beginPath();
      ctx.arc(W - 74, 76, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#f4f1de';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(W - 62, 68, 22, 0, Math.PI * 2);
      ctx.fillStyle = mixColor('112,197,234', '16,24,58', t);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawPipe(p) {
    const t = state.themeT;
    const body = mixColor('96,201,86', '46,116,96', t);
    const dark = mixColor('70,160,64', '30,84,70', t);
    const light = mixColor('150,235,140', '76,160,130', t);
    const capH = 30;
    const botY = p.gapY + p.gapH;

    const drawTube = (y, h) => {
      ctx.fillStyle = body;
      ctx.fillRect(p.x + 4, y, PIPE_W - 8, h);
      ctx.fillStyle = light;
      ctx.fillRect(p.x + 10, y, 12, h);
      ctx.fillStyle = dark;
      ctx.fillRect(p.x + PIPE_W - 18, y, 10, h);
    };
    // 上管
    drawTube(-20, p.gapY + 20 - capH + 2);
    ctx.fillStyle = body;
    ctx.fillRect(p.x, p.gapY - capH, PIPE_W, capH);
    ctx.fillStyle = light;
    ctx.fillRect(p.x + 4, p.gapY - capH + 4, 12, capH - 8);
    ctx.fillStyle = dark;
    ctx.fillRect(p.x + PIPE_W - 16, p.gapY - capH + 4, 10, capH - 8);
    // 下管
    drawTube(botY + capH, H - GROUND_H - botY - capH + 4);
    ctx.fillStyle = body;
    ctx.fillRect(p.x, botY, PIPE_W, capH);
    ctx.fillStyle = light;
    ctx.fillRect(p.x + 4, botY + 4, 12, capH - 8);
    ctx.fillStyle = dark;
    ctx.fillRect(p.x + PIPE_W - 16, botY + 4, 10, capH - 8);
  }

  function drawGround() {
    const t = state.themeT;
    const y = H - GROUND_H;
    ctx.fillStyle = mixColor('222,216,149', '70,66,52', t);
    ctx.fillRect(0, y, W, GROUND_H);
    // 草皮
    ctx.fillStyle = mixColor('116,200,92', '42,104,86', t);
    ctx.fillRect(0, y, W, 14);
    ctx.fillStyle = mixColor('96,178,76', '34,90,74', t);
    for (let x = state.groundX - 48; x < W + 48; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, y + 14);
      ctx.lineTo(x + 12, y + 6);
      ctx.lineTo(x + 24, y + 14);
      ctx.closePath();
      ctx.fill();
    }
    // 斜纹
    ctx.strokeStyle = mixColor('200,192,120', '58,54,42', t);
    ctx.lineWidth = 8;
    for (let x = state.groundX * 2 - 80; x < W + 80; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, y + 20);
      ctx.lineTo(x + 26, H);
      ctx.stroke();
    }
  }

  function drawBird() {
    const b = state.bird;
    ctx.save();
    ctx.translate(BIRD_X, b.y);
    ctx.rotate(b.rot);

    // 影子(视觉重量)
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(2, 4, BIRD_R + 2, BIRD_R, 0, 0, Math.PI * 2);
    ctx.fill();

    // 身体
    const grad = ctx.createRadialGradient(-4, -6, 4, 0, 0, BIRD_R + 6);
    grad.addColorStop(0, '#ffe27a');
    grad.addColorStop(1, '#f5a623');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, BIRD_R + 4, BIRD_R, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a12';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 翅膀(扑动)
    const flapPhase = b.wing > 0 ? b.wing : Math.sin(performance.now() / 130) * 0.5 + 0.5;
    const wingY = -2 - flapPhase * 9;
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.ellipse(-6, wingY, 10, 6.5, -0.5 - flapPhase * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c99a3a';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 眼睛
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(7, -6, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(8.5, -6, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // 喙
    ctx.fillStyle = '#ff7043';
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(24, 3);
    ctx.lineTo(13, 7);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawScore() {
    if (state.mode === 'playing' || state.mode === 'dying' || state.mode === 'paused') {
      ctx.font = '700 52px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(30,30,40,0.75)';
      ctx.strokeText(String(state.score), W / 2, 86);
      ctx.fillStyle = '#fff';
      ctx.fillText(String(state.score), W / 2, 86);
    }
    // +1 飘字
    state.scorePops = state.scorePops.filter((p) => p.t < 0.8);
    for (const p of state.scorePops) {
      p.t += 0.016;
      const a = 1 - p.t / 0.8;
      ctx.globalAlpha = a;
      ctx.font = '700 24px "Segoe UI", sans-serif';
      ctx.fillStyle = '#ffd76e';
      ctx.strokeStyle = 'rgba(30,30,40,0.6)';
      ctx.lineWidth = 4;
      ctx.strokeText('+1', p.x, p.y - p.t * 46);
      ctx.fillText('+1', p.x, p.y - p.t * 46);
      ctx.globalAlpha = 1;
    }
  }

  function render() {
    drawSky();
    for (const p of state.pipes) drawPipe(p);
    drawGround();
    drawBird();
    drawScore();
    if (state.mode === 'paused') {
      ctx.fillStyle = 'rgba(9,13,24,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.font = '700 34px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⏸ 已暂停(按 P 继续)', W / 2, H / 2);
    }
  }

  // ===== 主循环 =====
  function loop(now) {
    const dt = Math.min(0.033, (now - (state.lastT || now)) / 1000);
    state.lastT = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // ===== 输入 =====
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    flap();
  });
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      if (state.mode === 'over') restart();
      else flap();
    }
    if (e.code === 'KeyP') togglePause();
  });
  window.addEventListener('blur', () => {
    if (state.mode === 'playing') togglePause();
  });

  function restart() {
    reset();
    panelOver.hidden = true;
    panelStart.hidden = false;
    $('start-best').textContent = best();
    overlayEl.classList.remove('hidden');
    state.mode = 'ready';
  }

  $('btn-start').addEventListener('click', () => flap());
  $('btn-retry').addEventListener('click', () => {
    reset();
    state.mode = 'playing';
    overlayEl.classList.add('hidden');
    state.bird.v = FLAP_V;
  });
  $('btn-mute').addEventListener('click', () => {
    sound.muted = !sound.muted;
    localStorage.setItem(STORE_MUTE, sound.muted ? '1' : '0');
    $('btn-mute').textContent = sound.muted ? '🔇' : '🔊';
  });
  $('btn-mute').textContent = sound.muted ? '🔇' : '🔊';

  // ===== 启动 =====
  initClouds();
  reset();
  $('start-best').textContent = best();
  requestAnimationFrame(loop);
})();
