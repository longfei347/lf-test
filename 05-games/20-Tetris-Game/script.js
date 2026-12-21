/* 俄罗斯方块 · 现代指南版重写
 * 原版问题:无幽灵块/暂存/踢墙,旋转用 DOM、定时器粗糙,无硬降与计分体系。
 * 重写特性:
 *  - SRS 旋转系统 + 完整踢墙表(JLSTZ / I 分表,O 免旋转)
 *  - 7-bag 随机、Next×3 预览、Hold 暂存(每块一次)、幽灵落点
 *  - 指南计分:单/双/三/四行 100/300/500/800×等级,Back-to-Back、Combo、软/硬降加分
 *  - 锁定延迟 500ms(移动/旋转重置,上限 15 次),DAS/ARR 手感优化
 *  - 等级速度曲线、消行闪白动画、Web Audio 音效、最高分持久化、触屏按钮
 */
(() => {
  'use strict';

  // ===== 常量 =====
  const COLS = 10;
  const ROWS = 20;
  const CELL = 30;
  const DAS = 150;          // 左右按键延迟自动重复
  const ARR = 40;           // 自动重复间隔
  const LOCK_DELAY = 500;   // 触底锁定延迟
  const LOCK_RESETS = 15;   // 锁定延迟最大重置次数
  const CLEAR_MS = 220;     // 消行动画时长
  const STORE_BEST = 'lf.tetris.best';
  const STORE_MUTE = 'lf.tetris.muted';

  // 方块定义:box 内基础格子,CW 旋转 (x,y)->(n-1-y,x)
  const SHAPES = {
    I: { n: 4, color: '#22d3ee', cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
    O: { n: 4, color: '#facc15', cells: [[1, 0], [2, 0], [1, 1], [2, 1]] },
    T: { n: 3, color: '#a855f7', cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
    S: { n: 3, color: '#4ade80', cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    Z: { n: 3, color: '#f87171', cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
    J: { n: 3, color: '#60a5fa', cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
    L: { n: 3, color: '#fb923c', cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  };

  // 预计算 4 个旋转态
  for (const key of Object.keys(SHAPES)) {
    const s = SHAPES[key];
    s.rotations = [s.cells];
    for (let i = 1; i < 4; i++) {
      s.rotations.push(s.rotations[i - 1].map(([x, y]) => [s.n - 1 - y, x]));
    }
  }

  // SRS 踢墙表(屏幕坐标,y 向下;由标准表 y 取反得到)
  const KICKS = {
    JLSTZ: {
      '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
      '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
      '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
      '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
      '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
      '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
      '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
      '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    },
    I: {
      '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
      '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
      '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
      '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
      '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
      '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
      '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
      '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    },
  };

  const gravityMs = (level) => Math.pow(0.8 - (level - 1) * 0.007, level - 1) * 1000;

  // ===== DOM =====
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const holdCanvas = document.getElementById('hold');
  const holdCtx = holdCanvas.getContext('2d');
  const nextCanvas = document.getElementById('next');
  const nextCtx = nextCanvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const scoreEl = $('score');
  const bestEl = $('best');
  const levelEl = $('level');
  const linesEl = $('lines');
  const overlayEl = $('overlay');
  const ovTitle = $('ov-title');
  const ovStats = $('ov-stats');
  const comboPanel = $('combo-panel');
  const comboText = $('combo-text');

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
    tone(freq, dur, type = 'square', vol = 0.1, delay = 0) {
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
    move() { this.tone(160, 0.03, 'square', 0.05); },
    rotate() { this.tone(320, 0.05, 'square', 0.08); },
    lock() { this.tone(120, 0.06, 'sawtooth', 0.08); },
    hard() { this.tone(90, 0.1, 'sawtooth', 0.12); this.tone(60, 0.12, 'sawtooth', 0.1, 0.05); },
    hold() { this.tone(440, 0.06, 'triangle', 0.1); },
    clear(n) {
      const base = [0, 330, 392, 494, 587][n] || 330;
      for (let i = 0; i < Math.min(n + 1, 4); i++) this.tone(base * Math.pow(1.26, i), 0.1, 'triangle', 0.13, i * 0.07);
    },
    levelup() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.14, i * 0.09)); },
    over() { [392, 311, 262, 196].forEach((f, i) => this.tone(f, 0.2, 'sawtooth', 0.11, i * 0.16)); },
  };

  // ===== 状态 =====
  const state = {
    mode: 'ready',            // ready | playing | paused | clearing | over
    board: [],                // board[r][c] = color | null
    cur: null,                // {type, rot, x, y}
    hold: null,
    holdUsed: false,
    bag: [],
    queue: [],
    score: 0,
    lines: 0,
    level: 1,
    combo: -1,
    b2b: false,               // 连续 Tetris
    dropAcc: 0,               // 重力累积器
    softDrop: false,
    lockTimer: 0,
    lockResets: 0,
    grounded: false,
    clearing: { rows: [], t0: 0 },
    keys: {},                 // DAS 状态
  };

  const best = () => Number(localStorage.getItem(STORE_BEST) || 0);

  function refillBag() {
    const types = Object.keys(SHAPES);
    for (let i = types.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [types[i], types[j]] = [types[j], types[i]];
    }
    state.bag.push(...types);
  }

  function nextType() {
    if (state.bag.length < 7) refillBag();
    return state.bag.shift();
  }

  function spawn(type, keepHold) {
    const t = type || state.queue.shift();
    state.queue.push(nextType());
    const piece = { type: t, rot: 0, x: 3, y: -1 };
    if (collides(piece, 0, 0)) {
      // 出生点被堵 → 顶死
      state.cur = piece;
      gameOver();
      return;
    }
    state.cur = piece;
    if (!keepHold) state.holdUsed = false;   // 暂存交换时不重置"每块一次"限制
    state.dropAcc = 0;
    state.grounded = false;
    state.lockTimer = 0;
    state.lockResets = 0;
  }

  function cellsOf(piece, rot = piece.rot, dx = 0, dy = 0) {
    const base = SHAPES[piece.type].rotations[rot];
    return base.map(([x, y]) => [piece.x + x + dx, piece.y + y + dy]);
  }

  function collides(piece, dx = 0, dy = 0, rot = piece.rot) {
    for (const [x, y] of cellsOf(piece, rot, dx, dy)) {
      if (x < 0 || x >= COLS || y >= ROWS) return true;
      if (y >= 0 && state.board[y][x]) return true;
    }
    return false;
  }

  // ===== 操作 =====
  function tryMove(dx, dy) {
    if (!state.cur || state.mode !== 'playing') return false;
    if (collides(state.cur, dx, dy)) return false;
    state.cur.x += dx;
    state.cur.y += dy;
    if (state.grounded && dy === 0) resetLock();
    sound.move();
    return true;
  }

  function rotate(dir) {          // dir: 1 顺时针, -1 逆时针
    const p = state.cur;
    if (!p || state.mode !== 'playing' || p.type === 'O') return;
    const from = p.rot;
    const to = (p.rot + dir + 4) % 4;
    const table = p.type === 'I' ? KICKS.I : KICKS.JLSTZ;
    const kicks = table[`${from}>${to}`] || [[0, 0]];
    for (const [kx, ky] of kicks) {
      if (!collides(p, kx, ky, to)) {
        p.x += kx;
        p.y += ky;
        p.rot = to;
        resetLock();
        sound.rotate();
        return;
      }
    }
  }

  function resetLock() {
    if (state.lockResets < LOCK_RESETS) {
      state.lockTimer = 0;
      state.lockResets++;
    }
  }

  function ghostY() {
    const p = state.cur;
    let dy = 0;
    while (!collides(p, 0, dy + 1)) dy++;
    return p.y + dy;
  }

  function hardDrop() {
    if (!state.cur || state.mode !== 'playing') return;
    const dy = ghostY() - state.cur.y;
    state.score += dy * 2;
    state.cur.y += dy;
    sound.hard();
    lockPiece();
  }

  function holdPiece() {
    if (!state.cur || state.mode !== 'playing' || state.holdUsed) return;
    const prev = state.hold;
    state.hold = state.cur.type;
    state.holdUsed = true;
    sound.hold();
    if (prev) spawn(prev, true);
    else spawn(null, true);
    drawHold();
  }

  // ===== 锁定与消行 =====
  function lockPiece() {
    const p = state.cur;
    let allAbove = true;
    for (const [x, y] of cellsOf(p)) {
      if (y < 0) continue;      // 顶部之上
      state.board[y][x] = SHAPES[p.type].color;
      allAbove = false;
    }
    if (allAbove) return gameOver();   // 整块锁在场外 → 顶死
    sound.lock();

    const full = [];
    for (let r = 0; r < ROWS; r++) {
      if (state.board[r].every((c) => c)) full.push(r);
    }

    if (full.length) {
      state.mode = 'clearing';
      state.clearing = { rows: full, t0: performance.now() };
      sound.clear(full.length);
    } else {
      state.combo = -1;
      spawn();
    }
    updateHUD();
  }

  function finishClear() {
    const { rows } = state.clearing;
    const n = rows.length;
    for (const r of rows) {
      state.board.splice(r, 1);
      state.board.unshift(Array(COLS).fill(null));
    }

    // 计分(指南)
    let pts = [0, 100, 300, 500, 800][n] * state.level;
    if (n === 4 && state.b2b) pts = Math.floor(pts * 1.5);
    state.b2b = n === 4 ? true : n > 0 ? false : state.b2b;
    state.combo++;
    if (state.combo > 0) pts += 50 * state.combo * state.level;

    state.score += pts;
    state.lines += n;
    const newLevel = Math.floor(state.lines / 10) + 1;
    if (newLevel > state.level) {
      state.level = newLevel;
      sound.levelup();
    }
    if (state.combo > 0) {
      comboText.textContent = `🔥 连击 ×${state.combo}`;
      comboPanel.hidden = false;
      clearTimeout(finishClear._comboT);
      finishClear._comboT = setTimeout(() => { comboPanel.hidden = true; }, 1500);
    }

    if (state.score > best()) localStorage.setItem(STORE_BEST, String(state.score));
    updateHUD();
    state.mode = 'playing';
    spawn();
  }

  function gameOver() {
    state.mode = 'over';
    sound.over();
    if (state.score > best()) localStorage.setItem(STORE_BEST, String(state.score));
    ovTitle.textContent = '💀 游戏结束';
    $('ov-score').textContent = state.score;
    $('ov-lines').textContent = state.lines;
    $('ov-level').textContent = state.level;
    ovStats.hidden = false;
    $('btn-start').textContent = '再 来 一 局';
    overlayEl.hidden = false;
    updateHUD();
  }

  function startGame() {
    state.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    state.bag = [];
    state.queue = [nextType(), nextType(), nextType(), nextType()];
    state.hold = null;
    state.holdUsed = false;
    state.score = 0;
    state.lines = 0;
    state.level = 1;
    state.combo = -1;
    state.b2b = false;
    state.keys = {};
    state.mode = 'playing';
    overlayEl.hidden = true;
    spawn();
    drawHold();
    updateHUD();
  }

  function togglePause() {
    if (state.mode === 'playing' || state.mode === 'clearing') {
      state._pausedFrom = state.mode;
      state.mode = 'paused';
      ovTitle.textContent = '⏸ 已暂停';
      ovStats.hidden = true;
      $('btn-start').textContent = '继 续';
      overlayEl.hidden = false;
    } else if (state.mode === 'paused') {
      state.mode = state._pausedFrom || 'playing';
      state.lastFrame = performance.now();
      overlayEl.hidden = true;
    }
  }

  function updateHUD() {
    scoreEl.textContent = state.score;
    bestEl.textContent = best();
    levelEl.textContent = state.level;
    linesEl.textContent = state.lines;
  }

  // ===== 渲染 =====
  function drawCell(c, x, y, color, size = CELL) {
    c.fillStyle = color;
    c.fillRect(x, y, size, size);
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.fillRect(x, y, size, size * 0.18);
    c.fillStyle = 'rgba(0,0,0,0.22)';
    c.fillRect(x, y + size * 0.82, size, size * 0.18);
    c.strokeStyle = 'rgba(0,0,0,0.35)';
    c.lineWidth = 1;
    c.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  }

  function render(now) {
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // 网格
    ctx.strokeStyle = 'rgba(120,160,220,0.07)';
    ctx.lineWidth = 1;
    for (let i = 1; i < COLS; i++) {
      ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, canvas.height); ctx.stroke();
    }
    for (let i = 1; i < ROWS; i++) {
      ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(canvas.width, i * CELL); ctx.stroke();
    }

    const clearingRows = state.mode === 'clearing' ? state.clearing.rows : [];
    const flash = state.mode === 'clearing'
      ? 1 - (now - state.clearing.t0) / CLEAR_MS : 0;

    // 已锁定格
    for (let r = 0; r < ROWS; r++) {
      for (let c2 = 0; c2 < COLS; c2++) {
        const color = state.board[r][c2];
        if (!color) continue;
        if (clearingRows.includes(r)) {
          const a = 0.35 + 0.65 * Math.abs(Math.sin(now / 30)) * flash + 0.15;
          ctx.globalAlpha = Math.max(0.05, Math.min(1, a * flash));
          drawCell(ctx, c2 * CELL, r * CELL, '#ffffff');
          ctx.globalAlpha = 1;
        } else {
          drawCell(ctx, c2 * CELL, r * CELL, color);
        }
      }
    }

    // 幽灵块 + 当前方块
    if (state.cur && (state.mode === 'playing' || state.mode === 'paused')) {
      const p = state.cur;
      const gy = ghostY();
      const shape = SHAPES[p.type];
      for (const [x, y] of shape.rotations[p.rot]) {
        const gx = (p.x + x) * CELL;
        const gyy = (gy + y) * CELL;
        ctx.strokeStyle = shape.color + '66';
        ctx.lineWidth = 2;
        ctx.strokeRect(gx + 2, gyy + 2, CELL - 4, CELL - 4);
        ctx.fillStyle = shape.color + '14';
        ctx.fillRect(gx + 2, gyy + 2, CELL - 4, CELL - 4);
      }
      for (const [x, y] of shape.rotations[p.rot]) {
        if (p.y + y < 0) continue;
        drawCell(ctx, (p.x + x) * CELL, (p.y + y) * CELL, shape.color);
      }
    }
  }

  function drawMini(c, canvasW, canvasH, type, cx, cy) {
    if (!type) return;
    const shape = SHAPES[type];
    const size = 18;
    // 居中
    const xs = shape.rotations[0].map(([x]) => x);
    const ys = shape.rotations[0].map(([, y]) => y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const w = (maxX - minX + 1) * size;
    const h = (maxY - minY + 1) * size;
    for (const [x, y] of shape.rotations[0]) {
      drawCell(c, cx - w / 2 + (x - minX) * size, cy - h / 2 + (y - minY) * size, shape.color, size);
    }
  }

  function drawHold() {
    holdCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
    if (state.hold) {
      holdCtx.globalAlpha = state.holdUsed ? 0.35 : 1;
      drawMini(holdCtx, holdCanvas.width, holdCanvas.height, state.hold, holdCanvas.width / 2, holdCanvas.height / 2);
      holdCtx.globalAlpha = 1;
    }
  }

  function drawNext() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    state.queue.slice(0, 3).forEach((type, i) => {
      drawMini(nextCtx, nextCanvas.width, nextCanvas.height, type, nextCanvas.width / 2, 36 + i * 72);
    });
  }

  // ===== 主循环 =====
  function loop(now) {
    const dt = Math.min(50, now - (state.lastFrame || now));
    state.lastFrame = now;

    if (state.mode === 'clearing') {
      if (now - state.clearing.t0 >= CLEAR_MS) finishClear();
    } else if (state.mode === 'playing' && state.cur) {
      // DAS/ARR 左右自动重复
      for (const dir of ['left', 'right']) {
        const k = state.keys[dir];
        if (!k || !k.held) continue;
        if (now - k.t0 > DAS && now - k.lastRep > ARR) {
          if (tryMove(dir === 'left' ? -1 : 1, 0)) k.lastRep = now;
        }
      }

      // 重力 / 软降
      const g = state.softDrop ? Math.min(gravityMs(state.level) / 20, 40) : gravityMs(state.level);
      state.dropAcc += dt;
      while (state.dropAcc >= g) {
        state.dropAcc -= g;
        if (!collides(state.cur, 0, 1)) {
          state.cur.y++;
          if (state.softDrop) { state.score += 1; }
          state.grounded = false;
          state.lockTimer = 0;
        } else {
          state.grounded = true;
          break;
        }
      }

      // 触底锁定
      if (state.cur && collides(state.cur, 0, 1)) {
        state.grounded = true;
        state.lockTimer += dt;
        if (state.lockTimer >= LOCK_DELAY) lockPiece();
      }

      if (state.mode === 'playing' || state.mode === 'clearing') drawNext();
      updateHUD();
    }

    render(now);
    requestAnimationFrame(loop);
  }

  // ===== 输入 =====
  const KEY_ACT = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down',
    ArrowUp: 'rotate', KeyX: 'rotate', KeyZ: 'ccw', ControlLeft: 'ccw', ControlRight: 'ccw',
    Space: 'drop', KeyC: 'hold', ShiftLeft: 'hold', ShiftRight: 'hold',
  };

  document.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      if (state.mode === 'ready' || state.mode === 'over') startGame();
      else togglePause();
      return;
    }
    if (e.code === 'KeyR') { e.preventDefault(); startGame(); return; }
    if (e.code === 'KeyM') { toggleMute(); return; }
    if (state.mode === 'ready' || state.mode === 'over') {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); }
      return;
    }
    const act = KEY_ACT[e.code];
    if (!act) return;
    e.preventDefault();
    if (e.repeat) return;

    switch (act) {
      case 'left':
      case 'right':
        state.keys[act] = { held: true, t0: performance.now(), lastRep: 0 };
        tryMove(act === 'left' ? -1 : 1, 0);
        break;
      case 'down':
        state.softDrop = true;
        if (state.mode === 'playing' && state.cur && !collides(state.cur, 0, 1)) {
          state.cur.y++;
          state.score += 1;
          state.dropAcc = 0;
        }
        break;
      case 'rotate': rotate(1); break;
      case 'ccw': rotate(-1); break;
      case 'drop': hardDrop(); break;
      case 'hold': holdPiece(); break;
    }
  });

  document.addEventListener('keyup', (e) => {
    const act = KEY_ACT[e.code];
    if (act === 'left' || act === 'right') {
      if (state.keys[act]) state.keys[act].held = false;
    }
    if (act === 'down') state.softDrop = false;
  });

  window.addEventListener('blur', () => {
    if (state.mode === 'playing' || state.mode === 'clearing') togglePause();
    state.softDrop = false;
    Object.keys(state.keys).forEach((k) => { state.keys[k].held = false; });
  });

  // 触屏按钮
  document.querySelectorAll('.touchbar button').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.mode === 'ready' || state.mode === 'over') { startGame(); return; }
      switch (btn.dataset.act) {
        case 'left': tryMove(-1, 0); break;
        case 'right': tryMove(1, 0); break;
        case 'rotate': rotate(1); break;
        case 'down':
          if (state.mode === 'playing' && state.cur && !collides(state.cur, 0, 1)) {
            state.cur.y++;
            state.score += 1;
          }
          break;
        case 'drop': hardDrop(); break;
        case 'hold': holdPiece(); break;
      }
    });
  });

  // ===== UI =====
  function toggleMute() {
    sound.muted = !sound.muted;
    localStorage.setItem(STORE_MUTE, sound.muted ? '1' : '0');
    $('btn-mute').textContent = sound.muted ? '🔇' : '🔊';
  }

  $('btn-mute').textContent = sound.muted ? '🔇' : '🔊';
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-start').addEventListener('click', () => {
    if (state.mode === 'paused') togglePause();
    else startGame();
  });
  $('btn-pause').addEventListener('click', () => {
    if (state.mode === 'ready' || state.mode === 'over') startGame();
    else togglePause();
  });
  $('btn-restart').addEventListener('click', startGame);

  // ===== 启动 =====
  state.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  updateHUD();
  requestAnimationFrame(loop);
})();
