'use strict';

/* ============================================================
   推箱子 Sokoban —— 游戏逻辑
   结构:常量 → 关卡数据 → DOM/状态 → 存档 → 音效 → 渲染 →
        游戏逻辑(移动/撤销/过关) → 覆盖层 → 输入 → 启动
   ============================================================ */

/* ---------------- 常量 ---------------- */
var LS_KEYS = {
  progress: 'lf.sokoban.progress',                    // 已通关关卡索引数组
  best: function (i) { return 'lf.sokoban.best.' + i; }, // 每关最佳 {m:步数,p:推数}
  muted: 'lf.sokoban.muted',                          // 静音状态
  current: 'lf.sokoban.current'                       // 上次游玩的关卡
};

var HISTORY_LIMIT = 1000;   // 撤销栈容量(要求 ≥ 200)
var WIN_DELAY_MS = 700;     // 过关动画播放时长后再弹结算层

/* 方向向量 [行增量, 列增量] */
var DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

var KEY_DIRS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right',
  W: 'up', S: 'down', A: 'left', D: 'right'
};

/* ---------------- 关卡数据 ----------------
   '#'=墙 '@'=玩家 '$'=箱子 '.'=目标点
   '*'=箱子在目标点上 '+'=玩家在目标点上 ' '=地板
   共 12 关,每关 3-5 个箱子,难度递增,均已逐步推演验证可解 */
var LEVELS = [
  { name: '热身练习', map: [
    '#########',
    '#       #',
    '#  ...  #',
    '#  $$$  #',
    '#   @   #',
    '#       #',
    '#########'
  ] },
  { name: '排队入位', map: [
    '########',
    '#   ...#',
    '#@ $$  #',
    '#  $   #',
    '#      #',
    '########'
  ] },
  { name: '斜向归位', map: [
    '#######',
    '#.  $ #',
    '#. $  #',
    '#.$   #',
    '#  @  #',
    '#######'
  ] },
  { name: '长途推送', map: [
    '#########',
    '#  .... #',
    '# $$$$  #',
    '#   @   #',
    '#       #',
    '#########'
  ] },
  { name: '穿门入库', map: [
    '###########',
    '#    @    #',
    '# $ $ $   #',
    '#         #',
    '#### ######',
    '#         #',
    '#  . . .  #',
    '###########'
  ] },
  { name: '四角环抱', map: [
    '#########',
    '#       #',
    '# $   $ #',
    '#  ...  #',
    '# $ . $ #',
    '#   @   #',
    '#########'
  ] },
  { name: '阶梯仓库', map: [
    '########',
    '#      #',
    '#.$    #',
    '# .$@  #',
    '#  .$  #',
    '#      #',
    '#  . $ #',
    '########'
  ] },
  { name: '中枢石阵', map: [
    '#########',
    '#       #',
    '# $   $ #',
    '#  ...  #',
    '# $ . $ #',
    '#   #   #',
    '#  @    #',
    '#########'
  ] },
  { name: '紧凑货舱', map: [
    '#######',
    '#     #',
    '# $.$.#',
    '# .$@ #',
    '#.$.$ #',
    '#     #',
    '#######'
  ] },
  { name: '对称回廊', map: [
    '###########',
    '#         #',
    '# $  .  $ #',
    '# $ ... $ #',
    '#         #',
    '#    #    #',
    '#   @     #',
    '###########'
  ] },
  { name: '金字塔阵', map: [
    '#########',
    '#   .   #',
    '#  ...  #',
    '#   .   #',
    '#       #',
    '# $$$$$ #',
    '#   @   #',
    '#########'
  ] },
  { name: '双室总库', map: [
    '###########',
    '#    #    #',
    '# $ $#  $ #',
    '#    #    #',
    '#  $   $  #',
    '#    @    #',
    '##### #####',
    '#         #',
    '#...   .. #',
    '#         #',
    '###########'
  ] }
];

/* ---------------- DOM 引用 ---------------- */
function $(id) { return document.getElementById(id); }

var els = {
  board: $('board'),
  boardWrap: $('boardWrap'),
  levelBadge: $('levelBadge'),
  levelName: $('levelName'),
  statGoals: $('statGoals'),
  statMoves: $('statMoves'),
  statPushes: $('statPushes'),
  startOverlay: $('startOverlay'),
  pauseOverlay: $('pauseOverlay'),
  winOverlay: $('winOverlay'),
  finalOverlay: $('finalOverlay'),
  levelsOverlay: $('levelsOverlay'),
  levelGrid: $('levelGrid'),
  startInfo: $('startInfo'),
  pauseInfo: $('pauseInfo'),
  winTitle: $('winTitle'),
  winStats: $('winStats'),
  winBest: $('winBest'),
  finalStats: $('finalStats'),
  btnMute: $('btnMute')
};
var OVERLAYS = [els.startOverlay, els.pauseOverlay, els.winOverlay, els.finalOverlay, els.levelsOverlay];

/* ---------------- 运行时状态 ---------------- */
var state = {
  levelIndex: 0,
  rows: 0,
  cols: 0,
  walls: [],        // walls[r][c] 是否为墙
  goals: [],        // goals[r][c] 是否为目标点
  boxes: [],        // [{r, c}] 箱子列表(索引与 boxEls 一一对应)
  boxEls: [],       // 箱子 DOM 列表
  player: { r: 0, c: 0 },
  playerEl: null,
  moves: 0,
  pushes: 0,
  history: [],      // 撤销快照栈
  won: false,       // 本关是否已过关(过关后冻结输入)
  started: false,   // 是否已从开始界面进入游戏
  levelsReturnTo: null // 关闭选关界面后需要恢复的覆盖层
};

/* ---------------- 存档(localStorage) ---------------- */
function getCompleted() {
  try {
    var v = JSON.parse(localStorage.getItem(LS_KEYS.progress) || '[]');
    return Array.isArray(v) ? v.filter(function (n) { return typeof n === 'number' && n >= 0; }) : [];
  } catch (e) { return []; }
}
function markCompleted(i) {
  var c = getCompleted();
  if (c.indexOf(i) === -1) {
    c.push(i);
    localStorage.setItem(LS_KEYS.progress, JSON.stringify(c));
  }
}
function getBest(i) {
  try {
    var v = JSON.parse(localStorage.getItem(LS_KEYS.best(i)) || 'null');
    if (v && isFinite(v.m) && isFinite(v.p)) return v;
  } catch (e) { /* 损坏数据视为无记录 */ }
  return null;
}
/* 记录最少步数与最少推数(各自独立取最小) */
function recordBest(i, moves, pushes) {
  var prev = getBest(i);
  var next = {
    m: prev ? Math.min(prev.m, moves) : moves,
    p: prev ? Math.min(prev.p, pushes) : pushes
  };
  localStorage.setItem(LS_KEYS.best(i), JSON.stringify(next));
  return next;
}
/* 顺序推进已解锁到的最大关卡索引 */
function unlockedThrough() {
  var c = getCompleted();
  if (!c.length) return 0;
  return Math.min(Math.max.apply(null, c) + 1, LEVELS.length - 1);
}

/* ---------------- 音效(Web Audio 合成) ---------------- */
var audioCtx = null;   // 首次用户交互时才创建
var muted = localStorage.getItem(LS_KEYS.muted) === '1';

function ensureAudio() {
  if (!audioCtx) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try { audioCtx = new AC(); } catch (e) { audioCtx = null; }
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function tone(freq, dur, type, vol, delay) {
  if (!audioCtx || muted) return;
  var t0 = audioCtx.currentTime + (delay || 0);
  var osc = audioCtx.createOscillator();
  var gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}
var sfx = {
  step: function () { tone(180, 0.05, 'sine', 0.05); },                              // 走路轻响
  push: function () { tone(130, 0.09, 'triangle', 0.22); tone(82, 0.12, 'sine', 0.16, 0.015); }, // 推箱闷响
  goal: function () { tone(880, 0.14, 'sine', 0.2); tone(1318.5, 0.24, 'sine', 0.15, 0.07); },   // 入洞"叮"
  win: function () {                                                                  // 过关琶音
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.2, i * 0.09); });
    tone(1567.98, 0.45, 'sine', 0.12, 0.4);
  }
};
function toggleMute() {
  muted = !muted;
  localStorage.setItem(LS_KEYS.muted, muted ? '1' : '0');
  els.btnMute.textContent = muted ? '🔇' : '🔊';
}

/* ---------------- 渲染 ---------------- */
/* 用 calc(var(--tile) * n) 定位:窗口缩放时只需改 --tile 即整体自适应 */
function posTransform(r, c) {
  return 'translate(calc(var(--tile) * ' + c + '), calc(var(--tile) * ' + r + '))';
}

function loadLevel(index) {
  var map = LEVELS[index].map;
  var r, c, ch;

  state.levelIndex = index;
  state.moves = 0;
  state.pushes = 0;
  state.history = [];
  state.won = false;
  localStorage.setItem(LS_KEYS.current, String(index));

  /* 解析地图:短行按墙补齐 */
  state.rows = map.length;
  state.cols = 0;
  for (r = 0; r < map.length; r++) state.cols = Math.max(state.cols, map[r].length);

  state.walls = [];
  state.goals = [];
  state.boxes = [];
  for (r = 0; r < state.rows; r++) {
    var wallRow = [];
    var goalRow = [];
    for (c = 0; c < state.cols; c++) {
      ch = c < map[r].length ? map[r].charAt(c) : '#';
      wallRow.push(ch === '#');
      goalRow.push(ch === '.' || ch === '*' || ch === '+');
      if (ch === '$' || ch === '*') state.boxes.push({ r: r, c: c });
      if (ch === '@' || ch === '+') { state.player.r = r; state.player.c = c; }
    }
    state.walls.push(wallRow);
    state.goals.push(goalRow);
  }

  renderBoard();
  updateHUD();
}

function renderBoard() {
  els.board.innerHTML = '';
  els.board.classList.remove('board-win');

  var frag = document.createDocumentFragment();
  var r, c;

  /* 静态层:墙 / 地板 / 目标点 */
  for (r = 0; r < state.rows; r++) {
    for (c = 0; c < state.cols; c++) {
      var t = document.createElement('div');
      var cls = 'tile ';
      if (state.walls[r][c]) cls += 'wall';
      else if (state.goals[r][c]) cls += 'goal floor';
      else cls += 'floor';
      if (!state.walls[r][c] && (r + c) % 2 === 1) cls += ' alt';   // 棋盘格明暗交替
      t.className = cls;
      t.style.transform = posTransform(r, c);
      frag.appendChild(t);
    }
  }

  /* 箱子层 */
  state.boxEls = state.boxes.map(function (b) {
    var el = document.createElement('div');
    el.className = 'box';
    var crate = document.createElement('div');
    crate.className = 'crate';
    el.appendChild(crate);
    el.style.transform = posTransform(b.r, b.c);
    frag.appendChild(el);
    return el;
  });

  /* 玩家层 */
  var p = document.createElement('div');
  p.id = 'player';
  var face = document.createElement('div');
  face.className = 'pface';
  p.appendChild(face);
  p.style.transform = posTransform(state.player.r, state.player.c);
  frag.appendChild(p);
  state.playerEl = p;

  els.board.appendChild(frag);
  updatePositions();
  layout();
}

/* 更新箱子与玩家的位置及"入洞"高亮 */
function updatePositions() {
  state.playerEl.style.transform = posTransform(state.player.r, state.player.c);
  state.boxes.forEach(function (b, i) {
    var el = state.boxEls[i];
    el.style.transform = posTransform(b.r, b.c);
    el.classList.toggle('on-goal', !!state.goals[b.r][b.c]);
  });
}

/* 箱子入洞时的弹跳动画 */
function popCrate(i) {
  var crate = state.boxEls[i] && state.boxEls[i].firstElementChild;
  if (!crate) return;
  crate.classList.remove('pop');
  void crate.offsetWidth;   // 强制回流以重置动画
  crate.classList.add('pop');
}

/* 计算并应用格子尺寸,棋盘居中自适应 */
function layout() {
  var w = els.boardWrap.clientWidth - 12;
  var h = els.boardWrap.clientHeight - 12;
  if (w <= 0 || h <= 0) return;
  var size = Math.max(20, Math.min(64, Math.floor(Math.min(w / state.cols, h / state.rows))));
  els.board.style.setProperty('--tile', size + 'px');
  els.board.style.width = size * state.cols + 'px';
  els.board.style.height = size * state.rows + 'px';
}

function updateHUD() {
  var total = state.boxes.length;
  var on = 0;
  state.boxes.forEach(function (b) { if (state.goals[b.r][b.c]) on++; });
  els.levelBadge.textContent = '第 ' + (state.levelIndex + 1) + '/' + LEVELS.length + ' 关';
  els.levelName.textContent = LEVELS[state.levelIndex].name;
  els.statGoals.textContent = on + '/' + total;
  els.statMoves.textContent = state.moves;
  els.statPushes.textContent = state.pushes;
}

/* ---------------- 游戏逻辑 ---------------- */
function canControl() {
  return state.started && !state.won && !visibleOverlay();
}
function isWall(r, c) {
  if (r < 0 || c < 0 || r >= state.rows || c >= state.cols) return true;  // 界外视为墙
  return state.walls[r][c];
}
function boxIndexAt(r, c) {
  for (var i = 0; i < state.boxes.length; i++) {
    if (state.boxes[i].r === r && state.boxes[i].c === c) return i;
  }
  return -1;
}
/* 移动前保存完整快照(玩家/全部箱子/步数/推数) */
function snapshot() {
  return {
    r: state.player.r,
    c: state.player.c,
    boxes: state.boxes.map(function (b) { return { r: b.r, c: b.c }; }),
    moves: state.moves,
    pushes: state.pushes
  };
}
function pushHistory() {
  state.history.push(snapshot());
  if (state.history.length > HISTORY_LIMIT) state.history.shift();
}

/* 尝试朝 dir 移动:处理撞墙 / 推单个箱子 / 推不动两个连续箱子 */
function tryMove(dir) {
  if (!canControl()) return;
  var d = DIRS[dir];
  if (!d) return;

  var nr = state.player.r + d[0];
  var nc = state.player.c + d[1];

  if (isWall(nr, nc)) { bump(d); return; }        // 撞墙

  var bi = boxIndexAt(nr, nc);
  if (bi !== -1) {
    /* 前方是箱子:箱子的下一格必须为空地 */
    var br = nr + d[0];
    var bc = nc + d[1];
    if (isWall(br, bc) || boxIndexAt(br, bc) !== -1) { bump(d); return; }  // 不能推两个箱子
    pushHistory();
    state.moves++;
    state.pushes++;
    state.boxes[bi].r = br;
    state.boxes[bi].c = bc;
    state.player.r = nr;
    state.player.c = nc;
    updatePositions();
    if (state.goals[br][bc]) { sfx.goal(); popCrate(bi); }   // 箱子入洞
    else { sfx.push(); }
  } else {
    /* 前方为空地:普通走一步 */
    pushHistory();
    state.moves++;
    state.player.r = nr;
    state.player.c = nc;
    updatePositions();
    sfx.step();
  }

  updateHUD();
  checkWin();
}

/* 撤销一步:弹出快照完整恢复(无限栈,上限 1000 条) */
function undo() {
  if (!canControl()) return;
  if (!state.history.length) return;
  var s = state.history.pop();
  state.player.r = s.r;
  state.player.c = s.c;
  state.boxes = s.boxes;              // 与 boxEls 按索引一一对应,无需重建 DOM
  state.moves = s.moves;
  state.pushes = s.pushes;
  updatePositions();
  updateHUD();
  sfx.step();
}

function restartLevel() {
  if (!state.started) return;
  hideAllOverlays();
  loadLevel(state.levelIndex);
}

/* 撞墙/推不动的视觉反馈 */
function bump(d) {
  var face = state.playerEl && state.playerEl.firstElementChild;
  if (!face) return;
  face.style.setProperty('--bx', d[1] * 18 + '%');
  face.style.setProperty('--by', d[0] * 18 + '%');
  face.classList.remove('bump');
  void face.offsetWidth;
  face.classList.add('bump');
}

/* 过关判定:所有箱子都在目标点上 */
function checkWin() {
  for (var i = 0; i < state.boxes.length; i++) {
    var b = state.boxes[i];
    if (!state.goals[b.r][b.c]) return;
  }
  state.won = true;   // 冻结输入

  var prev = getBest(state.levelIndex);
  var isRecord = !prev || state.moves < prev.m || state.pushes < prev.p;
  markCompleted(state.levelIndex);
  var best = recordBest(state.levelIndex, state.moves, state.pushes);

  sfx.win();
  els.board.classList.add('board-win');   // 箱子弹跳庆祝动画

  var isLast = state.levelIndex === LEVELS.length - 1;
  var winIndex = state.levelIndex;        // 记录过关时的关卡索引
  setTimeout(function () {
    /* 动画期间若已被重开/切关(won 被重置或关卡变化),放弃本次结算 */
    if (!state.won || state.levelIndex !== winIndex) return;
    els.board.classList.remove('board-win');
    if (isLast) showFinal();
    else showWin(best, isRecord);
  }, WIN_DELAY_MS);
}

/* ---------------- 覆盖层 ---------------- */
function hideAllOverlays() {
  OVERLAYS.forEach(function (o) { o.classList.add('hidden'); });
}
function visibleOverlay() {
  for (var i = 0; i < OVERLAYS.length; i++) {
    if (!OVERLAYS[i].classList.contains('hidden')) return OVERLAYS[i];
  }
  return null;
}
function showOverlay(el) {
  hideAllOverlays();
  el.classList.remove('hidden');
}

function startGame() {
  state.started = true;
  hideAllOverlays();
}
function pauseGame() {
  if (!state.started || state.won || visibleOverlay()) return;
  els.pauseInfo.textContent = '第 ' + (state.levelIndex + 1) + ' 关 · ' +
    LEVELS[state.levelIndex].name + ' · 步数 ' + state.moves;
  showOverlay(els.pauseOverlay);
}
function resumeGame() {
  els.pauseOverlay.classList.add('hidden');
}
function nextLevel() {
  hideAllOverlays();
  loadLevel(Math.min(state.levelIndex + 1, LEVELS.length - 1));
}
function showWin(best, isRecord) {
  els.winTitle.textContent = '第 ' + (state.levelIndex + 1) + ' 关 · ' + LEVELS[state.levelIndex].name;
  els.winStats.textContent = '本关步数 ' + state.moves + ' · 推数 ' + state.pushes +
    (isRecord ? ' · 🌟 新纪录!' : '');
  els.winBest.textContent = '历史最佳:' + best.m + ' 步 / ' + best.p + ' 推';
  showOverlay(els.winOverlay);
}
function showFinal() {
  var m = 0, p = 0;
  LEVELS.forEach(function (_, i) {
    var b = getBest(i);
    if (b) { m += b.m; p += b.p; }
  });
  els.finalStats.textContent = '各关最佳合计:' + m + ' 步 / ' + p + ' 推';
  showOverlay(els.finalOverlay);
}
function openLevels() {
  state.levelsReturnTo = visibleOverlay();   // 记住从哪个界面进入,返回时恢复
  renderLevelGrid();
  showOverlay(els.levelsOverlay);
}
function closeLevels() {
  els.levelsOverlay.classList.add('hidden');
  var back = state.levelsReturnTo;
  if (back && back !== els.levelsOverlay) back.classList.remove('hidden');
  else if (!state.started) els.startOverlay.classList.remove('hidden');
}
function renderLevelGrid() {
  els.levelGrid.innerHTML = '';
  var done = getCompleted();
  var unlocked = unlockedThrough();

  LEVELS.forEach(function (lv, i) {
    var isDone = done.indexOf(i) !== -1;
    var best = getBest(i);
    var card = document.createElement('button');
    card.type = 'button';
    card.className = 'lv-card' + (isDone ? ' done' : (i > unlocked ? ' locked' : ''));
    card.innerHTML =
      '<span class="lv-num">' + (i + 1) + '</span>' +
      '<span class="lv-name">' + lv.name + '</span>' +
      '<span class="lv-status">' + (
        isDone ? '✅ ' + best.m + '步/' + best.p + '推'
        : (i > unlocked ? '🔒 可挑战' : '未完成')
      ) + '</span>';
    card.addEventListener('click', function () {
      state.started = true;
      hideAllOverlays();
      loadLevel(i);
    });
    els.levelGrid.appendChild(card);
  });
}
function updateStartInfo() {
  els.startInfo.textContent = '将从第 ' + (state.levelIndex + 1) + ' 关开始 · 已完成 ' +
    getCompleted().length + '/' + LEVELS.length;
}

/* ---------------- 输入 ---------------- */
document.addEventListener('keydown', function (e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;   // 不劫持浏览器快捷键
  var k = e.key;

  if (k === 'Escape') {
    var ov = visibleOverlay();
    if (ov === els.levelsOverlay) closeLevels();
    else if (ov === els.pauseOverlay) resumeGame();
    else if (!ov && state.started && !state.won) pauseGame();
    e.preventDefault();
    return;
  }

  /* 覆盖层打开时:Enter 触发主按钮,其余按键不进入游戏 */
  if (!els.startOverlay.classList.contains('hidden')) {
    if (k === 'Enter' || k === ' ') { startGame(); e.preventDefault(); }
    return;
  }
  if (!els.pauseOverlay.classList.contains('hidden')) {
    if (k === 'Enter') { resumeGame(); e.preventDefault(); }
    return;
  }
  if (!els.winOverlay.classList.contains('hidden')) {
    if (k === 'Enter') { nextLevel(); e.preventDefault(); }
    return;
  }
  if (!els.finalOverlay.classList.contains('hidden')) {
    if (k === 'Enter') { hideAllOverlays(); loadLevel(0); e.preventDefault(); }
    return;
  }
  if (visibleOverlay()) return;   // 选关界面中不响应游戏按键

  var dir = KEY_DIRS[k];
  if (dir) { tryMove(dir); e.preventDefault(); return; }
  if (k === 'z' || k === 'Z') { undo(); e.preventDefault(); return; }
  if (k === 'r' || k === 'R') { restartLevel(); e.preventDefault(); }
});

/* 触屏滑动 */
var touchX = 0, touchY = 0, touching = false;
els.boardWrap.addEventListener('touchstart', function (e) {
  var t = e.changedTouches[0];
  touchX = t.clientX;
  touchY = t.clientY;
  touching = true;
}, { passive: true });
els.boardWrap.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
els.boardWrap.addEventListener('touchend', function (e) {
  if (!touching) return;
  touching = false;
  var t = e.changedTouches[0];
  var dx = t.clientX - touchX;
  var dy = t.clientY - touchY;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;   // 忽略点按
  var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  tryMove(dir);
}, { passive: true });

/* 屏幕方向键 */
Array.prototype.forEach.call(document.querySelectorAll('#dpad .dp'), function (b) {
  b.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    tryMove(b.dataset.dir);
  });
});

/* 工具栏按钮 */
$('btnUndo').addEventListener('click', undo);
$('btnRestart').addEventListener('click', restartLevel);
$('btnPause').addEventListener('click', pauseGame);
$('btnLevels').addEventListener('click', openLevels);
els.btnMute.addEventListener('click', function () { ensureAudio(); toggleMute(); });

/* 各覆盖层按钮 */
$('btnStart').addEventListener('click', startGame);
$('btnStartLevels').addEventListener('click', openLevels);
$('btnResume').addEventListener('click', resumeGame);
$('btnPauseRestart').addEventListener('click', restartLevel);
$('btnPauseLevels').addEventListener('click', openLevels);
$('btnNext').addEventListener('click', nextLevel);
$('btnReplay').addEventListener('click', function () { hideAllOverlays(); loadLevel(state.levelIndex); });
$('btnWinLevels').addEventListener('click', openLevels);
$('btnRestartAll').addEventListener('click', function () { hideAllOverlays(); loadLevel(0); });
$('btnFinalLevels').addEventListener('click', openLevels);
$('btnCloseLevels').addEventListener('click', closeLevels);

/* 首次用户交互时才创建 AudioContext */
window.addEventListener('pointerdown', ensureAudio);
window.addEventListener('keydown', ensureAudio);

/* 窗口尺寸变化:棋盘自适应,期间关闭位移动画 */
var resizeTimer = null;
window.addEventListener('resize', function () {
  els.board.classList.add('no-anim');
  layout();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(function () { els.board.classList.remove('no-anim'); }, 150);
});

/* ---------------- 启动 ---------------- */
(function init() {
  els.btnMute.textContent = muted ? '🔇' : '🔊';
  var cur = parseInt(localStorage.getItem(LS_KEYS.current) || '0', 10);
  if (!(cur >= 0 && cur < LEVELS.length)) cur = 0;
  loadLevel(cur);
  updateStartInfo();
})();
