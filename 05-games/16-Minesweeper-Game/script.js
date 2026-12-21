/* 扫雷 · 重写版
 * 原版问题:第一次点击就可能踩雷、无计时、无难度选择、旗子靠切换按钮
 *          (极易误触)、无胜负判定闭环、残留 console.log。
 * 重写特性:
 *  - 首次点击保证安全(点击后才布雷,并避开其 3×3 邻域)
 *  - 初/中/高三级难度 + 各难度最佳时间纪录
 *  - 右键/长按插旗、双击已翻开数字"快翻"周围(chording)
 *  - 计时器、雷数计数、表情按钮(🙂😮😎😵)、失败震动效果
 */
(() => {
  'use strict';

  const DIFFS = {
    easy:   { rows: 9,  cols: 9,  mines: 10, label: '初级' },
    medium: { rows: 16, cols: 16, mines: 40, label: '中级' },
    hard:   { rows: 16, cols: 30, mines: 99, label: '高级' },
  };
  const NUM_COLORS = ['', '#2563eb', '#16a34a', '#dc2626', '#1e40af', '#92400e', '#0d9488', '#334155', '#71717a'];

  const boardEl = document.getElementById('board');
  const minesEl = document.getElementById('mines-left');
  const timeEl = document.getElementById('time');
  const faceEl = document.getElementById('face');
  const recordsEl = document.getElementById('records');

  let diff = localStorage.getItem('lf.mines.diff') || 'easy';
  let rows, cols, mines;
  let cells;                 // cells[r][c] = {mine, adj, revealed, flagged, el}
  let firstClick;
  let revealedCount;
  let flagCount;
  let timerId = null;
  let seconds = 0;
  let mode;                  // ready | playing | won | lost

  const bestKey = () => `lf.mines.best.${diff}`;

  function neighbors(r, c) {
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push([nr, nc]);
      }
    }
    return out;
  }

  // ===== 布雷(首击后调用,避开首击 3×3) =====
  function placeMines(sr, sc) {
    const safe = new Set([`${sr}-${sc}`, ...neighbors(sr, sc).map(([r, c]) => `${r}-${c}`)]);
    let placed = 0;
    while (placed < mines) {
      const r = (Math.random() * rows) | 0;
      const c = (Math.random() * cols) | 0;
      if (cells[r][c].mine || safe.has(`${r}-${c}`)) continue;
      cells[r][c].mine = true;
      placed++;
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        cells[r][c].adj = neighbors(r, c).filter(([nr, nc]) => cells[nr][nc].mine).length;
      }
    }
  }

  // ===== 渲染 =====
  function buildBoard() {
    boardEl.innerHTML = '';
    boardEl.style.gridTemplateColumns = `repeat(${cols}, auto)`;
    boardEl.classList.remove('boom');
    cells = [];
    for (let r = 0; r < rows; r++) {
      const rowArr = [];
      for (let c = 0; c < cols; c++) {
        const el = document.createElement('div');
        el.className = 'cell';
        el.dataset.r = r;
        el.dataset.c = c;
        boardEl.appendChild(el);
        rowArr.push({ mine: false, adj: 0, revealed: false, flagged: false, el });
      }
      cells.push(rowArr);
    }
  }

  function updateMineCounter() {
    minesEl.textContent = String(Math.max(0, mines - flagCount)).padStart(2, '0');
  }

  function startTimer() {
    stopTimer();
    timerId = setInterval(() => {
      seconds = Math.min(999, seconds + 1);
      timeEl.textContent = seconds;
    }, 1000);
  }

  function stopTimer() {
    if (timerId) clearInterval(timerId);
    timerId = null;
  }

  function newGame() {
    const d = DIFFS[diff];
    rows = d.rows;
    cols = d.cols;
    mines = d.mines;
    firstClick = true;
    revealedCount = 0;
    flagCount = 0;
    seconds = 0;
    mode = 'ready';
    faceEl.textContent = '🙂';
    timeEl.textContent = '0';
    stopTimer();
    updateMineCounter();
    buildBoard();
    showRecords();
  }

  function showRecords() {
    const t = localStorage.getItem(bestKey());
    recordsEl.textContent = t ? `🏅 ${DIFFS[diff].label}最佳纪录:${t} 秒` : `${DIFFS[diff].label}暂无纪录,来创造第一个!`;
  }

  // ===== 交互 =====
  function reveal(r, c) {
    const cell = cells[r][c];
    if (cell.revealed || cell.flagged) return;
    // BFS 泛洪展开
    const stack = [[r, c]];
    while (stack.length) {
      const [cr, cc] = stack.pop();
      const cur = cells[cr][cc];
      if (cur.revealed || cur.flagged) continue;
      cur.revealed = true;
      revealedCount++;
      cur.el.classList.add('revealed');
      if (cur.mine) {
        cur.el.classList.add('mine-hit');
        cur.el.textContent = '💣';
        continue;
      }
      if (cur.adj > 0) {
        cur.el.textContent = cur.adj;
        cur.el.dataset.n = cur.adj;
      } else {
        for (const [nr, nc] of neighbors(cr, cc)) {
          if (!cells[nr][nc].revealed && !cells[nr][nc].flagged) stack.push([nr, nc]);
        }
      }
    }
  }

  function toggleFlag(r, c) {
    const cell = cells[r][c];
    if (cell.revealed || mode === 'won' || mode === 'lost') return;
    cell.flagged = !cell.flagged;
    cell.el.classList.toggle('flagged', cell.flagged);
    cell.el.textContent = cell.flagged ? '🚩' : '';
    flagCount += cell.flagged ? 1 : -1;
    updateMineCounter();
  }

  function lose(r, c) {
    mode = 'lost';
    stopTimer();
    faceEl.textContent = '😵';
    boardEl.classList.add('boom');
    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        const cell = cells[rr][cc];
        if (cell.mine && !cell.flagged) {
          cell.el.classList.add('revealed', 'mine-shown');
          cell.el.textContent = '💣';
        } else if (!cell.mine && cell.flagged) {
          cell.el.classList.add('wrong-flag');
          cell.el.textContent = '❌';
        }
      }
    }
  }

  function win() {
    mode = 'won';
    stopTimer();
    faceEl.textContent = '😎';
    // 剩余雷自动插旗
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = cells[r][c];
        if (cell.mine && !cell.flagged) {
          cell.flagged = true;
          cell.el.classList.add('flagged');
          cell.el.textContent = '🚩';
        }
      }
    }
    flagCount = mines;
    updateMineCounter();
    const bestTime = Number(localStorage.getItem(bestKey()) || Infinity);
    if (seconds < bestTime) {
      localStorage.setItem(bestKey(), String(seconds));
      recordsEl.textContent = `🎉 ${DIFFS[diff].label}新纪录:${seconds} 秒!`;
    } else {
      showRecords();
    }
  }

  function checkWin() {
    if (revealedCount === rows * cols - mines) win();
  }

  // 点击(翻开 / 快翻)
  function onPrimary(r, c, isDouble) {
    if (mode === 'won' || mode === 'lost') return;
    const cell = cells[r][c];

    if (firstClick) {
      firstClick = false;
      placeMines(r, c);
      mode = 'playing';
      startTimer();
    }

    if (isDouble && cell.revealed && cell.adj > 0) {
      // chording:周围旗数等于数字时翻开其余邻居
      const ns = neighbors(r, c);
      const flags = ns.filter(([nr, nc]) => cells[nr][nc].flagged).length;
      if (flags === cell.adj) {
        for (const [nr, nc] of ns) {
          if (!cells[nr][nc].flagged && !cells[nr][nc].revealed) {
            if (cells[nr][nc].mine) return lose(nr, nc);
            reveal(nr, nc);
          }
        }
        checkWin();
      }
      return;
    }

    if (cell.flagged || cell.revealed) return;
    if (cell.mine) return lose(r, c);
    reveal(r, c);
    checkWin();
  }

  // 事件绑定(事件委托)
  let lastClickT = 0;
  let lastClickCell = '';
  let longPressTimer = null;
  let suppressClick = false;

  boardEl.addEventListener('click', (e) => {
    const el = e.target.closest('.cell');
    if (!el || suppressClick) { suppressClick = false; return; }
    const r = +el.dataset.r;
    const c = +el.dataset.c;
    const now = performance.now();
    const isDouble = now - lastClickT < 300 && lastClickCell === `${r}-${c}`;
    lastClickT = now;
    lastClickCell = `${r}-${c}`;
    onPrimary(r, c, isDouble);
  });

  boardEl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const el = e.target.closest('.cell');
    if (!el) return;
    toggleFlag(+el.dataset.r, +el.dataset.c);
  });

  // 长按插旗(移动端)
  boardEl.addEventListener('touchstart', (e) => {
    const el = e.target.closest('.cell');
    if (!el) return;
    longPressTimer = setTimeout(() => {
      toggleFlag(+el.dataset.r, +el.dataset.c);
      suppressClick = true;
      if (navigator.vibrate) navigator.vibrate(30);
    }, 420);
  }, { passive: true });
  boardEl.addEventListener('touchend', () => clearTimeout(longPressTimer));
  boardEl.addEventListener('touchmove', () => clearTimeout(longPressTimer), { passive: true });

  // 中键 chording
  boardEl.addEventListener('mousedown', (e) => {
    if (e.button !== 1) return;
    e.preventDefault();
    const el = e.target.closest('.cell');
    if (!el) return;
    onPrimary(+el.dataset.r, +el.dataset.c, true);
  });

  // 表情按钮:按住时变 😮(趣味)
  faceEl.addEventListener('mousedown', () => { if (mode === 'playing') faceEl.textContent = '😮'; });
  faceEl.addEventListener('mouseup', () => { if (mode === 'playing') faceEl.textContent = '🙂'; });
  faceEl.addEventListener('mouseleave', () => { if (mode === 'playing') faceEl.textContent = '🙂'; });
  faceEl.addEventListener('click', newGame);

  // 难度切换
  document.getElementById('difficulty').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    diff = btn.dataset.diff;
    localStorage.setItem('lf.mines.diff', diff);
    document.querySelectorAll('#difficulty button').forEach((b) => b.classList.toggle('active', b === btn));
    newGame();
  });

  // ===== 启动 =====
  document.querySelectorAll('#difficulty button').forEach((b) => b.classList.toggle('active', b.dataset.diff === diff));
  newGame();
})();
