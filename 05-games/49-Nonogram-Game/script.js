/* 数织(Nonogram)· 中文优化重写版
 * 相对原版的代码优化:
 *  1. 输入统一为 Pointer Events:原版 click + contextmenu + touchstart/move/end
 *     三套绑定合并为一套,并新增「拖拽连刷」——左键拖连填/连空、右键拖连标×、
 *     触屏长按标×(大棋盘从逐格点击变成拖刷)
 *  2. setCell 不再每次 querySelector 全盘找 DOM(原版 O(格数)/次),
 *     渲染时缓存 cellEls[r][c] 引用表;胜负判定只在填充变化时执行
 *  3. 新增:行列达标后提示数字自动变暗(每步只重算受影响的一行一列)、
 *     整笔拖刷为一次撤销单元的撤销栈、计时与各难度最佳时间
 *  4. 去掉 Google Fonts 依赖,全中文界面,通关揭示图案名
 */
(() => {
  "use strict";

  const EMPTY = 0;
  const FILL = 1;
  const MARK = 2;
  const LONG_PRESS_MS = 400;
  const MOVE_CANCEL_PX = 8;
  const STORE_LEVEL = "lf.ng.level";
  const bestKey = (l) => `lf.ng.best.${l}`;

  const LEVELS = {
    easy: { size: 5, name: "简单", hints: true },
    medium: { size: 10, name: "中等", hints: false },
    hard: { size: 15, name: "困难", hints: false },
  };

  /** 手工题库:1 = 填充,0 = 空 */
  const PUZZLES = {
    easy: [
      { name: "爱心", grid: [
        [0, 1, 0, 1, 0], [1, 1, 1, 1, 1], [1, 1, 1, 1, 1], [0, 1, 1, 1, 0], [0, 0, 1, 0, 0],
      ] },
      { name: "十字", grid: [
        [0, 0, 1, 0, 0], [0, 0, 1, 0, 0], [1, 1, 1, 1, 1], [0, 0, 1, 0, 0], [0, 0, 1, 0, 0],
      ] },
      { name: "回字框", grid: [
        [1, 1, 1, 1, 1], [1, 0, 0, 0, 1], [1, 0, 1, 0, 1], [1, 0, 0, 0, 1], [1, 1, 1, 1, 1],
      ] },
      { name: "向上箭头", grid: [
        [0, 0, 1, 0, 0], [0, 1, 1, 1, 0], [1, 1, 1, 1, 1], [0, 0, 1, 0, 0], [0, 0, 1, 0, 0],
      ] },
    ],
    medium: [
      { name: "小屋", grid: [
        [0, 0, 0, 0, 1, 1, 0, 0, 0, 0], [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 0, 0], [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
        [1, 1, 0, 0, 1, 1, 0, 0, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 0, 0, 1, 1, 1, 1], [1, 1, 1, 1, 0, 0, 1, 1, 1, 1],
      ] },
      { name: "圣诞树", grid: [
        [0, 0, 0, 0, 1, 1, 0, 0, 0, 0], [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 0, 0], [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 0, 0], [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 0, 0], [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 1, 0, 0, 0, 0], [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
      ] },
      { name: "猫脸", grid: [
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 1], [1, 1, 0, 0, 0, 0, 0, 0, 1, 1],
        [0, 1, 1, 1, 1, 1, 1, 1, 1, 0], [0, 1, 0, 1, 1, 1, 1, 0, 1, 0],
        [0, 1, 1, 1, 1, 1, 1, 1, 1, 0], [0, 1, 1, 0, 1, 1, 0, 1, 1, 0],
        [0, 1, 1, 1, 0, 0, 1, 1, 1, 0], [0, 0, 1, 1, 1, 1, 1, 1, 0, 0],
        [0, 0, 0, 1, 0, 0, 1, 0, 0, 0], [0, 0, 1, 1, 0, 0, 1, 1, 0, 0],
      ] },
      { name: "船锚", grid: [
        [0, 0, 0, 0, 1, 1, 0, 0, 0, 0], [0, 0, 0, 1, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 0, 1, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 1, 0, 0, 0, 0], [1, 0, 0, 0, 1, 1, 0, 0, 0, 1],
        [1, 1, 0, 0, 1, 1, 0, 0, 1, 1], [0, 1, 1, 0, 1, 1, 0, 1, 1, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 0, 0], [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
      ] },
    ],
    hard: [
      { name: "帆船", grid: [
        [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
        [1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      ] },
      { name: "小鱼", grid: [
        [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
        [0, 0, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
        [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1],
        [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
        [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0],
        [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      ] },
      { name: "城堡", grid: [
        [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1],
        [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1],
        [1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1],
        [1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      ] },
      { name: "笑脸", grid: [
        [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
        [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
        [0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0],
        [1, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1],
        [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1],
        [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
        [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
        [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0],
        [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
      ] },
    ],
  };

  const $ = (id) => document.getElementById(id);
  const els = {
    board: $("board"),
    progress: $("hud-progress"),
    time: $("hud-time"),
    best: $("hud-best"),
    status: $("status-text"),
    hintBtn: $("btn-hint"),
    undoBtn: $("btn-undo"),
    newBtn: $("btn-new"),
    ovHelp: $("overlay-help"),
    ovOver: $("overlay-over"),
    overMsg: $("over-msg"),
    overTime: $("over-time"),
    overBest: $("over-best"),
  };

  // ===== 状态 =====
  const saved = localStorage.getItem(STORE_LEVEL);
  let levelKey = saved in LEVELS ? saved : "easy";
  let size = 5;
  let puzzle = null;           // {name, grid}
  let solution = null;
  let grid = [];
  let rowClues = [];
  let colClues = [];
  let cellEls = [];
  let rowClueEls = [];
  let colClueEls = [];
  let usedOrder = [];
  let won = false;
  let undoStack = [];
  let stroke = null;           // 当前这一笔的变更记录 [{r,c,prev}]
  let elapsedSec = 0;
  let timerId = null;

  // ===== 工具 =====
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  function runsFromLine(line) {
    const runs = [];
    let n = 0;
    for (const v of line) {
      if (v === 1) n++;
      else if (n > 0) { runs.push(n); n = 0; }
    }
    if (n > 0) runs.push(n);
    return runs.length ? runs : [0];
  }

  const sameRuns = (a, b) =>
    a.length === b.length && a.every((v, i) => v === b[i]);

  const fmt = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const bestSec = () => {
    const v = Number(localStorage.getItem(bestKey(levelKey)));
    return v > 0 ? v : null;
  };

  // ===== 渲染 =====
  function renderBoard() {
    const n = size;
    cellEls = Array.from({ length: n }, () => Array(n).fill(null));
    rowClueEls = [];
    colClueEls = [];
    els.board.innerHTML = "";
    els.board.className = `board size-${n}`;
    els.board.style.gridTemplateColumns = `auto repeat(${n}, var(--cell-size))`;
    els.board.style.gridTemplateRows = `auto repeat(${n}, var(--cell-size))`;

    els.board.appendChild(Object.assign(document.createElement("div"), { className: "clue-corner" }));
    for (let c = 0; c < n; c++) {
      const el = document.createElement("div");
      el.className = "col-clues";
      colClues[c].forEach((num) => {
        const s = document.createElement("span");
        s.textContent = String(num);
        el.appendChild(s);
      });
      colClueEls.push(el);
      els.board.appendChild(el);
    }
    for (let r = 0; r < n; r++) {
      const el = document.createElement("div");
      el.className = "row-clues";
      rowClues[r].forEach((num) => {
        const s = document.createElement("span");
        s.textContent = String(num);
        el.appendChild(s);
      });
      rowClueEls.push(el);
      els.board.appendChild(el);
      for (let c = 0; c < n; c++) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "cell";
        cell.dataset.r = String(r);
        cell.dataset.c = String(c);
        if (c > 0 && c % 5 === 0) cell.classList.add("grid-thick-left");
        if (r > 0 && r % 5 === 0) cell.classList.add("grid-thick-top");
        applyCellClass(cell, grid[r][c]);
        cellEls[r][c] = cell;
        els.board.appendChild(cell);
      }
    }
    refreshAllClues();
  }

  function applyCellClass(el, state) {
    el.classList.remove("filled", "marked");
    if (state === FILL) el.classList.add("filled");
    if (state === MARK) el.classList.add("marked");
  }

  /** 行/列达标检测:只重算受影响的一行一列 */
  function refreshRowClue(r) {
    const line = grid[r].map((v) => (v === FILL ? 1 : 0));
    rowClueEls[r].classList.toggle("done", sameRuns(runsFromLine(line), rowClues[r]));
  }

  function refreshColClue(c) {
    const line = grid.map((row) => (row[c] === FILL ? 1 : 0));
    colClueEls[c].classList.toggle("done", sameRuns(runsFromLine(line), colClues[c]));
  }

  function refreshClueState(r, c) {
    if (r != null) refreshRowClue(r);
    if (c != null) refreshColClue(c);
  }

  function refreshAllClues() {
    for (let i = 0; i < size; i++) {
      refreshRowClue(i);
      refreshColClue(i);
    }
  }

  function updateHud() {
    let target = 0;
    let filled = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (solution[r][c] === 1) target++;
        if (grid[r][c] === FILL) filled++;
      }
    }
    els.progress.textContent = `${filled} / ${target}`;
  }

  function checkWin() {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if ((grid[r][c] === FILL ? 1 : 0) !== solution[r][c]) return;
      }
    }
    showWin();
  }

  function showWin() {
    won = true;
    clearInterval(timerId);
    timerId = null;
    els.status.textContent = "拼图完成!";
    els.status.classList.add("win");
    const isNew = bestSec() == null || elapsedSec < bestSec();
    if (isNew) localStorage.setItem(bestKey(levelKey), String(elapsedSec));
    $("over-title").textContent = isNew ? "🎉 新纪录通关!" : "🎉 通关!";
    els.overMsg.textContent = `你画出了「${puzzle.name}」(${size}×${size})`;
    els.overTime.textContent = fmt(elapsedSec);
    els.overBest.textContent = fmt(bestSec());
    els.best.textContent = `最佳 ${fmt(bestSec())}`;
    setTimeout(() => { els.ovOver.hidden = false; }, 650);
  }

  // ===== 落子核心(引用表直取,不再查询 DOM) =====
  function setCell(r, c, state) {
    if (won) return;
    if (grid[r][c] === state) return;
    if (stroke) stroke.push({ r, c, prev: grid[r][c] });
    grid[r][c] = state;
    applyCellClass(cellEls[r][c], state);
    updateHud();
    refreshClueState(r, c);
    checkWin();
  }

  function toggleFill(r, c) {
    const cur = grid[r][c];
    setCell(r, c, cur === FILL ? EMPTY : FILL);
  }

  function toggleMark(r, c) {
    const cur = grid[r][c];
    setCell(r, c, cur === MARK ? EMPTY : MARK);
  }

  function beginStroke() {
    stroke = [];
  }

  function commitStroke() {
    if (stroke && stroke.length) {
      undoStack.push(stroke);
      els.undoBtn.disabled = false;
    }
    stroke = null;
  }

  function undo() {
    if (won || !undoStack.length) return;
    const changes = undoStack.pop();
    for (let i = changes.length - 1; i >= 0; i--) {
      const { r, c, prev } = changes[i];
      grid[r][c] = prev;
      applyCellClass(cellEls[r][c], prev);
    }
    updateHud();
    refreshAllClues();
    els.undoBtn.disabled = undoStack.length === 0;
    els.status.textContent = "已撤销一步";
  }

  // ===== 统一指针输入:点按 / 右键 / 长按 / 拖拽连刷 =====
  let drag = null;             // {value: 要涂的状态}
  let touchInfo = null;        // {r, c, moved, longFired}
  let longTimer = null;

  const cellFromEvent = (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const cell = el && el.closest ? el.closest(".cell") : null;
    if (!cell) return null;
    return { r: Number(cell.dataset.r), c: Number(cell.dataset.c) };
  };

  els.board.addEventListener("contextmenu", (e) => e.preventDefault());

  els.board.addEventListener("pointerdown", (e) => {
    if (won) return;
    const cell = e.target.closest(".cell");
    if (!cell) return;
    const r = Number(cell.dataset.r);
    const c = Number(cell.dataset.c);
    e.preventDefault();
    beginStroke();

    if (e.pointerType === "touch") {
      // 触屏:轻点=填充,长按=标记(长按后可拖动连标)
      touchInfo = { r, c, x: e.clientX, y: e.clientY, moved: false, longFired: false };
      longTimer = setTimeout(() => {
        if (!touchInfo) return;
        touchInfo.longFired = true;
        toggleMark(touchInfo.r, touchInfo.c);
        drag = { value: grid[touchInfo.r][touchInfo.c] };
        if (navigator.vibrate) navigator.vibrate(20);
      }, LONG_PRESS_MS);
      return;
    }

    if (e.button === 2) {
      toggleMark(r, c);
      drag = { value: grid[r][c] };
    } else if (e.button === 0) {
      toggleFill(r, c);
      drag = { value: grid[r][c] };
    }
  });

  document.addEventListener("pointermove", (e) => {
    if (touchInfo && !touchInfo.moved) {
      if (Math.hypot(e.clientX - touchInfo.x, e.clientY - touchInfo.y) > MOVE_CANCEL_PX) {
        touchInfo.moved = true;
        if (!touchInfo.longFired && longTimer) {
          clearTimeout(longTimer);
          longTimer = null;
        }
      }
    }
    if (!drag || won) return;
    const hit = cellFromEvent(e);
    if (hit) setCell(hit.r, hit.c, drag.value);
  });

  const endPointer = (e) => {
    if (longTimer) { clearTimeout(longTimer); longTimer = null; }
    if (touchInfo) {
      const info = touchInfo;
      touchInfo = null;
      if (!info.longFired && !info.moved) {
        // 轻点 = 填充切换
        toggleFill(info.r, info.c);
      }
    }
    drag = null;
    commitStroke();
  };
  document.addEventListener("pointerup", endPointer);
  document.addEventListener("pointercancel", endPointer);

  // ===== 提示(简单模式) =====
  function useHint() {
    if (won || !LEVELS[levelKey].hints) return;
    const candidates = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (solution[r][c] === 1 && grid[r][c] !== FILL) candidates.push({ r, c });
      }
    }
    if (!candidates.length) {
      els.status.textContent = "没有可提示的格子了";
      return;
    }
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    beginStroke();
    setCell(pick.r, pick.c, FILL);
    commitStroke();
    const el = cellEls[pick.r][pick.c];
    el.classList.add("hint-flash");
    setTimeout(() => el.classList.remove("hint-flash"), 600);
    if (!won) els.status.textContent = "💡 已点亮一个正确格子";
  }

  // ===== 流程 =====
  function pickNextPuzzle() {
    const bank = PUZZLES[levelKey];
    if (!usedOrder.length) usedOrder = shuffle([...Array(bank.length).keys()]);
    return bank[usedOrder.shift()];
  }

  function startGame(newPuzzle) {
    clearInterval(timerId);
    if (newPuzzle || !puzzle || puzzle.grid.length !== size) puzzle = pickNextPuzzle();
    solution = puzzle.grid;
    size = solution.length;
    grid = Array.from({ length: size }, () => Array(size).fill(EMPTY));

    const rows = solution.map((row) => runsFromLine(row));
    const cols = [];
    for (let c = 0; c < size; c++) {
      cols.push(runsFromLine(solution.map((row) => row[c])));
    }
    rowClues = rows;
    colClues = cols;

    won = false;
    undoStack = [];
    drag = null;
    touchInfo = null;
    elapsedSec = 0;

    els.undoBtn.disabled = true;
    els.hintBtn.hidden = !LEVELS[levelKey].hints;
    els.status.textContent = "按数字提示,点亮正确的格子";
    els.status.classList.remove("win");
    els.ovOver.hidden = true;
    els.time.textContent = "0:00";
    els.best.textContent = bestSec() != null ? `最佳 ${fmt(bestSec())}` : "最佳 —";

    renderBoard();
    updateHud();
    timerId = setInterval(() => {
      if (!won) {
        elapsedSec++;
        els.time.textContent = fmt(elapsedSec);
      }
    }, 1000);
  }

  function switchLevel(lv) {
    if (lv === levelKey) return;
    levelKey = lv;
    localStorage.setItem(STORE_LEVEL, lv);
    usedOrder = [];
    document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.level === lv);
    });
    startGame(true);
  }

  // ===== 事件 =====
  document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
    b.addEventListener("click", () => switchLevel(b.dataset.level));
  });
  els.hintBtn.addEventListener("click", useHint);
  els.undoBtn.addEventListener("click", undo);
  els.newBtn.addEventListener("click", () => startGame(true));
  $("btn-again").addEventListener("click", () => startGame(true));
  $("btn-help").addEventListener("click", () => { els.ovHelp.hidden = false; });
  $("btn-help-close").addEventListener("click", () => { els.ovHelp.hidden = true; });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") els.ovHelp.hidden = true;
    if ((e.key === "z" || e.key === "Z") && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      undo();
    }
  });

  // ===== 启动 =====
  document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.level === levelKey);
  });
  startGame(true);
})();
