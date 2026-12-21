/* 关灯(Lights Out)· 中文优化重写版
 * 相对原版的代码优化:
 *  1. press() 不再整盘重建 DOM(原版每次点击 render() 全量重排),
 *     改为渲染时缓存 cellEls 引用表,每步只更新受影响的 ≤5 个格子
 *  2. 新增 GF(2) 高斯消元求解器:把「按哪些格」建成 n² 元异或方程组,
 *     消元求特解并枚举零空间基,得到当前局面的最优(最少步)解——
 *     状态栏实时显示「最优还需 X 步」,提示从最优解中挑一格闪烁
 *  3. 新增撤销、键盘操作(方向键 + 回车)、各难度最少步数纪录、音效;
 *     去掉 Google Fonts 依赖,全中文单屏界面
 */
(() => {
  "use strict";

  const LEVELS = {
    easy: { size: 3, minPresses: 3, maxPresses: 6 },
    medium: { size: 5, minPresses: 6, maxPresses: 14 },
    hard: { size: 7, minPresses: 10, maxPresses: 24 },
  };
  const STORE_LEVEL = "lf.lo.level";
  const STORE_MUTE = "lf.lo.mute";
  const bestKey = (l) => `lf.lo.best.${l}`;

  const $ = (id) => document.getElementById(id);
  const els = {
    board: $("board"),
    moves: $("hud-moves"),
    optimal: $("hud-optimal"),
    lit: $("hud-lit"),
    best: $("hud-best"),
    status: $("status-text"),
    hintBtn: $("btn-hint"),
    undoBtn: $("btn-undo"),
    newBtn: $("btn-new"),
    ovHelp: $("overlay-help"),
    ovOver: $("overlay-over"),
  };

  const saved = localStorage.getItem(STORE_LEVEL);
  let levelKey = saved in LEVELS ? saved : "easy";
  let size = 3;
  let grid = [];
  let cellEls = [];
  let litCount = 0;
  let moves = 0;
  let startOptimal = 0;
  let won = false;
  let undoStack = [];
  let hintsLeft = 3;
  let cursor = { r: 0, c: 0 };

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
    tone(freq, dur, type = "triangle", vol = 0.08, delay = 0, slide = 0) {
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
    press() { this.tone(480, 0.06, "triangle", 0.07); this.tone(320, 0.07, "triangle", 0.06, 0.04); },
    undo() { this.tone(400, 0.08, "triangle", 0.06, 0, -140); },
    hint() { this.tone(980, 0.1, "triangle", 0.1); this.tone(1470, 0.12, "triangle", 0.1, 0.09); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, "triangle", 0.11, i * 0.1)); },
  };

  // ===== 核心规则:按下 (r,c) 翻转十字五格,返回受影响格 =====
  const DIRS = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];

  function toggleCells(g, r, c) {
    const n = g.length;
    const affected = [];
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < n && nc >= 0 && nc < n) {
        g[nr][nc] ^= 1;
        affected.push({ r: nr, c: nc });
      }
    }
    return affected;
  }

  // ===== GF(2) 高斯消元求解器:返回最优按法 =====
  function solve(g) {
    const n = g.length;
    const N = n * n;
    const idx = (r, c) => r * n + c;
    const rows = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const row = new Uint8Array(N + 1);
        row[idx(r, c)] = 1;
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < n && nc >= 0 && nc < n && (dr || dc)) row[idx(nr, nc)] = 1;
        }
        row[N] = g[r][c];            // 按下集合的异或效果 = 当前亮灭 → 消成全灭
        rows.push(row);
      }
    }

    const pivotOf = new Array(N).fill(-1);
    let piv = 0;
    for (let col = 0; col < N && piv < N; col++) {
      let sel = -1;
      for (let r = piv; r < N; r++) {
        if (rows[r][col]) { sel = r; break; }
      }
      if (sel === -1) continue;
      [rows[piv], rows[sel]] = [rows[sel], rows[piv]];
      for (let r = 0; r < N; r++) {
        if (r !== piv && rows[r][col]) {
          for (let k = col; k <= N; k++) rows[r][k] ^= rows[piv][k];
        }
      }
      pivotOf[col] = piv;
      piv++;
    }

    // 无解检测(按构造生成,理论上不会发生)
    for (let r = 0; r < N; r++) {
      let any = false;
      for (let k = 0; k < N; k++) {
        if (rows[r][k]) { any = true; break; }
      }
      if (!any && rows[r][N]) return null;
    }

    // 特解:主元变量取 b,自由变量取 0
    const x = new Uint8Array(N);
    for (let col = 0; col < N; col++) {
      if (pivotOf[col] >= 0) x[col] = rows[pivotOf[col]][N];
    }

    const weight = (v) => {
      let w = 0;
      for (let k = 0; k < N; k++) w += v[k];
      return w;
    };

    // 零空间基(自由列),枚举组合寻找最小重量解
    const freeCols = [];
    for (let col = 0; col < N; col++) {
      if (pivotOf[col] === -1) freeCols.push(col);
    }
    let best = x;
    let bestW = weight(x);
    if (freeCols.length && freeCols.length <= 6) {
      const basis = freeCols.map((f) => {
        const v = new Uint8Array(N);
        v[f] = 1;
        for (let col = 0; col < N; col++) {
          if (pivotOf[col] >= 0) v[col] = rows[pivotOf[col]][f];
        }
        return v;
      });
      const total = 1 << basis.length;
      for (let mask = 1; mask < total; mask++) {
        const v = x.slice();
        for (let b = 0; b < basis.length; b++) {
          if (mask & (1 << b)) {
            for (let k = 0; k < N; k++) v[k] ^= basis[b][k];
          }
        }
        const w = weight(v);
        if (w < bestW) { bestW = w; best = v; }
      }
    }
    return { presses: best, weight: bestW };
  }

  const currentOptimal = () => {
    const s = solve(grid);
    return s ? s.weight : -1;
  };

  // ===== 生成(随机按下,保证可解) =====
  function generatePuzzle(n) {
    const g = Array.from({ length: n }, () => Array(n).fill(0));
    const { minPresses, maxPresses } = LEVELS[levelKey];
    const presses = minPresses + Math.floor(Math.random() * (maxPresses - minPresses + 1));
    for (let i = 0; i < presses; i++) {
      toggleCells(g, Math.floor(Math.random() * n), Math.floor(Math.random() * n));
    }
    let lit = 0;
    for (const row of g) for (const v of row) lit += v;
    if (lit === 0) toggleCells(g, 0, 0);   // 保证开局有灯亮
    return g;
  }

  // ===== 渲染(只建一次;后续按格更新) =====
  function renderBoard() {
    els.board.innerHTML = "";
    els.board.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    cellEls = Array.from({ length: size }, () => Array(size).fill(null));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cell" + (grid[r][c] ? " on" : "");
        btn.setAttribute("aria-label", `第${r + 1}行 第${c + 1}列`);
        btn.addEventListener("click", () => press(r, c));
        cellEls[r][c] = btn;
        els.board.appendChild(btn);
      }
    }
    updateCursor();
  }

  function updateCursor() {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        cellEls[r][c].classList.toggle("cursor", cursor.r === r && cursor.c === c);
      }
    }
  }

  function updateHud() {
    els.moves.textContent = String(moves);
    els.lit.textContent = String(litCount);
    els.optimal.textContent = won ? "0" : "—";
    const b = Number(localStorage.getItem(bestKey(levelKey)));
    els.best.textContent = b > 0 ? `最佳 ${b} 步` : "最佳 —";
  }

  function refreshOptimal() {
    if (won) return;
    els.optimal.textContent = String(currentOptimal());
  }

  // ===== 交互 =====
  function press(r, c) {
    if (won) return;
    const affected = toggleCells(grid, r, c);
    moves++;
    undoStack.push({ r, c });
    els.undoBtn.disabled = false;
    for (const { r: nr, c: nc } of affected) {
      const now = grid[nr][nc];
      litCount += now ? 1 : -1;
      cellEls[nr][nc].classList.toggle("on", !!now);
    }
    sound.press();
    updateHud();
    if (litCount === 0) return showWin();
    refreshOptimal();
    els.status.textContent = "";
  }

  function undo() {
    if (won || !undoStack.length) return;
    const { r, c } = undoStack.pop();
    const affected = toggleCells(grid, r, c);
    moves = Math.max(0, moves - 1);
    for (const { r: nr, c: nc } of affected) {
      const now = grid[nr][nc];
      litCount += now ? 1 : -1;
      cellEls[nr][nc].classList.toggle("on", !!now);
    }
    sound.undo();
    updateHud();
    refreshOptimal();
    els.undoBtn.disabled = undoStack.length === 0;
    els.status.textContent = "已撤销一步";
  }

  function useHint() {
    if (won || hintsLeft <= 0) return;
    const s = solve(grid);
    if (!s || s.weight === 0) return;
    const candidates = [];
    for (let k = 0; k < s.presses.length; k++) {
      if (s.presses[k]) candidates.push({ r: Math.floor(k / size), c: k % size });
    }
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    hintsLeft--;
    els.hintBtn.textContent = hintsLeft > 0 ? `💡 提示 ×${hintsLeft}` : "💡 已用完";
    els.hintBtn.disabled = hintsLeft <= 0;
    const el = cellEls[pick.r][pick.c];
    el.classList.remove("hint-flash");
    void el.offsetWidth;
    el.classList.add("hint-flash");
    setTimeout(() => el.classList.remove("hint-flash"), 2300);
    sound.hint();
    els.status.textContent = `💡 最优解包含第 ${pick.r + 1} 行第 ${pick.c + 1} 列这一格`;
  }

  function showWin() {
    won = true;
    sound.win();
    els.status.textContent = "全部熄灭,通关!";
    els.status.classList.add("win");
    const b = Number(localStorage.getItem(bestKey(levelKey)));
    const isNew = !(b > 0) || moves < b;
    if (isNew) localStorage.setItem(bestKey(levelKey), String(moves));
    const perfect = moves <= startOptimal;
    $("over-title").textContent = isNew ? "🎉 新纪录!" : "🎉 全部熄灭!";
    $("over-moves").textContent = String(moves);
    $("over-optimal").textContent = String(startOptimal);
    const bestNow = Number(localStorage.getItem(bestKey(levelKey)));
    $("over-best").textContent = bestNow > 0 ? `${bestNow} 步` : "—";
    $("over-msg").textContent = perfect
      ? "完美通关!步数达到理论最优"
      : `理论最少 ${startOptimal} 步,本局用了 ${moves} 步`;
    updateHud();
    setTimeout(() => { els.ovOver.hidden = false; }, 550);
  }

  // ===== 流程 =====
  function startPuzzle() {
    size = LEVELS[levelKey].size;
    grid = generatePuzzle(size);
    litCount = 0;
    for (const row of grid) for (const v of row) litCount += v;
    moves = 0;
    won = false;
    undoStack = [];
    hintsLeft = 3;
    cursor = { r: 0, c: 0 };
    startOptimal = currentOptimal();
    els.hintBtn.textContent = "💡 提示 ×3";
    els.hintBtn.disabled = false;
    els.undoBtn.disabled = true;
    els.ovOver.hidden = true;
    els.status.textContent = "把所有灯全部熄灭就赢";
    els.status.classList.remove("win");
    renderBoard();
    updateHud();
    refreshOptimal();
  }

  function switchLevel(lv) {
    if (lv === levelKey) return;
    levelKey = lv;
    localStorage.setItem(STORE_LEVEL, lv);
    document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.level === lv);
    });
    startPuzzle();
  }

  // ===== 键盘:方向键移动光标,回车/空格按下 =====
  document.addEventListener("keydown", (e) => {
    if (!els.ovHelp.hidden) {
      if (e.key === "Escape" || e.key === "Enter") els.ovHelp.hidden = true;
      return;
    }
    if (!els.ovOver.hidden) {
      if (e.key === "Enter") startPuzzle();
      return;
    }
    const moves3 = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    };
    if (moves3[e.key]) {
      e.preventDefault();
      cursor.r = Math.max(0, Math.min(size - 1, cursor.r + moves3[e.key][0]));
      cursor.c = Math.max(0, Math.min(size - 1, cursor.c + moves3[e.key][1]));
      updateCursor();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      press(cursor.r, cursor.c);
    } else if (e.key === "z" || e.key === "Z") {
      undo();
    }
  });

  // ===== 事件 =====
  document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
    b.addEventListener("click", () => switchLevel(b.dataset.level));
  });
  els.hintBtn.addEventListener("click", useHint);
  els.undoBtn.addEventListener("click", undo);
  els.newBtn.addEventListener("click", startPuzzle);
  $("btn-again").addEventListener("click", startPuzzle);
  $("btn-help").addEventListener("click", () => { els.ovHelp.hidden = false; });
  $("btn-help-close").addEventListener("click", () => { els.ovHelp.hidden = true; });
  $("btn-mute").addEventListener("click", () => {
    sound.muted = !sound.muted;
    localStorage.setItem(STORE_MUTE, sound.muted ? "1" : "0");
    $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";
  });
  $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";

  // ===== 启动 =====
  document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.level === levelKey);
  });
  startPuzzle();
})();
