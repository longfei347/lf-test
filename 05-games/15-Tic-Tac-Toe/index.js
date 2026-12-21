// 井字棋：双人对战 + 人机对战（Minimax AI）
// 原版双人对战实现来自 https://www.github.com/he-is-talha

const boxEls = document.querySelectorAll('.box');
const statusEl = document.querySelector('.status');
const restartBtnEl = document.querySelector('.restartBtn');
const resetScoreBtnEl = document.querySelector('.resetScoreBtn');
const scoreYouEl = document.getElementById('scoreYou');
const scoreDrawEl = document.getElementById('scoreDraw');
const scoreOppEl = document.getElementById('scoreOpp');
const labelYouEl = document.getElementById('labelYou');
const labelOppEl = document.getElementById('labelOpp');

const xImg = "<img src='X-Player.png' alt='X'>";
const oImg = "<img src='O-Player.png' alt='O'>";

// 全部获胜连线
const win = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

// 棋盘状态："" / "X" / "O"
let options = ["", "", "", "", "", "", "", "", ""];
// 当前执子方
let player = "X";
let running = false;
// 电脑思考期间锁定棋盘
let busy = false;
let mode = 'pve';        // pve | pvp
let difficulty = 'medium'; // easy | medium | hard
let playerSide = 'X';    // 人机模式下玩家执子
let scores = { you: 0, draw: 0, opp: 0 };

// ---------- 基础判定 ----------

function getWinner(b) {
  for (let i = 0; i < win.length; i++) {
    const [a, c, d] = win[i];
    if (b[a] && b[a] === b[c] && b[a] === b[d]) {
      return { winner: b[a], line: win[i] };
    }
  }
  if (b.every(v => v)) return { winner: 'draw', line: [] };
  return null;
}

function emptyCells(b) {
  const r = [];
  for (let i = 0; i < 9; i++) if (!b[i]) r.push(i);
  return r;
}

function other(p) { return p === 'X' ? 'O' : 'X'; }

// ---------- AI ----------

// Minimax + alpha-beta 剪枝：大师难度下完美博弈，不会输
function minimax(b, turn, ai, depth, alpha, beta) {
  const res = getWinner(b);
  if (res) {
    if (res.winner === 'draw') return { score: 0, move: -1 };
    return { score: res.winner === ai ? 10 - depth : depth - 10, move: -1 };
  }
  let bestScore = (turn === ai) ? -Infinity : Infinity;
  let bestMove = -1;
  for (const m of emptyCells(b)) {
    b[m] = turn;
    const s = minimax(b, other(turn), ai, depth + 1, alpha, beta).score;
    b[m] = '';
    if (turn === ai) {
      if (s > bestScore) { bestScore = s; bestMove = m; }
      if (s > alpha) alpha = s;
    } else {
      if (s < bestScore) { bestScore = s; bestMove = m; }
      if (s < beta) beta = s;
    }
    if (beta <= alpha) break;
  }
  return { score: bestScore, move: bestMove };
}

// 一步就能赢的位置
function findWinning(b, p) {
  for (const [a, c, d] of win) {
    const vals = [b[a], b[c], b[d]];
    let mine = 0, emptyAt = -1;
    for (let j = 0; j < 3; j++) {
      if (vals[j] === p) mine++;
      else if (!vals[j]) emptyAt = [a, c, d][j];
    }
    if (mine === 2 && emptyAt >= 0) return emptyAt;
  }
  return -1;
}

function randomCell(b) {
  const cells = emptyCells(b);
  return cells[Math.floor(Math.random() * cells.length)];
}

function aiMove() {
  const ai = other(playerSide);
  let m = -1;
  if (difficulty === 'easy') {
    // 简单：能赢就赢，其余基本随机，偶尔走出好棋
    m = findWinning(options, ai);
    if (m < 0) {
      m = Math.random() < 0.2
        ? minimax(options.slice(), ai, ai, 0, -Infinity, Infinity).move
        : randomCell(options);
    }
  } else if (difficulty === 'medium') {
    // 中等：能赢就赢、会堵必胜点，其余 7 成走最优
    m = findWinning(options, ai);
    if (m < 0) m = findWinning(options, playerSide);
    if (m < 0) {
      m = Math.random() < 0.7
        ? minimax(options.slice(), ai, ai, 0, -Infinity, Infinity).move
        : randomCell(options);
    }
  } else {
    // 大师：完美 minimax，不可战胜
    m = minimax(options.slice(), ai, ai, 0, -Infinity, Infinity).move;
  }
  return m;
}

// ---------- 渲染与流程 ----------

function markOf(p) { return p === 'X' ? xImg : oImg; }

function setStatus(html) { statusEl.innerHTML = html; }

function markTag(p) {
  return '<b class="mark-' + p.toLowerCase() + '">' + p + '</b>';
}

function updateStatus() {
  if (!running) return;
  if (mode === 'pvp') {
    setStatus('轮到 ' + markTag(player) + ' 了');
  } else if (player === playerSide) {
    setStatus('你的回合（' + markTag(player) + '）');
  } else {
    setStatus('电脑思考中…');
  }
}

function updateScoreboard() {
  scoreYouEl.textContent = scores.you;
  scoreDrawEl.textContent = scores.draw;
  scoreOppEl.textContent = scores.opp;
  if (mode === 'pvp') {
    labelYouEl.textContent = '玩家 X';
    labelOppEl.textContent = '玩家 O';
  } else {
    labelYouEl.textContent = '你 (' + playerSide + ')';
    labelOppEl.textContent = '电脑 (' + other(playerSide) + ')';
  }
}

function finish(res) {
  running = false;
  busy = false;
  if (res.winner === 'draw') {
    scores.draw++;
    setStatus('平局！');
  } else {
    for (const i of res.line) boxEls[i].classList.add('win');
    if (mode === 'pvp') {
      scores[res.winner === 'X' ? 'you' : 'opp']++;
      setStatus(markTag(res.winner) + ' 获胜！🎉');
    } else if (res.winner === playerSide) {
      scores.you++;
      setStatus('你赢了！🎉 点「重新开始」再来一局');
    } else {
      scores.opp++;
      setStatus('电脑赢了，再试一次？');
    }
  }
  restartBtnEl.textContent = '再来一局 😉';
  updateScoreboard();
}

function place(i, p) {
  options[i] = p;
  boxEls[i].innerHTML = markOf(p);
  const res = getWinner(options);
  if (res) { finish(res); return true; }
  player = other(player);
  updateStatus();
  return false;
}

function boxClick(e) {
  const index = e.currentTarget.dataset.index;
  if (!running || busy || options[index]) return;
  if (mode === 'pve' && player !== playerSide) return;
  if (place(index, player)) return;
  maybeAiTurn();
}

function maybeAiTurn() {
  if (!running || mode !== 'pve' || player === playerSide) return;
  busy = true;
  statusEl.classList.add('thinking');
  setTimeout(() => {
    statusEl.classList.remove('thinking');
    place(aiMove(), player);
    busy = false;
  }, 420);
}

function newGame() {
  options = ["", "", "", "", "", "", "", "", ""];
  player = "X";
  running = true;
  busy = false;
  restartBtnEl.textContent = '重新开始';
  statusEl.classList.remove('thinking');
  boxEls.forEach(box => {
    box.innerHTML = "";
    box.classList.remove('win');
  });
  updateScoreboard();
  updateStatus();
  maybeAiTurn(); // 玩家执 O 时电脑先下
}

// ---------- 事件绑定 ----------

boxEls.forEach(box => box.addEventListener('click', boxClick));
restartBtnEl.addEventListener('click', newGame);
resetScoreBtnEl.addEventListener('click', () => {
  scores = { you: 0, draw: 0, opp: 0 };
  updateScoreboard();
});

function bindSeg(id, attr, cb) {
  const seg = document.getElementById(id);
  seg.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn || btn.classList.contains('active')) return;
    seg.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    cb(btn.dataset[attr]);
  });
}

bindSeg('modeSeg', 'mode', v => {
  mode = v;
  document.getElementById('difficultyRow').style.display = (v === 'pve') ? '' : 'none';
  document.getElementById('sideRow').style.display = (v === 'pve') ? '' : 'none';
  scores = { you: 0, draw: 0, opp: 0 };
  newGame();
});
bindSeg('diffSeg', 'diff', v => { difficulty = v; newGame(); });
bindSeg('sideSeg', 'side', v => { playerSide = v; scores = { you: 0, draw: 0, opp: 0 }; newGame(); });

newGame();
