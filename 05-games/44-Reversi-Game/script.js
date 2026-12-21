/**
 * 黑白棋(Reversi / 奥赛罗)
 * 在原版基础上优化:
 *  - 界面与玩法说明全面中文化
 *  - 修复"跳过"提示被立即覆盖而永远看不到的问题
 *  - 新增落子/翻子动画(翻子按顺序错落翻转,还原核心机制的视觉反馈)
 *  - 棋盘改为事件委托,不再每次渲染挂 64 个监听器;缓存 DOM 引用
 *  - 合并 afterMove/beginPlayer 的重复合法步计算,移除撤销里的死分支
 *
 * 棋盘: 0 空 | 1 黑(玩家) | -1 白(AI)
 * 简单=随机 AI(偏边上) + 提示 + 无限撤销;中等=贪心 AI + 3 次撤销;困难=极小极大 + 不可撤销
 */
(function () {
  "use strict";

  const SIZE = 8;
  const EMPTY = 0;
  const BLACK = 1;
  const WHITE = -1;
  const DIRS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1], [0, 1],
    [1, -1], [1, 0], [1, 1],
  ];

  const WEIGHTS = [
    [100, -20, 10, 5, 5, 10, -20, 100],
    [-20, -40, -5, -5, -5, -5, -40, -20],
    [10, -5, 2, 1, 1, 2, -5, 10],
    [5, -5, 1, 0, 0, 1, -5, 5],
    [5, -5, 1, 0, 0, 1, -5, 5],
    [10, -5, 2, 1, 1, 2, -5, 10],
    [-20, -40, -5, -5, -5, -5, -40, -20],
    [100, -20, 10, 5, 5, 10, -20, 100],
  ];

  const LEVELS = {
    easy: { label: "简单", ai: "random", hint: true, undo: Infinity, delay: 250 },
    medium: { label: "中等", ai: "greedy", hint: false, undo: 3, delay: 400 },
    hard: { label: "困难", ai: "minimax", hint: false, undo: 0, delay: 600 },
  };

  // ----- DOM 引用(只取一次) -----
  const boardEl = document.getElementById("board");
  const levelScreen = document.getElementById("levelScreen");
  const gameScreen = document.getElementById("gameScreen");
  const levelBadge = document.getElementById("levelBadge");
  const scoreLabel = document.getElementById("scoreLabel");
  const turnLabel = document.getElementById("turnLabel");
  const hintBtn = document.getElementById("hintBtn");
  const undoBtn = document.getElementById("undoBtn");
  const resultOverlay = document.getElementById("resultOverlay");
  const resultTitle = document.getElementById("resultTitle");
  const resultMessage = document.getElementById("resultMessage");
  const helpOverlay = document.getElementById("helpOverlay");

  // ----- 状态 -----
  let board = [];
  let level = "easy";
  let current = BLACK;
  let gameOver = false;
  let aiThinking = false;
  let legal = [];
  let hintSquare = null;
  let history = [];
  let undosLeft = Infinity;
  let lastMove = null;   // {r, c, flips} 用于翻子动画

  // ----- 棋盘逻辑 -----

  function inBounds(r, c) {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  }

  function cloneBoard(b) {
    return b.map((row) => row.slice());
  }

  function createBoard() {
    const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
    b[3][3] = WHITE;
    b[3][4] = BLACK;
    b[4][3] = BLACK;
    b[4][4] = WHITE;
    return b;
  }

  function flipsFor(b, r, c, color) {
    if (b[r][c] !== EMPTY) return [];
    const flips = [];
    for (const [dr, dc] of DIRS) {
      const line = [];
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc) && b[nr][nc] === -color) {
        line.push([nr, nc]);
        nr += dr;
        nc += dc;
      }
      if (line.length && inBounds(nr, nc) && b[nr][nc] === color) {
        flips.push(...line);
      }
    }
    return flips;
  }

  function legalMoves(b, color) {
    const moves = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const flips = flipsFor(b, r, c, color);
        if (flips.length) moves.push({ r, c, flips });
      }
    }
    return moves;
  }

  function applyMove(b, move, color) {
    const next = cloneBoard(b);
    next[move.r][move.c] = color;
    for (const [fr, fc] of move.flips) next[fr][fc] = color;
    return next;
  }

  function count(b, color) {
    let n = 0;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (b[r][c] === color) n++;
      }
    }
    return n;
  }

  // ----- AI -----

  function evaluate(b) {
    let score = 0;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (b[r][c] === BLACK) score += WEIGHTS[r][c];
        else if (b[r][c] === WHITE) score -= WEIGHTS[r][c];
      }
    }
    score += (legalMoves(b, BLACK).length - legalMoves(b, WHITE).length) * 3;
    return score;
  }

  function minimax(b, depth, maximizing, alpha, beta) {
    const color = maximizing ? BLACK : WHITE;
    const moves = legalMoves(b, color);
    if (depth === 0) return evaluate(b);

    if (!moves.length) {
      const opp = legalMoves(b, -color);
      if (!opp.length) {
        const bc = count(b, BLACK);
        const wc = count(b, WHITE);
        if (bc > wc) return 100000;
        if (wc > bc) return -100000;
        return 0;
      }
      return minimax(b, depth - 1, !maximizing, alpha, beta);
    }

    if (maximizing) {
      let best = -Infinity;
      for (const m of moves) {
        const val = minimax(applyMove(b, m, color), depth - 1, false, alpha, beta);
        best = Math.max(best, val);
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
      return best;
    }

    let best = Infinity;
    for (const m of moves) {
      const val = minimax(applyMove(b, m, color), depth - 1, true, alpha, beta);
      best = Math.min(best, val);
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    return best;
  }

  function pickAIMove() {
    const moves = legalMoves(board, WHITE);
    if (!moves.length) return null;
    const mode = LEVELS[level].ai;

    if (mode === "random") {
      const edges = moves.filter(
        (m) => m.r === 0 || m.r === 7 || m.c === 0 || m.c === 7
      );
      const pool = Math.random() < 0.3 && edges.length ? edges : moves;
      return pool[Math.floor(Math.random() * pool.length)];
    }

    if (mode === "greedy") {
      const corners = moves.filter(
        (m) => (m.r === 0 || m.r === 7) && (m.c === 0 || m.c === 7)
      );
      if (corners.length) return corners[0];
      moves.sort((a, b) => b.flips.length - a.flips.length);
      return moves[0];
    }

    let bestScore = Infinity;
    let best = [];
    for (const m of moves) {
      const score = minimax(applyMove(board, m, WHITE), 2, true, -Infinity, Infinity);
      if (score < bestScore) {
        bestScore = score;
        best = [m];
      } else if (score === bestScore) best.push(m);
    }
    return best[Math.floor(Math.random() * best.length)];
  }

  // ----- 渲染 -----

  function render() {
    boardEl.innerHTML = "";
    const legalKeys = new Set(legal.map((m) => m.r + "," + m.c));
    // 翻子动画:被翻的棋子按翻转顺序错落播放
    const flipOrder = new Map();
    if (lastMove) {
      lastMove.flips.forEach(([fr, fc], i) => flipOrder.set(fr + "," + fc, i));
    }

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const sq = document.createElement("div");
        sq.className = "square";
        sq.dataset.r = String(r);
        sq.dataset.c = String(c);
        const key = r + "," + c;
        if (!gameOver && !aiThinking && current === BLACK && legalKeys.has(key)) {
          sq.classList.add("legal");
        }
        if (hintSquare && hintSquare.r === r && hintSquare.c === c) {
          sq.classList.add("hint");
        }
        const v = board[r][c];
        if (v !== EMPTY) {
          const d = document.createElement("div");
          d.className = "disc " + (v === BLACK ? "black" : "white");
          if (lastMove) {
            if (lastMove.r === r && lastMove.c === c) {
              d.classList.add("drop");
            } else if (flipOrder.has(key)) {
              d.classList.add("flipped");
              d.style.animationDelay = 60 + flipOrder.get(key) * 60 + "ms";
            }
          }
          sq.appendChild(d);
        }
        boardEl.appendChild(sq);
      }
    }
    updateScore();
    updateButtons();
  }

  function updateScore() {
    scoreLabel.textContent = "● " + count(board, BLACK) + " · ○ " + count(board, WHITE);
  }

  function updateButtons() {
    const cfg = LEVELS[level];
    hintBtn.classList.toggle("hidden", !cfg.hint);
    hintBtn.disabled = gameOver || aiThinking || current !== BLACK;
    const showUndo = cfg.undo > 0;
    undoBtn.classList.toggle("hidden", !showUndo);
    undoBtn.disabled =
      !showUndo || history.length === 0 || undosLeft <= 0 || aiThinking || gameOver;
    undoBtn.textContent = cfg.undo === Infinity ? "撤销" : "撤销 (" + undosLeft + ")";
  }

  // ----- 回合流转 -----

  function afterMove() {
    hintSquare = null;
    const mover = current;
    const opp = -mover;
    const oppMoves = legalMoves(board, opp);
    if (oppMoves.length) {
      current = opp;
      if (opp === WHITE) startAI();
      else beginPlayer(oppMoves);
      return;
    }
    // 对方无处可落:若本方也无处可落则结束,否则本方继续(带跳过提示)
    const again = legalMoves(board, mover);
    if (!again.length) {
      endGame();
      return;
    }
    current = mover;
    if (mover === WHITE) startAI("你跳过 · AI 思考中…");
    else beginPlayer(again, "AI 跳过 · 轮到你了");
  }

  function beginPlayer(moves, notice) {
    current = BLACK;
    aiThinking = false;
    legal = moves || legalMoves(board, BLACK);
    turnLabel.classList.remove("ai");
    if (!legal.length) {
      // 防御:正常流程中 afterMove 已处理跳过,不会走到这里
      endGame();
      return;
    }
    turnLabel.textContent = notice || "轮到你了";
    render();
  }

  function startAI(notice) {
    current = WHITE;
    aiThinking = true;
    legal = [];
    hintSquare = null;
    turnLabel.textContent = notice || "AI 思考中…";
    turnLabel.classList.add("ai");
    render();
    setTimeout(() => {
      if (gameOver) return;
      const move = pickAIMove();
      if (!move) {
        afterMove();
        return;
      }
      board = applyMove(board, move, WHITE);
      lastMove = move;
      aiThinking = false;
      afterMove();
    }, LEVELS[level].delay);
  }

  function endGame() {
    gameOver = true;
    legal = [];
    hintSquare = null;
    aiThinking = false;
    const b = count(board, BLACK);
    const w = count(board, WHITE);
    let title;
    let msg;
    if (b > w) {
      title = "你赢了!";
      msg = "黑子 " + b + " · 白子 " + w;
    } else if (w > b) {
      title = "你输了";
      msg = "黑子 " + b + " · 白子 " + w;
    } else {
      title = "平局";
      msg = "双方各 " + b + " 子。";
    }
    turnLabel.textContent = title;
    turnLabel.classList.remove("ai");
    resultTitle.textContent = title;
    resultMessage.textContent = msg;
    resultOverlay.classList.remove("hidden");
    render();
  }

  // ----- 交互 -----

  function onClick(r, c) {
    if (gameOver || aiThinking || current !== BLACK) return;
    const move = legal.find((m) => m.r === r && m.c === c);
    if (!move) return;
    history.push({
      board: cloneBoard(board),
      undosLeft,
    });
    board = applyMove(board, move, BLACK);
    lastMove = move;
    afterMove();
  }

  function doHint() {
    if (!LEVELS[level].hint || gameOver || aiThinking || current !== BLACK) return;
    if (!legal.length) return;
    const corners = legal.filter(
      (m) => (m.r === 0 || m.r === 7) && (m.c === 0 || m.c === 7)
    );
    hintSquare = corners[0] || legal.slice().sort((a, b) => b.flips.length - a.flips.length)[0];
    // 提示只是重绘高亮,不重播上一步的翻子动画
    const keep = lastMove;
    lastMove = null;
    render();
    lastMove = keep;
  }

  function doUndo() {
    if (undosLeft <= 0 || !history.length || aiThinking || gameOver) return;
    const snap = history.pop();
    board = snap.board;
    undosLeft = snap.undosLeft - 1;   // 恢复到落子前的剩余次数,再扣掉本次撤销
    current = BLACK;   // 快照都保存于玩家落子前
    hintSquare = null;
    lastMove = null;
    gameOver = false;
    resultOverlay.classList.add("hidden");
    beginPlayer();
  }

  function startGame(selectedLevel) {
    level = selectedLevel;
    const cfg = LEVELS[level];
    levelBadge.textContent = cfg.label;
    board = createBoard();
    current = BLACK;
    gameOver = false;
    aiThinking = false;
    hintSquare = null;
    lastMove = null;
    history = [];
    undosLeft = cfg.undo;
    resultOverlay.classList.add("hidden");
    levelScreen.classList.add("hidden");
    gameScreen.classList.remove("hidden");
    beginPlayer();
  }

  function goToLevel() {
    gameScreen.classList.add("hidden");
    resultOverlay.classList.add("hidden");
    levelScreen.classList.remove("hidden");
  }

  // ----- 事件绑定(棋盘用事件委托,只绑一次) -----

  boardEl.addEventListener("click", (e) => {
    const sq = e.target.closest(".square");
    if (!sq) return;
    onClick(Number(sq.dataset.r), Number(sq.dataset.c));
  });

  document.querySelectorAll(".level-btn").forEach((btn) => {
    btn.addEventListener("click", () => startGame(btn.dataset.level));
  });
  document.getElementById("newGameBtn").addEventListener("click", () => startGame(level));
  document.getElementById("playAgainBtn").addEventListener("click", () => startGame(level));
  document.getElementById("changeLevelBtn").addEventListener("click", goToLevel);
  document.getElementById("changeLevelFromResultBtn").addEventListener("click", goToLevel);
  document.getElementById("hintBtn").addEventListener("click", doHint);
  document.getElementById("undoBtn").addEventListener("click", doUndo);
  document.getElementById("helpBtnLevel").addEventListener("click", () =>
    helpOverlay.classList.remove("hidden")
  );
  document.getElementById("helpBtnGame").addEventListener("click", () =>
    helpOverlay.classList.remove("hidden")
  );
  document.getElementById("helpClose").addEventListener("click", () =>
    helpOverlay.classList.add("hidden")
  );
  helpOverlay.addEventListener("click", (e) => {
    if (e.target === helpOverlay) helpOverlay.classList.add("hidden");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") helpOverlay.classList.add("hidden");
  });
})();
