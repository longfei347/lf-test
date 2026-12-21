/* 贪吃蛇 · Neon Snake
 * 重写要点:
 *  - Canvas 渲染 + 逻辑帧插值,移动丝滑(原版每帧重建 innerHTML)
 *  - 方向输入队列,彻底杜绝"快速按两键瞬间掉头自杀"
 *  - 难度三档 + 速度随分数渐进提升;可选"可穿墙"模式
 *  - 金色限时奖励食物(+5 分)、粒子特效、Web Audio 合成音效
 *  - 暂停/继续、覆盖层结算、移动端滑动 + 方向盘、按难度分别记录最高分
 */
(() => {
  'use strict';

  // ===== 常量 =====
  const COLS = 21;
  const ROWS = 21;
  const CELL = 24;                      // 画布 504x504
  const DIFFICULTY = {
    easy:   { base: 165, label: '简单' },
    normal: { base: 120, label: '普通' },
    hard:   { base: 82,  label: '困难' },
  };
  const KEY_DIR = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };
  const DIR_VEC = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const GOLD_EVERY = 5;                 // 每 5 个普通食物出一个金色食物
  const GOLD_MS = 6000;

  // ===== DOM =====
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const scoreEl = $('score');
  const bestEl = $('best');
  const lengthEl = $('length');
  const overlay = $('overlay');
  const panelStart = $('panel-start');
  const panelPause = $('panel-pause');
  const panelOver = $('panel-over');

  // ===== 音效(Web Audio 合成,无外部文件) =====
  const sound = {
    ctx: null,
    muted: localStorage.getItem('lf.snake.muted') === '1',
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return !this.muted && this.ctx;
    },
    tone(freq, dur, type = 'square', vol = 0.14, delay = 0) {
      const ac = this.ensure();
      if (!ac) return;
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    },
    eat() { this.tone(520, 0.08); this.tone(720, 0.07, 'square', 0.1, 0.06); },
    gold() { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.09, 'triangle', 0.16, i * 0.07)); },
    die() { this.tone(300, 0.18, 'sawtooth', 0.16); this.tone(210, 0.25, 'sawtooth', 0.16, 0.14); this.tone(140, 0.34, 'sawtooth', 0.14, 0.3); },
    start() { this.tone(440, 0.08, 'triangle'); this.tone(660, 0.1, 'triangle', 0.14, 0.09); },
  };

  // ===== 游戏状态 =====
  const state = {
    mode: 'ready',                      // ready | playing | paused | over
    difficulty: localStorage.getItem('lf.snake.diff') || 'normal',
    wrap: localStorage.getItem('lf.snake.wrap') === '1',
    snake: [],                          // [{x,y}] 头在前
    prevSnake: [],                      // 上一逻辑帧,用于插值
    dir: 'right',
    queue: [],                          // 方向输入队列
    food: null,                         // {x,y}
    gold: null,                         // {x,y,bornAt}
    eaten: 0,
    score: 0,
    tickMs: DIFFICULTY.normal.base,
    lastTick: 0,
    particles: [],
    deathAt: 0,
  };

  const bestKey = () => `lf.snake.best.${state.difficulty}`;
  const getBest = () => Number(localStorage.getItem(bestKey()) || 0);

  function updateHUD() {
    scoreEl.textContent = state.score;
    bestEl.textContent = getBest();
    lengthEl.textContent = state.snake.length;
  }

  // ===== 生命周期 =====
  function reset() {
    state.snake = [
      { x: 8, y: 10 },
      { x: 7, y: 10 },
      { x: 6, y: 10 },
    ];
    state.prevSnake = state.snake.map((s) => ({ ...s }));
    state.dir = 'right';
    state.queue = [];
    state.score = 0;
    state.eaten = 0;
    state.gold = null;
    state.particles = [];
    state.tickMs = DIFFICULTY[state.difficulty].base;
    spawnFood();
    updateHUD();
  }

  function startGame() {
    reset();
    state.mode = 'playing';
    state.lastTick = performance.now();
    hideOverlay();
    sound.start();
  }

  function togglePause() {
    if (state.mode === 'playing') {
      state.mode = 'paused';
      showPanel(panelPause);
    } else if (state.mode === 'paused') {
      state.mode = 'playing';
      state.lastTick = performance.now();
      hideOverlay();
    }
  }

  function gameOver() {
    state.mode = 'over';
    state.deathAt = performance.now();
    sound.die();
    const best = getBest();
    const isNew = state.score > best;
    if (isNew) localStorage.setItem(bestKey(), String(state.score));
    $('over-score').textContent = state.score;
    $('over-len').textContent = state.snake.length;
    $('over-best').textContent = getBest();
    $('new-record').hidden = !isNew;
    $('over-title').textContent = state.wrap ? '💀 游戏结束' : '💀 撞墙了!';
    updateHUD();
    showPanel(panelOver);
  }

  // ===== 覆盖层 =====
  function hideOverlay() { overlay.classList.add('hidden'); }
  function showPanel(panel) {
    overlay.classList.remove('hidden');
    [panelStart, panelPause, panelOver].forEach((p) => { p.hidden = p !== panel; });
  }

  // ===== 玩法逻辑 =====
  function occupied(x, y) {
    return state.snake.some((s) => s.x === x && s.y === y)
      || (state.food && state.food.x === x && state.food.y === y)
      || (state.gold && state.gold.x === x && state.gold.y === y);
  }

  function spawnFood() {
    let x, y;
    do {
      x = (Math.random() * COLS) | 0;
      y = (Math.random() * ROWS) | 0;
    } while (occupied(x, y));
    state.food = { x, y };
  }

  function spawnGold() {
    let x, y;
    do {
      x = (Math.random() * COLS) | 0;
      y = (Math.random() * ROWS) | 0;
    } while (occupied(x, y));
    state.gold = { x, y, bornAt: performance.now() };
  }

  function enqueueDir(dir) {
    if (state.mode !== 'playing') return;
    const last = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
    if (dir === last || dir === OPPOSITE[last]) return;   // 忽略同向/掉头
    if (state.queue.length < 2) state.queue.push(dir);
  }

  function burst(cx, cy, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 130;
      state.particles.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.5 + Math.random() * 0.3,
        age: 0,
        color,
      });
    }
  }

  function tick() {
    if (state.queue.length) state.dir = state.queue.shift();

    const [dx, dy] = DIR_VEC[state.dir];
    const head = { x: state.snake[0].x + dx, y: state.snake[0].y + dy };

    // 穿墙 / 撞墙
    if (state.wrap) {
      head.x = (head.x + COLS) % COLS;
      head.y = (head.y + ROWS) % ROWS;
    } else if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
      return gameOver();
    }

    // 咬到自己(尾巴即将移走的那格可以进,经典规则)
    const willGrow = (state.food && head.x === state.food.x && head.y === state.food.y)
      || (state.gold && head.x === state.gold.x && head.y === state.gold.y);
    const bodyToCheck = willGrow ? state.snake : state.snake.slice(0, -1);
    if (bodyToCheck.some((s) => s.x === head.x && s.y === head.y)) {
      return gameOver();
    }

    state.prevSnake = state.snake.map((s) => ({ ...s }));
    state.snake.unshift(head);

    let grew = 0;
    if (state.food && head.x === state.food.x && head.y === state.food.y) {
      state.score += 1;
      state.eaten += 1;
      grew = 1;
      burst(state.food.x, state.food.y, '#ff5d5d');
      sound.eat();
      spawnFood();
      // 速度渐进:每吃一个 -2ms,下限为该难度的 60%
      const floor = DIFFICULTY[state.difficulty].base * 0.6;
      state.tickMs = Math.max(floor, state.tickMs - 2);
      if (state.eaten % GOLD_EVERY === 0 && !state.gold) spawnGold();
    } else if (state.gold && head.x === state.gold.x && head.y === state.gold.y) {
      state.score += 5;
      grew = 2;
      burst(state.gold.x, state.gold.y, '#ffd76e', 22);
      sound.gold();
      state.gold = null;
    }
    if (grew) {
      // 生长:额外保留尾部 grew-1 节
      for (let i = 0; i < grew - 1; i++) state.snake.push({ ...state.snake[state.snake.length - 1] });
    } else {
      state.snake.pop();
    }

    // 金色食物超时消失
    if (state.gold && performance.now() - state.gold.bornAt > GOLD_MS) state.gold = null;

    updateHUD();
  }

  // ===== 渲染 =====
  function lerp(a, b, t) { return a + (b - a) * t; }

  // 穿墙时单节跨越边界,直接贴当前值避免画面拉线
  function segPos(prev, cur, t) {
    if (Math.abs(prev.x - cur.x) > 1 || Math.abs(prev.y - cur.y) > 1) return { x: cur.x, y: cur.y };
    return { x: lerp(prev.x, cur.x, t), y: lerp(prev.y, cur.y, t) };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackground() {
    ctx.fillStyle = '#101828';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // 微弱棋盘格
    ctx.fillStyle = 'rgba(255,255,255,0.018)';
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }
    // 穿墙模式画霓虹边框提示
    ctx.lineWidth = 2;
    ctx.strokeStyle = state.wrap ? 'rgba(124, 226, 255, 0.55)' : 'rgba(255, 93, 93, 0.35)';
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
  }

  function drawFood(food, isGold, now) {
    const cx = food.x * CELL + CELL / 2;
    const cy = food.y * CELL + CELL / 2;
    const pulse = 1 + Math.sin(now / (isGold ? 90 : 160)) * 0.12;
    const r = (isGold ? 8.5 : 7) * pulse;
    // 光晕
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 2.4);
    grad.addColorStop(0, isGold ? 'rgba(255,215,110,0.5)' : 'rgba(255,93,93,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r * 2.4, cy - r * 2.4, r * 4.8, r * 4.8);
    // 本体
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = isGold ? '#ffd76e' : '#ff5d5d';
    ctx.fill();
    if (isGold) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', cx, cy + 0.5);
    } else {
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.35, r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fill();
    }
    // 金色食物倒计时环
    if (isGold) {
      const left = 1 - Math.min(1, (now - food.bornAt) / GOLD_MS);
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,215,110,0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  function drawSnake(t) {
    const n = state.snake.length;
    for (let i = n - 1; i >= 0; i--) {
      const cur = state.snake[i];
      const prev = state.prevSnake[i] || cur;
      const p = segPos(prev, cur, t);
      const x = p.x * CELL;
      const y = p.y * CELL;
      const shrink = i === 0 ? 1.5 : 2.5;
      const bodyRatio = 1 - i / Math.max(n, 8) * 0.35;

      if (i === 0) {
        ctx.shadowColor = 'rgba(96,203,255,0.8)';
        ctx.shadowBlur = 14;
      }
      ctx.beginPath();
      roundRect(x + shrink, y + shrink, CELL - shrink * 2, CELL - shrink * 2, 7);
      const hue = 200 + Math.sin(i * 0.35 + performance.now() / 600) * 18;
      ctx.fillStyle = i === 0 ? '#7ee0ff' : `hsl(${hue} 78% ${52 * bodyRatio + 18}%)`;
      ctx.fill();
      ctx.shadowBlur = 0;

      // 头部眼睛
      if (i === 0) {
        const [edx, edy] = DIR_VEC[state.dir];
        const ex = x + CELL / 2 + edx * 4;
        const ey = y + CELL / 2 + edy * 4;
        const px = edy !== 0 ? 4 : 0;
        const py = edx !== 0 ? 4 : 0;
        [[ex - px, ey - py], [ex + px, ey + py]].forEach(([lx, ly]) => {
          ctx.beginPath();
          ctx.arc(lx, ly, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = '#0b1220';
          ctx.fill();
        });
      }
    }
  }

  function drawParticles(dtSec) {
    state.particles = state.particles.filter((p) => p.age < p.life);
    for (const p of state.particles) {
      p.age += dtSec;
      p.x += p.vx * dtSec / CELL;
      p.y += p.vy * dtSec / CELL;
      p.vy += 160 * dtSec;
      const alpha = 1 - p.age / p.life;
      ctx.beginPath();
      ctx.arc(p.x * CELL, p.y * CELL, 2.6 * alpha + 0.6, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function render(now, dtSec) {
    drawBackground();
    if (state.food) drawFood(state.food, false, now);
    if (state.gold) drawFood(state.gold, true, now);
    if (state.mode === 'ready') {
      // 待机画面:静态蛇示意
      state.prevSnake = state.snake.map((s) => ({ ...s }));
      drawSnake(1);
    } else {
      const t = state.mode === 'playing' ? Math.min(1, (now - state.lastTick) / state.tickMs) : 1;
      drawSnake(t);
    }
    drawParticles(dtSec);
  }

  // ===== 主循环 =====
  function loop(now) {
    const dtSec = Math.min(0.05, (now - (loop.last || now)) / 1000);
    loop.last = now;
    if (state.mode === 'playing') {
      if (now - state.lastTick >= state.tickMs) {
        state.lastTick += state.tickMs;
        tick();
      }
    }
    render(now, dtSec);
    requestAnimationFrame(loop);
  }

  // ===== 输入 =====
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (state.mode === 'playing' || state.mode === 'paused') togglePause();
      else if (state.mode === 'ready') startGame();
      return;
    }
    if (e.code === 'KeyM') { toggleMute(); return; }
    const dir = KEY_DIR[e.code];
    if (dir) {
      e.preventDefault();
      if (state.mode === 'ready') startGame();
      enqueueDir(dir);
    }
  });

  // 触屏滑动
  let touchStart = null;
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  canvas.addEventListener('touchend', (e) => {
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    if (Math.abs(dx) > 22 || Math.abs(dy) > 22) {
      enqueueDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    }
    touchStart = null;
  }, { passive: true });

  document.querySelectorAll('.dp').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.mode === 'ready') startGame();
      enqueueDir(btn.dataset.dir);
    });
  });

  // ===== UI 绑定 =====
  function bindSegment(id, onPick) {
    const seg = $(id);
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
      onPick(btn.dataset.value);
    });
  }
  bindSegment('difficulty', (v) => {
    state.difficulty = v;
    localStorage.setItem('lf.snake.diff', v);
    if (state.mode === 'ready') { reset(); }
    updateHUD();
  });
  bindSegment('wrap-mode', (v) => {
    state.wrap = v === 'wrap';
    localStorage.setItem('lf.snake.wrap', state.wrap ? '1' : '0');
  });

  function toggleMute() {
    sound.muted = !sound.muted;
    localStorage.setItem('lf.snake.muted', sound.muted ? '1' : '0');
    $('btn-mute').textContent = sound.muted ? '🔇' : '🔊';
  }
  $('btn-mute').textContent = sound.muted ? '🔇' : '🔊';
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-start').addEventListener('click', startGame);
  $('btn-restart').addEventListener('click', startGame);
  $('btn-restart-p').addEventListener('click', startGame);
  $('btn-resume').addEventListener('click', togglePause);
  $('btn-pause').addEventListener('click', togglePause);
  $('btn-home').addEventListener('click', () => {
    if (state.mode === 'playing') state.mode = 'paused';
    // 回到开始面板时同步选项高亮
    document.querySelectorAll('#difficulty button').forEach((b) => b.classList.toggle('active', b.dataset.value === state.difficulty));
    document.querySelectorAll('#wrap-mode button').forEach((b) => b.classList.toggle('active', (b.dataset.value === 'wrap') === state.wrap));
    showPanel(panelStart);
    $('btn-start').textContent = '重 新 开 始';
  });

  // ===== 启动 =====
  reset();
  showPanel(panelStart);
  requestAnimationFrame(loop);
})();
