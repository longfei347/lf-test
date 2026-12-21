/* 国际象棋 · 中文增强重写版
 * 相对原版的核心改进:
 *  1. 修复吃过路兵 bug:原版 makeMove 先覆盖 lastMove 再用它判定过路兵,
 *     条件恒假 → 被吃的兵永远留在棋盘上;重写为 applyMove/unapplyMove
 *     增量走子(同时修复"车被吃后易位资格未失效"的规则漏洞)
 *  2. 引擎提速:攻击判定改为从目标格向外射线检测(原版全盘×全走法扫描),
 *     搜索回退由整盘深拷贝改为 undo 记录,配合吃子优先的走法排序强化 α-β 剪枝
 *  3. 四级电脑:简单(1 层+随机失误)/中等(2 层)/困难(3 层)/大师(4 层),
 *     评估 = 子力 + 位置价值表(PST),将杀分数带深度偏好(快杀优先)
 *  4. 趣味增强:悔棋、引擎提示、棋谱记谱、吃子栏与子力差、坐标、
 *     Web Audio 音效、按等级战绩持久化、❓ 中文说明
 */
(() => {
  "use strict";

  // ===== 常量 =====
  const GLYPH = {
    K: { w: "♔", b: "♚" }, Q: { w: "♕", b: "♛" }, R: { w: "♖", b: "♜" },
    B: { w: "♗", b: "♝" }, N: { w: "♘", b: "♞" }, P: { w: "♙", b: "♟" },
  };
  const VALUES = { P: 100, N: 300, B: 310, R: 500, Q: 900, K: 0 };
  const MATE = 100000;
  const FILES = "abcdefgh";

  // 位置价值表(白方视角,r=0 为第 8 横线;黑方用 7-r 镜像)
  const PST = {
    P: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [50, 50, 50, 50, 50, 50, 50, 50],
      [10, 10, 20, 30, 30, 20, 10, 10],
      [5, 5, 10, 25, 25, 10, 5, 5],
      [0, 0, 0, 20, 20, 0, 0, 0],
      [5, -5, -10, 0, 0, -10, -5, 5],
      [5, 10, 10, -20, -20, 10, 10, 5],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ],
    N: [
      [-50, -40, -30, -30, -30, -30, -40, -50],
      [-40, -20, 0, 0, 0, 0, -20, -40],
      [-30, 0, 10, 15, 15, 10, 0, -30],
      [-30, 5, 15, 20, 20, 15, 5, -30],
      [-30, 0, 15, 20, 20, 15, 0, -30],
      [-30, 5, 10, 15, 15, 10, 5, -30],
      [-40, -20, 0, 5, 5, 0, -20, -40],
      [-50, -40, -30, -30, -30, -30, -40, -50],
    ],
    B: [
      [-20, -10, -10, -10, -10, -10, -10, -20],
      [-10, 0, 0, 0, 0, 0, 0, -10],
      [-10, 0, 5, 10, 10, 5, 0, -10],
      [-10, 5, 5, 10, 10, 5, 5, -10],
      [-10, 0, 10, 10, 10, 10, 0, -10],
      [-10, 10, 10, 10, 10, 10, 10, -10],
      [-10, 5, 0, 0, 0, 0, 5, -10],
      [-20, -10, -10, -10, -10, -10, -10, -20],
    ],
    R: [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [5, 10, 10, 10, 10, 10, 10, 5],
      [-5, 0, 0, 0, 0, 0, 0, -5],
      [-5, 0, 0, 0, 0, 0, 0, -5],
      [-5, 0, 0, 0, 0, 0, 0, -5],
      [-5, 0, 0, 0, 0, 0, 0, -5],
      [-5, 0, 0, 0, 0, 0, 0, -5],
      [0, 0, 0, 5, 5, 0, 0, 0],
    ],
    Q: [
      [-20, -10, -10, -5, -5, -10, -10, -20],
      [-10, 0, 0, 0, 0, 0, 0, -10],
      [-10, 0, 5, 5, 5, 5, 0, -10],
      [-5, 0, 5, 5, 5, 5, 0, -5],
      [0, 0, 5, 5, 5, 5, 0, -5],
      [-10, 5, 5, 5, 5, 5, 0, -10],
      [-10, 0, 5, 0, 0, 0, 0, -10],
      [-20, -10, -10, -5, -5, -10, -10, -20],
    ],
    K: [
      [-30, -40, -40, -50, -50, -40, -40, -30],
      [-30, -40, -40, -50, -50, -40, -40, -30],
      [-30, -40, -40, -50, -50, -40, -40, -30],
      [-30, -40, -40, -50, -50, -40, -40, -30],
      [-20, -30, -30, -40, -40, -30, -30, -20],
      [-10, -20, -20, -20, -20, -20, -20, -10],
      [20, 20, 0, 0, 0, 0, 20, 20],
      [20, 30, 10, 0, 0, 10, 30, 20],
    ],
  };

  const LEVELS = {
    easy: { depth: 1, loose: [0.55, 0.3, 0.15] },
    medium: { depth: 2, loose: [0.75, 0.25, 0] },
    hard: { depth: 3, loose: null },
    master: { depth: 4, loose: null },
  };

  const STORE_MUTE = "lf.chess.mute";
  const STORE_LEVEL = "lf.chess.level";
  const STORE_MODE = "lf.chess.mode";
  const recKey = (l) => `lf.chess.rec.${l}`;

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const els = {
    turnDot: $("turn-dot"), turnText: $("turn-text"), turnBox: document.querySelector(".turn"),
    record: $("record"), undoBtn: $("btn-undo"), hintBtn: $("btn-hint"),
    trayBlack: $("tray-black"), trayWhite: $("tray-white"),
    movelist: $("movelist"),
    ovPromo: $("overlay-promo"), promoPieces: $("promo-pieces"),
    ovHelp: $("overlay-help"), ovOver: $("overlay-over"),
    overTitle: $("over-title"), overMsg: $("over-msg"),
  };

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
    move() { this.tone(440, 0.06, "triangle", 0.07); },
    capture() { this.tone(220, 0.09, "square", 0.09); },
    castle() { this.tone(440, 0.05, "triangle", 0.07); this.tone(520, 0.06, "triangle", 0.07, 0.09); },
    check() { this.tone(660, 0.09, "square", 0.09); this.tone(880, 0.1, "square", 0.09, 0.1); },
    promote() { [520, 660, 830].forEach((f, i) => this.tone(f, 0.08, "triangle", 0.1, i * 0.07)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, "triangle", 0.11, i * 0.1)); },
    lose() { [392, 311, 262].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.09, i * 0.14)); },
  };

  // ===== 棋局状态 =====
  let board = [];
  let turn = "w";
  let selected = null;
  let validMoves = [];
  let mode = localStorage.getItem(STORE_MODE) === "friend" ? "friend" : "ai";
  let aiLevel = localStorage.getItem(STORE_LEVEL) in LEVELS ? localStorage.getItem(STORE_LEVEL) : "easy";
  let kingMoved = { w: false, b: false };
  let rookMoved = { w: [false, false], b: [false, false] };
  let lastMove = null;
  let gameOver = false;
  let thinking = false;
  let pendingPromo = null;
  let hintSquares = [];
  let hintsLeft = 3;
  const history = [];            // {undo, san}

  const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const getPiece = (r, c) => (inBounds(r, c) ? board[r][c] : null);
  const enemy = (color) => (color === "w" ? "b" : "w");

  function initBoard() {
    board = [
      ["R", "N", "B", "Q", "K", "B", "N", "R"].map((t) => ({ type: t, color: "b" })),
      Array(8).fill(null).map(() => ({ type: "P", color: "b" })),
      ...Array(4).fill(null).map(() => Array(8).fill(null)),
      Array(8).fill(null).map(() => ({ type: "P", color: "w" })),
      ["R", "N", "B", "Q", "K", "B", "N", "R"].map((t) => ({ type: t, color: "w" })),
    ];
    turn = "w";
    selected = null;
    validMoves = [];
    kingMoved = { w: false, b: false };
    rookMoved = { w: [false, false], b: [false, false] };
    lastMove = null;
    gameOver = false;
    thinking = false;
    pendingPromo = null;
    hintSquares = [];
    hintsLeft = 3;
    history.length = 0;
  }

  // ===== 攻击判定:从目标格向外射线检测 =====
  const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];

  function isSquareAttackedBy(r, c, by) {
    const pd = by === "w" ? 1 : -1;              // 白兵从下方攻击
    for (const dc of [-1, 1]) {
      const p = getPiece(r + pd, c + dc);
      if (p && p.color === by && p.type === "P") return true;
    }
    for (const [dr, dc] of KNIGHT) {
      const p = getPiece(r + dr, c + dc);
      if (p && p.color === by && p.type === "N") return true;
    }
    for (const [dr, dc] of [...ORTH, ...DIAG]) {
      const p = getPiece(r + dr, c + dc);
      if (p && p.color === by && p.type === "K") return true;
    }
    for (const [dr, dc] of ORTH) {
      let rr = r + dr, cc = c + dc;
      while (inBounds(rr, cc)) {
        const p = board[rr][cc];
        if (p) {
          if (p.color === by && (p.type === "R" || p.type === "Q")) return true;
          break;
        }
        rr += dr; cc += dc;
      }
    }
    for (const [dr, dc] of DIAG) {
      let rr = r + dr, cc = c + dc;
      while (inBounds(rr, cc)) {
        const p = board[rr][cc];
        if (p) {
          if (p.color === by && (p.type === "B" || p.type === "Q")) return true;
          break;
        }
        rr += dr; cc += dc;
      }
    }
    return false;
  }

  function getKingPos(color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === "K" && p.color === color) return [r, c];
      }
    }
    return null;
  }

  function isCheck(color) {
    const k = getKingPos(color);
    return !!k && isSquareAttackedBy(k[0], k[1], enemy(color));
  }

  // ===== 走子 / 回退(增量,搜索与对局共用) =====
  function applyMove(from, to, promoType) {
    const [fr, fc] = from;
    const [tr, tc] = to;
    const piece = board[fr][fc];
    const color = piece.color;
    const undo = {
      from, to, piece,
      captured: board[tr][tc],
      epVictim: null,
      rookFrom: null, rookTo: null,
      promoted: false,
      prevKing: { ...kingMoved },
      prevRook: { w: [...rookMoved.w], b: [...rookMoved.b] },
      prevLastMove: lastMove,
      prevTurn: turn,
    };

    // 吃过路兵:兵斜走到空格 → 被吃兵在起点行、目标列
    if (piece.type === "P" && fc !== tc && !board[tr][tc]) {
      undo.epVictim = [fr, tc];
      board[fr][tc] = null;
    }
    // 王车易位:王横移两格,车跳到另一侧
    if (piece.type === "K" && Math.abs(tc - fc) === 2) {
      const rookCol = tc === 2 ? 0 : 7;
      const newRookCol = tc === 2 ? 3 : 5;
      undo.rookFrom = [fr, rookCol];
      undo.rookTo = [fr, newRookCol];
      board[fr][newRookCol] = board[fr][rookCol];
      board[fr][rookCol] = null;
    }

    board[tr][tc] = piece;
    board[fr][fc] = null;

    // 兵升变(默认后)
    if (piece.type === "P" && (tr === 0 || tr === 7)) {
      board[tr][tc] = { type: promoType || "Q", color };
      undo.promoted = true;
    }

    // 易位资格标志
    if (piece.type === "K") kingMoved[color] = true;
    if (piece.type === "R") {
      if (fc === 0) rookMoved[color][0] = true;
      if (fc === 7) rookMoved[color][1] = true;
    }
    if (undo.captured && undo.captured.type === "R") {   // 车被吃也失去易位资格
      const ec = undo.captured.color;
      const backRow = ec === "w" ? 7 : 0;
      if (tr === backRow) {
        if (tc === 0) rookMoved[ec][0] = true;
        if (tc === 7) rookMoved[ec][1] = true;
      }
    }

    lastMove = {
      piece: piece.type, color,
      fromR: fr, fromC: fc, toR: tr, toC: tc,
      double: piece.type === "P" && Math.abs(tr - fr) === 2,
    };
    turn = enemy(color);
    return undo;
  }

  function unapplyMove(u) {
    const [fr, fc] = u.from;
    const [tr, tc] = u.to;
    board[fr][fc] = u.piece;
    board[tr][tc] = u.captured;
    if (u.epVictim) board[u.epVictim[0]][u.epVictim[1]] = { type: "P", color: enemy(u.piece.color) };
    if (u.rookFrom) {
      board[u.rookFrom[0]][u.rookFrom[1]] = board[u.rookTo[0]][u.rookTo[1]];
      board[u.rookTo[0]][u.rookTo[1]] = null;
    }
    kingMoved = u.prevKing;
    rookMoved = u.prevRook;
    lastMove = u.prevLastMove;
    turn = u.prevTurn;
  }

  // ===== 走法生成 =====
  function getRawMoves(r, c) {
    const piece = board[r][c];
    if (!piece) return [];
    const { type, color } = piece;
    const moves = [];

    const step = (dr, dc) => {
      let rr = r + dr, cc = c + dc;
      while (inBounds(rr, cc)) {
        const t = board[rr][cc];
        if (!t) { moves.push([rr, cc]); rr += dr; cc += dc; continue; }
        if (t.color !== color) moves.push([rr, cc]);
        break;
      }
    };
    const jump = (dr, dc) => {
      const rr = r + dr, cc = c + dc;
      if (!inBounds(rr, cc)) return;
      const t = board[rr][cc];
      if (!t || t.color !== color) moves.push([rr, cc]);
    };

    if (type === "R") ORTH.forEach(([d1, d2]) => step(d1, d2));
    else if (type === "B") DIAG.forEach(([d1, d2]) => step(d1, d2));
    else if (type === "Q") [...ORTH, ...DIAG].forEach(([d1, d2]) => step(d1, d2));
    else if (type === "N") KNIGHT.forEach(([d1, d2]) => jump(d1, d2));
    else if (type === "K") {
      [...ORTH, ...DIAG].forEach(([d1, d2]) => jump(d1, d2));
      // 王车易位
      const backRow = color === "w" ? 7 : 0;
      const opp = enemy(color);
      if (!kingMoved[color] && r === backRow && c === 4 && !isSquareAttackedBy(backRow, 4, opp)) {
        if (!rookMoved[color][1] && !board[backRow][5] && !board[backRow][6]
          && !isSquareAttackedBy(backRow, 5, opp)) moves.push([backRow, 6]);
        if (!rookMoved[color][0] && !board[backRow][1] && !board[backRow][2] && !board[backRow][3]
          && !isSquareAttackedBy(backRow, 3, opp) && !isSquareAttackedBy(backRow, 2, opp)) moves.push([backRow, 2]);
      }
    } else if (type === "P") {
      const fwd = color === "w" ? -1 : 1;
      const startRow = color === "w" ? 6 : 1;
      if (inBounds(r + fwd, c) && !board[r + fwd][c]) {
        moves.push([r + fwd, c]);
        if (r === startRow && !board[r + 2 * fwd][c]) moves.push([r + 2 * fwd, c]);
      }
      for (const dc of [-1, 1]) {
        const rr = r + fwd, cc = c + dc;
        if (!inBounds(rr, cc)) continue;
        const t = board[rr][cc];
        if (t && t.color !== color) moves.push([rr, cc]);
        // 吃过路兵:对方兵刚直进两格停在本兵旁边
        if (!t && lastMove && lastMove.double && lastMove.piece === "P"
          && lastMove.color === enemy(color)
          && lastMove.toR === r && lastMove.toC === cc) moves.push([rr, cc]);
      }
    }
    return moves;
  }

  function getLegalMoves(r, c) {
    const piece = board[r][c];
    if (!piece || piece.color !== turn) return [];
    const legal = [];
    for (const to of getRawMoves(r, c)) {
      const u = applyMove([r, c], to, "Q");
      const k = getKingPos(piece.color);
      const ok = !k || !isSquareAttackedBy(k[0], k[1], enemy(piece.color));
      unapplyMove(u);
      if (ok) legal.push(to);
    }
    return legal;
  }

  function getAllMoves(color) {
    const list = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== color) continue;
        for (const to of getRawMoves(r, c)) {
          const u = applyMove([r, c], to, "Q");
          const k = getKingPos(color);
          const ok = !k || !isSquareAttackedBy(k[0], k[1], enemy(color));
          unapplyMove(u);
          if (!ok) continue;
          const victim = u.captured ? VALUES[u.captured.type] : (u.epVictim ? 100 : 0);
          list.push({ from: [r, c], to, score: victim * 10 - VALUES[p.type] + (u.promoted ? 800 : 0) });
        }
      }
    }
    // 吃子/升变优先,强化剪枝;同分随机打乱增加开局多样性
    list.sort((a, b) => b.score - a.score + (Math.random() - 0.5));
    return list;
  }

  // ===== 评估与搜索(negamax + α-β) =====
  function evaluateFor(color) {
    let score = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p) continue;
        const v = VALUES[p.type] + PST[p.type][p.color === "w" ? r : 7 - r][c];
        score += p.color === color ? v : -v;
      }
    }
    return score;
  }

  function negamax(depth, alpha, beta, color, ply) {
    const moves = getAllMoves(color);
    if (!moves.length) return isCheck(color) ? -(MATE - ply) : 0;
    if (depth <= 0) return evaluateFor(color);
    let best = -Infinity;
    for (const m of moves) {
      const u = applyMove(m.from, m.to, "Q");
      const sc = -negamax(depth - 1, -beta, -alpha, enemy(color), ply + 1);
      unapplyMove(u);
      if (sc > best) best = sc;
      if (sc > alpha) alpha = sc;
      if (alpha >= beta) break;
    }
    return best;
  }

  function bestMoveFor(color, depth, looseWeights) {
    const moves = getAllMoves(color);
    if (!moves.length) return null;
    const scored = moves.map((m) => {
      const u = applyMove(m.from, m.to, "Q");
      const sc = -negamax(depth - 1, -Infinity, Infinity, enemy(color), 1);
      unapplyMove(u);
      return { m, sc };
    });
    scored.sort((a, b) => b.sc - a.sc);
    if (!looseWeights) return scored[0].m;
    // 低等级:按权重从最靠前的几步里挑,制造"人味"失误
    const top = scored.slice(0, looseWeights.length);
    let roll = Math.random();
    for (let i = 0; i < top.length; i++) {
      roll -= looseWeights[i] || 0;
      if (roll <= 0) return top[i].m;
    }
    return top[0].m;
  }

  // ===== 记谱 =====
  function sanFor(from, to, promoType) {
    const [fr, fc] = from;
    const [tr, tc] = to;
    const piece = board[fr][fc];
    const dest = FILES[tc] + (8 - tr);
    let san;
    if (piece.type === "K" && Math.abs(tc - fc) === 2) {
      san = tc === 6 ? "O-O" : "O-O-O";
    } else if (piece.type === "P") {
      const isCapture = !!board[tr][tc] || fc !== tc;
      san = (isCapture ? FILES[fc] + "x" : "") + dest;
      if (tr === 0 || tr === 7) san += "=" + (promoType || "Q");
    } else {
      const isCapture = !!board[tr][tc];
      san = piece.type + (isCapture ? "x" : "") + dest;
    }
    return san;
  }

  function suffixFor(colorMoved) {
    // 走完之后:对方是否被将军/将死
    if (isCheck(turn)) {
      return hasAnyMove(turn) ? "+" : "#";
    }
    return "";
  }

  function hasAnyMove(color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.color === color) {
          const saved = turn;
          turn = color;
          const legal = getLegalMoves(r, c);
          turn = saved;
          if (legal.length) return true;
        }
      }
    }
    return false;
  }

  // ===== 渲染 =====
  function render() {
    boardEl.innerHTML = "";
    const checkColor = gameOver ? null : (isCheck(turn) ? turn : null);
    const kingOf = checkColor ? getKingPos(checkColor) : null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = document.createElement("div");
        sq.className = "square " + ((r + c) % 2 === 0 ? "light" : "dark");
        sq.dataset.row = r;
        sq.dataset.col = c;
        const piece = board[r][c];
        if (piece) {
          const g = document.createElement("span");
          g.className = "piece-glyph " + (piece.color === "w" ? "pw" : "pb");
          g.textContent = GLYPH[piece.type][piece.color];
          sq.appendChild(g);
        }
        if (c === 0) {
          const rk = document.createElement("span");
          rk.className = "coord rank";
          rk.textContent = String(8 - r);
          sq.appendChild(rk);
        }
        if (r === 7) {
          const fl = document.createElement("span");
          fl.className = "coord file";
          fl.textContent = FILES[c];
          sq.appendChild(fl);
        }
        if (selected && selected[0] === r && selected[1] === c) sq.classList.add("sel");
        if (validMoves.some(([mr, mc]) => mr === r && mc === c)) {
          sq.classList.add("mv");
          const selPiece = selected ? board[selected[0]][selected[1]] : null;
          const isEpCapture = selPiece && selPiece.type === "P" && !piece && selected[1] !== c;
          if (piece || isEpCapture) sq.classList.add("cap");
        }
        if (kingOf && r === kingOf[0] && c === kingOf[1]) sq.classList.add("check");
        if (lastMove && ((r === lastMove.fromR && c === lastMove.fromC) || (r === lastMove.toR && c === lastMove.toC))) {
          sq.classList.add("last-move");
        }
        if (hintSquares.some(([hr, hc]) => hr === r && hc === c)) sq.classList.add("hint-sq");
        boardEl.appendChild(sq);
      }
    }
    fitPieces();
  }

  function fitPieces() {
    const sq = boardEl.clientWidth / 8;
    boardEl.style.fontSize = Math.round(sq * 0.76) + "px";
  }
  window.addEventListener("resize", fitPieces);

  // 吃子栏与子力差(与初始数量差集,悔棋后自动正确)
  const INITIAL_COUNTS = { w: { P: 8, N: 2, B: 2, R: 2, Q: 1 }, b: { P: 8, N: 2, B: 2, R: 2, Q: 1 } };
  function renderTrays() {
    const counts = { w: {}, b: {} };
    for (const row of board) {
      for (const p of row) {
        if (p) counts[p.color][p.type] = (counts[p.color][p.type] || 0) + 1;
      }
    }
    let matW = 0;
    let matB = 0;
    const build = (capturedColor) => {
      const list = [];
      for (const t of ["Q", "R", "B", "N", "P"]) {
        const lost = Math.max(0, (INITIAL_COUNTS[capturedColor][t] || 0) - (counts[capturedColor][t] || 0));
        for (let i = 0; i < lost; i++) list.push(GLYPH[t][capturedColor]);
      }
      return list;
    };
    // 升变会造成多后:显示按类型排序即可
    els.trayWhite.innerHTML = "";
    build("b").forEach((g) => { els.trayWhite.insertAdjacentHTML("beforeend", `<span>${g}</span>`); });
    build("w").forEach((g) => { els.trayBlack.insertAdjacentHTML("beforeend", `<span>${g}</span>`); });
    for (const t of ["Q", "R", "B", "N", "P"]) {
      matW += ((counts.w[t] || 0) - (INITIAL_COUNTS.w[t] || 0)) * VALUES[t];
      matB += ((counts.b[t] || 0) - (INITIAL_COUNTS.b[t] || 0)) * VALUES[t];
    }
    const diff = (matW - matB) / 100;
    if (diff > 0) els.trayWhite.insertAdjacentHTML("beforeend", `<span class="mat">+${diff}</span>`);
    if (diff < 0) els.trayBlack.insertAdjacentHTML("beforeend", `<span class="mat">+${-diff}</span>`);
  }

  function renderMoveList() {
    els.movelist.innerHTML = "";
    if (!history.length) {
      els.movelist.innerHTML = '<div class="mv-empty">尚无着法 · 白先行</div>';
      return;
    }
    for (let i = 0; i < history.length; i += 2) {
      const row = document.createElement("div");
      row.className = "mv-row";
      const no = Math.floor(i / 2) + 1;
      const w = history[i] ? history[i].san : "";
      const b = history[i + 1] ? history[i + 1].san : "";
      row.innerHTML = `<span class="no">${no}.</span><span class="${history[i] && i === history.length - 1 ? "cur" : ""}">${w}</span><span class="${history[i + 1] && i + 1 === history.length - 1 ? "cur" : ""}">${b}</span>`;
      els.movelist.appendChild(row);
    }
    els.movelist.scrollTop = els.movelist.scrollHeight;
  }

  function updateStatus(textOverride) {
    els.record.textContent = mode === "ai"
      ? (() => {
          const rec = JSON.parse(localStorage.getItem(recKey(aiLevel)) || '{"w":0,"d":0,"l":0}');
          return `战绩 ${rec.w} 胜 · ${rec.d} 和 · ${rec.l} 负(${LEVELS[aiLevel] ? { easy: "简单", medium: "中等", hard: "困难", master: "大师" }[aiLevel] : ""})`;
        })()
      : "双人模式 · 同屏轮流";
    els.turnBox.classList.toggle("check", !gameOver && isCheck(turn));
    els.turnDot.className = "dot " + (turn === "w" ? "white" : "black");
    if (textOverride) { els.turnText.textContent = textOverride; return; }
    if (gameOver) return;
    if (isCheck(turn)) {
      els.turnText.textContent = (turn === "w" ? "白方" : "黑方") + "被将军!";
    } else if (mode === "ai") {
      els.turnText.textContent = turn === "w" ? "轮到你了(白)" : "电脑思考中…";
    } else {
      els.turnText.textContent = (turn === "w" ? "白方" : "黑方") + "走棋";
    }
    els.undoBtn.disabled = !history.length || thinking || gameOver;
    els.hintBtn.textContent = `💡 提示 ×${hintsLeft}`;
    els.hintBtn.disabled = hintsLeft <= 0 || gameOver || thinking || (mode === "ai" && turn === "b");
  }

  // ===== 对局流程 =====
  function playMove(from, to, promoType) {
    const mover = board[from[0]][from[1]];
    const san = sanFor(from, to, promoType);
    const isCapture = !!board[to[0]][to[1]] || (mover.type === "P" && from[1] !== to[1]);
    const isCastle = mover.type === "K" && Math.abs(to[1] - from[1]) === 2;
    const isPromo = mover.type === "P" && (to[0] === 0 || to[0] === 7);

    const undo = applyMove(from, to, promoType);
    history.push({ undo, san: san + suffixFor(mover.color) });
    selected = null;
    validMoves = [];
    hintSquares = [];

    if (isPromo) sound.promote();
    else if (isCapture) sound.capture();
    else if (isCastle) sound.castle();
    else sound.move();
    if (!gameOver && isCheck(turn)) sound.check();

    render();
    renderTrays();
    renderMoveList();
    checkGameEnd();
    updateStatus();
    if (!gameOver && mode === "ai" && turn === "b") scheduleAi();
  }

  function checkGameEnd() {
    if (hasAnyMove(turn)) return;
    if (isCheck(turn)) {
      gameOver = true;
      const winner = enemy(turn);
      if (mode === "ai") {
        bumpRecord(winner === "w" ? "w" : "l");
        $("over-title").textContent = winner === "w" ? "🎉 你赢了!将杀" : "🤖 电脑将杀获胜";
        winner === "w" ? sound.win() : sound.lose();
      } else {
        $("over-title").textContent = "⚔️ 将杀!";
        sound.win();
      }
      els.overMsg.textContent = `${winner === "w" ? "白方" : "黑方"}获胜 · 共 ${Math.ceil(history.length / 2)} 回合`;
    } else {
      gameOver = true;
      if (mode === "ai") bumpRecord("d");
      $("over-title").textContent = "🤝 逼和";
      els.overMsg.textContent = "无子可动且未被将军,和棋";
      sound.lose();
    }
    setTimeout(() => { els.ovOver.hidden = false; }, 500);
  }

  function bumpRecord(key) {
    const rec = JSON.parse(localStorage.getItem(recKey(aiLevel)) || '{"w":0,"d":0,"l":0}');
    rec[key] = (rec[key] || 0) + 1;
    localStorage.setItem(recKey(aiLevel), JSON.stringify(rec));
  }

  function scheduleAi() {
    thinking = true;
    updateStatus("电脑思考中…");
    setTimeout(() => {
      if (gameOver || mode !== "ai" || turn !== "b") { thinking = false; return; }
      const cfg = LEVELS[aiLevel];
      const move = bestMoveFor("b", cfg.depth, cfg.loose);
      thinking = false;
      if (move) playMove(move.from, move.to, "Q");
      else updateStatus();
    }, 320);
  }

  function undoMove() {
    if (!history.length || thinking || gameOver) return;
    const steps = mode === "ai" && history.length >= 2 && history[history.length - 1].undo.piece.color === "b" ? 2 : 1;
    for (let i = 0; i < steps && history.length; i++) {
      unapplyMove(history.pop().undo);
    }
    selected = null;
    validMoves = [];
    hintSquares = [];
    render();
    renderTrays();
    renderMoveList();
    updateStatus();
  }

  function useHint() {
    if (hintsLeft <= 0 || gameOver || thinking) return;
    if (mode === "ai" && turn === "b") return;
    const move = bestMoveFor(turn, 3, null);
    if (!move) return;
    hintsLeft--;
    hintSquares = [move.from, move.to];
    render();
    updateStatus();
    sound.tone(980, 0.1, "triangle", 0.1);
    setTimeout(() => {
      hintSquares = [];
      if (!gameOver) render();
    }, 2200);
  }

  // ===== 升变 =====
  function showPromotion(from, to) {
    pendingPromo = { from, to };
    els.ovPromo.hidden = false;
    els.promoPieces.innerHTML = "";
    for (const t of ["Q", "R", "B", "N"]) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "promo-btn";
      btn.textContent = GLYPH[t][board[from[0]][from[1]].color];
      btn.addEventListener("click", () => {
        els.ovPromo.hidden = true;
        const p = pendingPromo;
        pendingPromo = null;
        playMove(p.from, p.to, t);
      });
      els.promoPieces.appendChild(btn);
    }
  }

  // ===== 输入 =====
  boardEl.addEventListener("click", (e) => {
    if (gameOver || thinking || pendingPromo) return;
    if (mode === "ai" && turn === "b") return;
    const sq = e.target.closest(".square");
    if (!sq) return;
    const r = Number(sq.dataset.row);
    const c = Number(sq.dataset.col);
    const piece = board[r][c];

    if (selected) {
      const [sr, sc] = selected;
      if (validMoves.some(([tr, tc]) => tr === r && tc === c)) {
        const mover = board[sr][sc];
        if (mover.type === "P" && (r === 0 || r === 7)) return showPromotion([sr, sc], [r, c]);
        return playMove([sr, sc], [r, c]);
      }
      selected = null;
      validMoves = [];
    }
    if (piece && piece.color === turn) {
      selected = [r, c];
      validMoves = getLegalMoves(r, c);
    }
    render();
  });

  // ===== 控件 =====
  function newGame() {
    initBoard();
    els.ovOver.hidden = true;
    els.ovPromo.hidden = true;
    render();
    renderTrays();
    renderMoveList();
    updateStatus();
  }

  document.querySelectorAll("#mode-switch .seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      if (b.dataset.mode === mode) return;
      mode = b.dataset.mode;
      localStorage.setItem(STORE_MODE, mode);
      document.querySelectorAll("#mode-switch .seg-btn").forEach((x) => x.classList.toggle("active", x === b));
      newGame();
    });
  });

  document.querySelectorAll("#level-switch .seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      if (b.dataset.level === aiLevel) return;
      aiLevel = b.dataset.level;
      localStorage.setItem(STORE_LEVEL, aiLevel);
      document.querySelectorAll("#level-switch .seg-btn").forEach((x) => x.classList.toggle("active", x === b));
      updateStatus();          // 等级即时生效,不重开棋局
    });
  });

  $("btn-new").addEventListener("click", newGame);
  $("btn-again").addEventListener("click", newGame);
  els.undoBtn.addEventListener("click", undoMove);
  els.hintBtn.addEventListener("click", useHint);
  $("btn-help").addEventListener("click", () => { els.ovHelp.hidden = false; });
  $("btn-help-close").addEventListener("click", () => { els.ovHelp.hidden = true; });
  $("btn-mute").addEventListener("click", () => {
    sound.muted = !sound.muted;
    localStorage.setItem(STORE_MUTE, sound.muted ? "1" : "0");
    $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";
  });
  $("btn-mute").textContent = sound.muted ? "🔇" : "🔊";

  // ===== 启动 =====
  document.querySelectorAll("#mode-switch .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === mode);
  });
  document.querySelectorAll("#level-switch .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.level === aiLevel);
  });
  newGame();
})();
