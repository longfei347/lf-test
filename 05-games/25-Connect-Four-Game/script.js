/* 四子连线 · 重写版
 * 原版问题:纯双人同屏轮流点击("自己跟自己没法玩"),无说明、无 AI、
 * 无落子下坠规则(可点任意空格),结束时用 alert() 阻塞弹窗。
 * 重写特性:
 *  - 真正的四子规则:点击整列投子,棋子落到该列最底部空格,带下坠动画
 *  - 人机对战:极大极小搜索 + α-β 剪枝(深度 5,中心偏好 + 局面窗口估值),
 *    先算自己的一步致胜,再堵对手的一步致胜
 *  - 双人同屏模式可切换;❓ 点击弹出玩法说明(不自动弹)
 *  - 获胜四连高亮、结算面板(替代 alert)、人机战绩持久化
 */
(() => {
  "use strict";

  const ROWS = 6;
  const COLS = 7;
  const HUMAN = 1;   // 绿
  const AI = 2;      // 红
  const DEPTH = 5;
  const ORDER = [3, 2, 4, 1, 5, 0, 6];   // 搜索时优先中列
  const STORE_TALLY = "lf.c4.tally";
  const STORE_MODE = "lf.c4.mode";

  const boardEl = document.getElementById("board");
  const turnDot = document.getElementById("turn-dot");
  const turnText = document.getElementById("turn-text");
  const tallyEl = document.getElementById("tally");
  const ovHelp = document.getElementById("overlay-help");
  const ovOver = document.getElementById("overlay-over");

  let grid = [];            // grid[r][c]: 0 空 / 1 绿 / 2 红,r=0 是顶行
  let filled = 0;
  let current = HUMAN;
  let mode = localStorage.getItem(STORE_MODE) === "pvp" ? "pvp" : "ai";
  let gameOver = false;
  let busy = false;         // 电脑思考期间锁定棋盘
  let flashTimer = null;
  let gen = 0;              // 重开局代际:作废仍在途的电脑落子定时器
  let tally = { w: 0, d: 0, l: 0 };

  try {
    tally = { w: 0, d: 0, l: 0, ...JSON.parse(localStorage.getItem(STORE_TALLY) || "{}") };
  } catch (e) { /* 损坏的重置 */ }

  const cells = [];         // cells[r][c] → DOM

  // ===== 棋盘 DOM =====
  function buildBoard() {
    boardEl.innerHTML = "";
    for (let r = 0; r < ROWS; r++) {
      cells[r] = [];
      for (let c = 0; c < COLS; c++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        cell.dataset.col = String(c);
        boardEl.appendChild(cell);
        cells[r][c] = cell;
      }
    }
  }

  boardEl.addEventListener("click", (e) => {
    const cell = e.target.closest(".cell");
    if (!cell) return;
    onColumnClick(Number(cell.dataset.col));
  });

  // 悬停预览:标出该列棋子将落到的格子
  boardEl.addEventListener("pointerover", (e) => {
    const cell = e.target.closest(".cell");
    if (!cell) return;
    clearPreview();
    if (gameOver || busy || (mode === "ai" && current === AI)) return;
    const r = landingRow(grid, Number(cell.dataset.col));
    if (r >= 0) cells[r][Number(cell.dataset.col)].classList.add("preview");
  });
  boardEl.addEventListener("pointerleave", clearPreview);

  function clearPreview() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) cells[r][c].classList.remove("preview");
    }
  }

  // ===== 规则 =====
  function landingRow(g, c) {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (g[r][c] === 0) return r;
    }
    return -1;
  }

  function legalCols(g) {
    const out = [];
    for (let c = 0; c < COLS; c++) {
      if (g[0][c] === 0) out.push(c);
    }
    return out;
  }

  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

  // 从 (r,c) 出发判断 p 是否四连,返回四连的格子坐标(未连成返回 null)
  function winLine(g, r, c, p) {
    for (const [dr, dc] of DIRS) {
      const line = [[r, c]];
      for (const sign of [1, -1]) {
        let i = r + dr * sign;
        let j = c + dc * sign;
        while (i >= 0 && i < ROWS && j >= 0 && j < COLS && g[i][j] === p) {
          line.push([i, j]);
          i += dr * sign;
          j += dc * sign;
        }
      }
      if (line.length >= 4) return line.slice(0, 4);
    }
    return null;
  }

  // ===== 电脑(AI) =====
  function scoreWindow(a, p) {
    const o = 3 - p;
    let cp = 0, co = 0, ce = 0;
    for (const v of a) {
      if (v === p) cp++;
      else if (v === o) co++;
      else ce++;
    }
    if (cp === 4) return 100000;
    if (co === 4) return -100000;
    if (cp === 3 && ce === 1) return 60;
    if (co === 3 && ce === 1) return -80;
    if (cp === 2 && ce === 2) return 8;
    if (co === 2 && ce === 2) return -9;
    return 0;
  }

  function evaluate(g, p) {
    let s = 0;
    for (let r = 0; r < ROWS; r++) {
      if (g[r][3] === p) s += 4;          // 占中列更优
      else if (g[r][3] === 3 - p) s -= 4;
    }
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS - 3; c++) {
        s += scoreWindow([g[r][c], g[r][c + 1], g[r][c + 2], g[r][c + 3]], p);
      }
    }
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS - 3; r++) {
        s += scoreWindow([g[r][c], g[r + 1][c], g[r + 2][c], g[r + 3][c]], p);
      }
    }
    for (let r = 0; r < ROWS - 3; r++) {
      for (let c = 0; c < COLS - 3; c++) {
        s += scoreWindow([g[r][c], g[r + 1][c + 1], g[r + 2][c + 2], g[r + 3][c + 3]], p);
        s += scoreWindow([g[r + 3][c], g[r + 2][c + 1], g[r + 1][c + 2], g[r][c + 3]], p);
      }
    }
    return s;
  }

  function minimax(g, depth, alpha, beta, maximizing, p) {
    const legal = legalCols(g);
    if (!legal.length) return { score: 0, col: -1 };
    if (depth === 0) return { score: evaluate(g, p), col: -1 };

    const who = maximizing ? p : 3 - p;
    let bestScore = maximizing ? -Infinity : Infinity;
    let bestCol = legal[0];

    for (const c of ORDER) {
      if (!legal.includes(c)) continue;
      const r = landingRow(g, c);
      const g2 = g.map((row) => row.slice());
      g2[r][c] = who;
      let sc;
      if (winLine(g2, r, c, who)) {
        sc = (who === p ? 1 : -1) * (100000 + depth * 1000);   // 快赢优先 / 慢输拖延
      } else {
        sc = minimax(g2, depth - 1, alpha, beta, !maximizing, p).score;
      }
      if (maximizing) {
        if (sc > bestScore) { bestScore = sc; bestCol = c; }
        alpha = Math.max(alpha, sc);
      } else {
        if (sc < bestScore) { bestScore = sc; bestCol = c; }
        beta = Math.min(beta, sc);
      }
      if (beta <= alpha) break;
    }
    return { score: bestScore, col: bestCol };
  }

  function chooseAiCol() {
    const legal = legalCols(grid);
    // 1) 自己一步致胜
    for (const c of ORDER) {
      if (!legal.includes(c)) continue;
      const r = landingRow(grid, c);
      grid[r][c] = AI;
      const win = winLine(grid, r, c, AI);
      grid[r][c] = 0;
      if (win) return c;
    }
    // 2) 堵对手的一步致胜
    for (const c of ORDER) {
      if (!legal.includes(c)) continue;
      const r = landingRow(grid, c);
      grid[r][c] = HUMAN;
      const win = winLine(grid, r, c, HUMAN);
      grid[r][c] = 0;
      if (win) return c;
    }
    // 3) 搜索
    return minimax(grid, DEPTH, -Infinity, Infinity, true, AI).col;
  }

  // ===== 流程 =====
  function onColumnClick(col) {
    if (gameOver || busy) return;
    if (mode === "ai" && current === AI) return;
    const r = landingRow(grid, col);
    if (r < 0) return flashFull();
    clearPreview();
    move(r, col);
  }

  function move(r, c) {
    const p = current;
    grid[r][c] = p;
    filled++;

    const piece = document.createElement("div");
    piece.className = "piece " + (p === HUMAN ? "p1" : "p2");
    piece.style.setProperty("--fall", `${-(r + 1) * 105}%`);
    piece.style.animationDuration = `${0.32 + r * 0.05}s`;
    cells[r][c].appendChild(piece);

    const line = winLine(grid, r, c, p);
    if (line) return endGame(p, line);
    if (filled === ROWS * COLS) return endGame(0, null);

    current = 3 - current;
    updateTurn();
    if (mode === "ai" && current === AI) scheduleAi();
  }

  function scheduleAi() {
    busy = true;
    const myGen = gen;
    setTurn("red", "电脑思考中…");
    setTimeout(() => {
      if (myGen !== gen || gameOver) return;   // 局面已重置,丢弃过期落子
      const c = chooseAiCol();
      busy = false;
      const r = landingRow(grid, c);
      if (r >= 0) move(r, c);
    }, 480 + Math.random() * 320);
  }

  function endGame(winner, line) {
    gameOver = true;
    busy = false;
    clearPreview();
    if (line) {
      for (const [r, c] of line) cells[r][c].classList.add("win");
    }

    let title;
    if (winner === 0) {
      title = "🤝 平局,棋盘下满";
      if (mode === "ai") {
        tally.d++;
        localStorage.setItem(STORE_TALLY, JSON.stringify(tally));
        renderTally();
      }
    } else if (mode === "ai") {
      if (winner === HUMAN) { tally.w++; title = "🎉 你赢了!四子连线"; }
      else { tally.l++; title = "🤖 电脑赢了,再试试?"; }
      localStorage.setItem(STORE_TALLY, JSON.stringify(tally));
      renderTally();
    } else {
      title = winner === HUMAN ? "🟢 绿方四连,获胜!" : "🔴 红方四连,获胜!";
    }
    document.getElementById("over-title").textContent = title;
    setTurn(winner === AI ? "red" : "green", "本局结束");
    setTimeout(() => { ovOver.hidden = false; }, 700);
  }

  function resetBoard() {
    gen++;
    grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    filled = 0;
    current = HUMAN;
    gameOver = false;
    busy = false;
    clearTimeout(flashTimer);
    buildBoard();
    ovOver.hidden = true;
    updateTurn();
  }

  function flashFull() {
    setTurn(current === AI ? "red" : "green", "这一列已满,换一列试试");
    clearTimeout(flashTimer);
    flashTimer = setTimeout(updateTurn, 1200);
  }

  function setTurn(dotClass, text) {
    turnDot.className = "dot " + dotClass;
    turnText.textContent = text;
  }

  function updateTurn() {
    if (mode === "ai") {
      setTurn("green", "轮到你了(绿)");
    } else {
      setTurn(current === HUMAN ? "green" : "red", current === HUMAN ? "绿方回合" : "红方回合");
    }
  }

  function renderTally() {
    tallyEl.textContent = `战绩 ${tally.w} 胜 · ${tally.d} 平 · ${tally.l} 负`;
  }

  function applyMode() {
    document.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    tallyEl.style.visibility = mode === "ai" ? "visible" : "hidden";
  }

  // ===== 输入 =====
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.mode === mode) return;
      mode = btn.dataset.mode;
      localStorage.setItem(STORE_MODE, mode);
      applyMode();
      resetBoard();
    });
  });

  document.getElementById("btn-restart").addEventListener("click", resetBoard);
  document.getElementById("btn-again").addEventListener("click", resetBoard);
  document.getElementById("btn-help").addEventListener("click", () => { ovHelp.hidden = false; });
  document.getElementById("btn-help-close").addEventListener("click", () => { ovHelp.hidden = true; });

  // ===== 启动 =====
  applyMode();
  renderTally();
  resetBoard();
})();
