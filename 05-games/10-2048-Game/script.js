/* 2048 · 重写版
 * 修复原版两个核心 bug:
 *  1) combineRow/Column 会跨越行/列边界错误合并(如行尾 4 与下一行行首 4)
 *  2) 按了无法移动的方向也会 generate() 生成新数字,导致"原地刷块"
 * 新增:DOM 滑动/合并/弹跳动画、撤销(最多 12 步)、2048 后可继续、
 *      触屏滑动、加分飘字、Web Audio 音效、最高分持久化
 */
(() => {
  'use strict';

  const SIZE = 4;
  const CELL = 93;
  const GAP = 12;               // (408 - 93*4) / 3
  const STORE_BEST = 'lf.2048.best';
  const STORE_MUTE = 'lf.2048.muted';

  const tilesEl = document.getElementById('tiles');
  const cellsEl = document.getElementById('cells');
  const boardEl = document.getElementById('board');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const scoreAddEl = document.getElementById('score-add');
  const overlayEl = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlay-title');
  const overlayDesc = document.getElementById('overlay-desc');
  const btnContinue = document.getElementById('btn-continue');
  const btnNew = document.getElementById('btn-new');
  const btnUndo = document.getElementById('btn-undo');
  const btnMute = document.getElementById('btn-mute');
  const btnOverlayNew = document.getElementById('btn-overlay-new');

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
    tone(freq, dur, type = 'sine', vol = 0.12, delay = 0) {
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
    move() { this.tone(180, 0.05, 'triangle', 0.06); },
    merge(v) { this.tone(240 + Math.log2(v) * 42, 0.1, 'triangle', 0.14); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.16, i * 0.12)); },
    over() { this.tone(220, 0.25, 'sawtooth', 0.1); this.tone(150, 0.4, 'sawtooth', 0.1, 0.18); },
  };

  // ===== 状态 =====
  let grid;                     // grid[r][c] = tile | null
  let tileId = 0;
  let score = 0;
  let won = false;              // 是否已达成过 2048(用于只弹一次胜利窗)
  let over = false;
  let undoStack = [];           // [{cells, score, won}]
  let dyingEls = [];            // 待移除的合并动画元素
  let inputLocked = false;

  const best = () => Number(localStorage.getItem(STORE_BEST) || 0);

  // ===== DOM 工具 =====
  const posOf = (r, c) => `translate(${c * (CELL + GAP)}px, ${r * (CELL + GAP)}px)`;

  function buildCells() {
    let html = '';
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        html += `<div class="cell" style="left:${c * (CELL + GAP)}px;top:${r * (CELL + GAP)}px"></div>`;
      }
    }
    cellsEl.innerHTML = html;
  }

  function createTileEl(tile, cls = '') {
    const el = document.createElement('div');
    el.className = `tile ${cls}`;
    el.dataset.v = tile.value;
    el.textContent = tile.value;
    const pos = posOf(tile.r, tile.c);
    el.style.setProperty('--pos', pos);
    el.style.transform = pos;
    tilesEl.appendChild(el);
    tile.el = el;
    return el;
  }

  function setTilePos(tile) {
    const pos = posOf(tile.r, tile.c);
    tile.el.style.setProperty('--pos', pos);
    tile.el.style.transform = pos;
  }

  function flushDying() {
    dyingEls.forEach((el) => el.remove());
    dyingEls = [];
  }

  // ===== 核心算法 =====
  function cellsSnapshot() {
    const cells = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) cells.push(grid[r][c] ? grid[r][c].value : 0);
    return cells;
  }

  function rebuildFromValues(values, withAnim = false) {
    flushDying();
    tilesEl.innerHTML = '';
    grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    values.forEach((v, i) => {
      if (!v) return;
      const r = (i / SIZE) | 0;
      const c = i % SIZE;
      const tile = { id: ++tileId, value: v, r, c };
      grid[r][c] = tile;
      createTileEl(tile, withAnim ? 'new' : '');
    });
  }

  function emptyCells() {
    const out = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!grid[r][c]) out.push([r, c]);
    return out;
  }

  function spawnTile() {
    const empties = emptyCells();
    if (!empties.length) return;
    const [r, c] = empties[(Math.random() * empties.length) | 0];
    const tile = { id: ++tileId, value: Math.random() < 0.9 ? 2 : 4, r, c };
    grid[r][c] = tile;
    createTileEl(tile, 'new');
  }

  function movesAvailable() {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const t = grid[r][c];
        if (!t) return true;
        if (c + 1 < SIZE && grid[r][c + 1] && grid[r][c + 1].value === t.value) return true;
        if (r + 1 < SIZE && grid[r + 1][c] && grid[r + 1][c].value === t.value) return true;
      }
    }
    return false;
  }

  // 一次移动:按方向逐行/列"压缩 + 相邻同值合并一次"
  function move(dr, dc) {
    if (over || inputLocked) return false;

    undoStack.push({ cells: cellsSnapshot(), score, won });
    if (undoStack.length > 12) undoStack.shift();
    btnUndo.disabled = false;

    flushDying();
    let moved = false;
    let gained = 0;
    const mergedThisMove = new Set();

    const rs = dr === 1 ? [3, 2, 1, 0] : [0, 1, 2, 3];
    const cs = dc === 1 ? [3, 2, 1, 0] : [0, 1, 2, 3];

    for (const r of rs) {
      for (const c of cs) {
        const tile = grid[r][c];
        if (!tile) continue;
        let nr = r;
        let nc = c;
        let target = null;      // 被合并的目标格
        for (;;) {
          const tr = nr + dr;
          const tc = nc + dc;
          if (tr < 0 || tr >= SIZE || tc < 0 || tc >= SIZE) break;
          const next = grid[tr][tc];
          if (!next) { nr = tr; nc = tc; continue; }
          if (next.value === tile.value && !mergedThisMove.has(next.id)) target = next;
          break;
        }
        if (target) {
          // 合并:两块滑到 target 位置,动画后替换为新块
          grid[r][c] = null;
          grid[target.r][target.c] = null;
          mergedThisMove.add(target.id);
          tile.r = target.r; tile.c = target.c;
          target.r = target.r; target.c = target.c;
          setTilePos(tile);
          setTilePos(target);
          dyingEls.push(tile.el, target.el);
          const merged = { id: ++tileId, value: tile.value * 2, r: tile.r, c: tile.c };
          grid[merged.r][merged.c] = merged;
          createTileEl(merged, 'merged');
          gained += merged.value;
          moved = true;
        } else if (nr !== r || nc !== c) {
          grid[r][c] = null;
          tile.r = nr; tile.c = nc;
          grid[nr][nc] = tile;
          setTilePos(tile);
          moved = true;
        }
      }
    }

    if (!moved) {
      undoStack.pop();          // 无效移动不留撤销记录
      btnUndo.disabled = !undoStack.length;
      return false;
    }

    if (gained) {
      score += gained;
      showGain(gained);
      sound.merge(gained);
    } else {
      sound.move();
    }
    scoreEl.textContent = score;
    if (score > best()) {
      localStorage.setItem(STORE_BEST, String(score));
      bestEl.textContent = score;
    }

    spawnTile();                // 只有真的移动了才生成新块(修复原版 bug)

    if (!won && gained >= 2048 && grid.flat().some((t) => t && t.value >= 2048)) {
      won = true;
      sound.win();
      showOverlay('🎉 你赢了!', `达成 2048!当前分数 ${score},还能继续挑战更高数字`, true);
    } else if (!movesAvailable()) {
      over = true;
      sound.over();
      showOverlay('游戏结束', `无路可走了,本局得分 ${score}`, false);
    }
    return true;
  }

  function showGain(gained) {
    scoreAddEl.textContent = `+${gained}`;
    scoreAddEl.classList.remove('show');
    void scoreAddEl.offsetWidth;   // 重置动画
    scoreAddEl.classList.add('show');
  }

  function showOverlay(title, desc, canContinue) {
    overlayTitle.textContent = title;
    overlayDesc.textContent = desc;
    btnContinue.hidden = !canContinue;
    overlayEl.hidden = false;
  }

  function hideOverlay() { overlayEl.hidden = true; }

  function undo() {
    if (!undoStack.length) return;
    const snap = undoStack.pop();
    score = snap.score;
    won = snap.won;
    over = false;
    hideOverlay();
    scoreEl.textContent = score;
    rebuildFromValues(snap.cells);
    btnUndo.disabled = !undoStack.length;
    sound.move();
  }

  function newGame() {
    grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    score = 0;
    won = false;
    over = false;
    undoStack = [];
    btnUndo.disabled = true;
    scoreEl.textContent = 0;
    bestEl.textContent = best();
    hideOverlay();
    rebuildFromValues(Array(16).fill(0));
    spawnTile();
    spawnTile();
  }

  // ===== 输入 =====
  const KEY_MOVE = {
    ArrowUp: [-1, 0], KeyW: [-1, 0],
    ArrowDown: [1, 0], KeyS: [1, 0],
    ArrowLeft: [0, -1], KeyA: [0, -1],
    ArrowRight: [0, 1], KeyD: [0, 1],
  };

  document.addEventListener('keydown', (e) => {
    if (e.code === 'KeyZ') { undo(); return; }
    if (e.code === 'KeyR') { newGame(); return; }
    const mv = KEY_MOVE[e.code];
    if (mv) {
      e.preventDefault();
      move(mv[0], mv[1]);
    }
  });

  // 触屏滑动
  let touch = null;
  boardEl.addEventListener('touchstart', (e) => {
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  boardEl.addEventListener('touchend', (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1);
    else move(dy > 0 ? 1 : -1, 0);
  }, { passive: true });

  // 鼠标拖拽滑动(桌面增强)
  let drag = null;
  boardEl.addEventListener('mousedown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('mouseup', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag = null;
    if (Math.abs(dx) < 40 && Math.abs(dy) < 40) return;
    if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1);
    else move(dy > 0 ? 1 : -1, 0);
  });

  btnUndo.addEventListener('click', undo);
  btnNew.addEventListener('click', newGame);
  btnOverlayNew.addEventListener('click', newGame);
  btnContinue.addEventListener('click', hideOverlay);
  btnMute.addEventListener('click', () => {
    sound.muted = !sound.muted;
    localStorage.setItem(STORE_MUTE, sound.muted ? '1' : '0');
    btnMute.textContent = sound.muted ? '🔇' : '🔊';
  });
  btnMute.textContent = sound.muted ? '🔇' : '🔊';

  // ===== 启动 =====
  buildCells();
  newGame();
})();
