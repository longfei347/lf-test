/* 麻将接龙 · 中文优化重写版
 * 相对原版的代码优化:
 *  1. 自由牌判定 O(n²) → O(n):原版每张牌都用全盘线性扫描判断遮挡/邻牌,
 *     现改为 0.5 格宽的坐标哈希表(x|y|z → tile),遮挡/邻牌只查常数个格子
 *  2. 发牌由纯随机改为「反向发牌」:从空盘出发,每次挑两个当前自由的槽位
 *     放入一对同面牌,保证每局至少存在一种通关顺序(原版可能天生死局,
 *     困难模式无洗牌时会开局即输);洗牌同样用可解重排
 *  3. faceById 线性查找 → Map;提示冷却不再另开轮询定时器(复用秒级 tick)
 *  4. 去掉 Google Fonts 外部依赖,全中文界面,新增音效与各难度最佳时间
 */
(() => {
  "use strict";

  const TILE_W = 44;
  const TILE_H = 56;
  const Z_LIFT = 6;
  const STORE_LEVEL = "lf.mj.level";
  const STORE_MUTE = "lf.mj.mute";
  const bestKey = (l) => `lf.mj.best.${l}`;

  // ===== 牌面:36 种 × 2/4 副 =====
  const FACES = (() => {
    const faces = [];
    for (let n = 1; n <= 9; n++) {
      faces.push({ id: "c" + n, label: String(n) + "筒", sub: "○", suit: "circles" });
      faces.push({ id: "b" + n, label: String(n) + "竹", sub: "竹", suit: "bamboo" });
      faces.push({ id: "h" + n, label: String(n) + "萬", sub: "萬", suit: "characters" });
    }
    ["東", "南", "西", "北"].forEach((w, i) => {
      faces.push({ id: "we" + i, label: w, sub: "風", suit: "winds" });
    });
    faces.push({ id: "dr", label: "中", sub: "龍", suit: "dragons", dragon: "r" });
    faces.push({ id: "dg", label: "發", sub: "龍", suit: "dragons", dragon: "g" });
    faces.push({ id: "dw", label: "白", sub: "龍", suit: "dragons", dragon: "w" });
    faces.push({ id: "x1", label: "★", sub: "特", suit: "winds" });
    faces.push({ id: "x2", label: "◆", sub: "特", suit: "winds" });
    return faces;
  })();
  const FACE_MAP = new Map(FACES.map((f) => [f.id, f]));

  // ===== 牌阵(与原版一致的龟壳阵) =====
  function range(a, b) {
    const out = [];
    for (let i = a; i <= b; i++) out.push(i);
    return out;
  }
  function rows(L, y, xs, z) {
    xs.forEach((x) => L.push({ x, y, z }));
  }

  function buildTurtleLayout() {          // 144 槽
    const L = [];
    rows(L, 0, range(1, 12), 0);
    rows(L, 1, range(3, 10), 0);
    rows(L, 2, range(2, 11), 0);
    rows(L, 3, range(1, 12), 0);
    rows(L, 4, range(1, 12), 0);
    rows(L, 5, range(2, 11), 0);
    rows(L, 6, range(3, 10), 0);
    rows(L, 7, range(1, 12), 0);
    L.push({ x: 0, y: 3.5, z: 0 }, { x: 13, y: 3.5, z: 0 }, { x: 14, y: 3.5, z: 0 });
    for (let y = 1; y <= 6; y++) for (let x = 4; x <= 9; x++) L.push({ x, y, z: 1 });
    for (let y = 2; y <= 5; y++) for (let x = 5; x <= 8; x++) L.push({ x, y, z: 2 });
    for (let y = 3; y <= 4; y++) for (let x = 6; x <= 7; x++) L.push({ x, y, z: 3 });
    L.push({ x: 6.5, y: 3.5, z: 4 });
    return L;
  }

  function buildEasyLayout() {            // 72 槽
    const L = [];
    rows(L, 0, range(2, 9), 0);
    rows(L, 1, range(1, 10), 0);
    rows(L, 2, range(1, 10), 0);
    rows(L, 3, range(1, 10), 0);
    rows(L, 4, range(2, 9), 0);
    L.push({ x: 0, y: 2, z: 0 }, { x: 11, y: 2, z: 0 });
    for (let y = 1; y <= 3; y++) for (let x = 3; x <= 7; x++) L.push({ x, y, z: 1 });
    for (let y = 1; y <= 3; y++) for (let x = 4; x <= 6; x++) L.push({ x, y, z: 2 });
    return L;
  }

  const LEVELS = {
    easy: {
      name: "简单", layout: buildEasyLayout(), copies: 2,
      hints: Infinity, hintCooldownMs: 5000, undos: Infinity, reshuffles: 2,
      timerSec: null, softWarnSec: null, hardLose: false,
    },
    medium: {
      name: "中等", layout: buildTurtleLayout(), copies: 4,
      hints: 3, hintCooldownMs: 0, undos: 5, reshuffles: 1,
      timerSec: 12 * 60, softWarnSec: 12 * 60, hardLose: false,
    },
    hard: {
      name: "困难", layout: buildTurtleLayout(), copies: 4,
      hints: 0, hintCooldownMs: 0, undos: 0, reshuffles: 0,
      timerSec: 8 * 60, softWarnSec: null, hardLose: true,
    },
  };

  // ===== DOM =====
  const $ = (id) => document.getElementById(id);
  const els = {
    board: $("board"),
    tiles: $("hud-tiles"),
    pairs: $("hud-pairs"),
    time: $("hud-time"),
    timeWrap: $("hud-time-wrap"),
    best: $("hud-best"),
    warn: $("warn-text"),
    hintBtn: $("btn-hint"),
    undoBtn: $("btn-undo"),
    reshuffleBtn: $("btn-reshuffle"),
    newBtn: $("btn-new"),
    muteBtn: $("btn-mute"),
    ovHelp: $("overlay-help"),
    ovOver: $("overlay-over"),
    overTitle: $("over-title"),
    overMsg: $("over-msg"),
    overTime: $("over-time"),
    overBest: $("over-best"),
    overPairs: $("over-pairs"),
    againBtn: $("btn-again"),
    reshuffleAgainBtn: $("btn-reshuffle-again"),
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
    select() { this.tone(660, 0.06, "triangle", 0.06); },
    match() { this.tone(520, 0.08, "triangle", 0.09); this.tone(780, 0.1, "triangle", 0.09, 0.08); },
    undo() { this.tone(400, 0.08, "triangle", 0.07, 0, -120); },
    shuffle() { [300, 380, 300, 460].forEach((f, i) => this.tone(f, 0.05, "square", 0.05, i * 0.05)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, "triangle", 0.11, i * 0.1)); },
    lose() { [392, 311, 262].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.09, i * 0.15)); },
  };

  // ===== 坐标哈希:0.5 格宽 → 遮挡/邻牌查询 O(1) =====
  const posKey = (x, y, z) => `${Math.round(x * 2)},${Math.round(y * 2)},${z}`;

  function buildGrid(tiles) {
    const m = new Map();
    for (const t of tiles) {
      if (t && !t.removed) m.set(posKey(t.x, t.y, t.z), t);
    }
    return m;
  }

  function coveredBy(tile, grid) {
    const hx = Math.round(tile.x * 2);
    const hy = Math.round(tile.y * 2);
    for (let dh = -1; dh <= 1; dh++) {
      for (let dk = -1; dk <= 1; dk++) {
        if (grid.has(`${hx + dh},${hy + dk},${tile.z + 1}`)) return true;
      }
    }
    return false;
  }

  function sideBlocked(tile, grid, dir) {
    const hy = Math.round(tile.y * 2);
    const hx = Math.round(tile.x * 2) + dir * 2;    // dir=±1,半格单位下移动 ±2
    for (let dc = -1; dc <= 1; dc++) {              // 覆盖 dir±0.5 半格偏移的邻牌
      for (let dk = -1; dk <= 1; dk++) {
        if (grid.has(`${hx + dc},${hy + dk},${tile.z}`)) return true;
      }
    }
    return false;
  }

  function isFree(tile, grid) {
    if (!tile || tile.removed) return false;
    if (coveredBy(tile, grid)) return false;
    return !sideBlocked(tile, grid, -1) || !sideBlocked(tile, grid, 1);
  }

  function findMatchingPair(tiles, grid) {
    const byFace = new Map();
    for (const t of tiles) {
      if (t.removed || !isFree(t, grid)) continue;
      const arr = byFace.get(t.faceId);
      if (arr) return [arr, t];                    // 同面第二张即成对
      byFace.set(t.faceId, t);
    }
    return null;
  }

  // ===== 反向发牌:保证至少存在一种通关顺序 =====
  function dealSolvable(slots, facePool) {
    const n = slots.length;
    const shuffle = (arr) => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    // 把牌池按面分组,组成"同面对子"池(每种面 count/2 对),每次消耗一对
    const countByFace = new Map();
    for (const id of facePool) countByFace.set(id, (countByFace.get(id) || 0) + 1);
    const pairPool = [];
    for (const [id, c] of countByFace) {
      for (let k = 0; k < c / 2; k++) pairPool.push(id);
    }
    const pairs = shuffle(pairPool);
    if (pairs.length * 2 !== n) return null;

    const occupied = new Array(n).fill(true);
    const assigned = new Array(n).fill(null);
    const indexAt = new Map();
    slots.forEach((s, i) => indexAt.set(posKey(s.x, s.y, s.z), i));

    const freeIdx = () => {
      const res = [];
      for (let i = 0; i < n; i++) {
        if (!occupied[i]) continue;
        const s = slots[i];
        const hx = Math.round(s.x * 2);
        const hy = Math.round(s.y * 2);
        let covered = false;
        for (let dh = -1; dh <= 1 && !covered; dh++) {
          for (let dk = -1; dk <= 1 && !covered; dk++) {
            const j = indexAt.get(`${hx + dh},${hy + dk},${s.z + 1}`);
            if (j !== undefined && occupied[j]) covered = true;
          }
        }
        if (covered) continue;
        const open = (dir) => {
          for (let dc = -1; dc <= 1; dc++) {
            for (let dk = -1; dk <= 1; dk++) {
              const j = indexAt.get(`${hx + dir * 2 + dc},${hy + dk},${s.z}`);
              if (j !== undefined && occupied[j]) return false;
            }
          }
          return true;
        };
        if (open(-1) || open(1)) res.push(i);
      }
      return res;
    };

    let pi = 0;
    while (pi < pairs.length) {
      const free = freeIdx();
      if (free.length < 2) return null;            // 理论上不该发生,兜底
      const a = free[Math.floor(Math.random() * free.length)];
      let b = a;
      while (b === a) b = free[Math.floor(Math.random() * free.length)];
      assigned[a] = pairs[pi];
      assigned[b] = pairs[pi];
      pi++;
      occupied[a] = false;
      occupied[b] = false;
    }
    return assigned;
  }

  function buildDeck(copies) {
    const deck = [];
    FACES.forEach((f) => {
      for (let i = 0; i < copies; i++) deck.push(f.id);
    });
    return deck;
  }

  // ===== 状态 =====
  let state = null;
  let timerId = null;

  const savedLevel = localStorage.getItem(STORE_LEVEL);
  let levelKey = savedLevel in LEVELS ? savedLevel : "easy";

  function fmt(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  const bestSec = () => {
    const v = Number(localStorage.getItem(bestKey(levelKey)));
    return v > 0 ? v : null;
  };

  function clearTimers() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  // ===== 渲染 =====
  function renderBoard() {
    const tiles = state.tiles;
    const b = {
      minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, maxZ: 0,
    };
    for (const t of tiles) {
      if (t.x < b.minX) b.minX = t.x;
      if (t.x > b.maxX) b.maxX = t.x;
      if (t.y < b.minY) b.minY = t.y;
      if (t.y > b.maxY) b.maxY = t.y;
      if (t.z > b.maxZ) b.maxZ = t.z;
    }
    const pad = 0.35;
    els.board.innerHTML = "";
    els.board.style.width = (b.maxX - b.minX + 1 + pad * 2) * TILE_W + b.maxZ * Z_LIFT + 8 + "px";
    els.board.style.height = (b.maxY - b.minY + 1 + pad * 2) * TILE_H + b.maxZ * Z_LIFT + 8 + "px";

    const sorted = tiles.slice().sort((p, q) =>
      p.z - q.z || p.y - q.y || p.x - q.x
    );
    for (const tile of sorted) {
      if (tile.removed) continue;
      const face = FACE_MAP.get(tile.faceId);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tile suit-${face.suit}` + (face.dragon ? ` dragon-${face.dragon}` : "");
      btn.dataset.id = tile.id;
      btn.setAttribute("aria-label", face.label);
      btn.style.left = (tile.x - b.minX + pad) * TILE_W + tile.z * Z_LIFT + "px";
      btn.style.top = (tile.y - b.minY + pad) * TILE_H + tile.z * Z_LIFT + "px";
      btn.style.zIndex = String(100 + tile.z * 20 + Math.floor(tile.y * 2) + Math.floor(tile.x));
      const lab = document.createElement("span");
      lab.className = "face-label";
      lab.textContent = face.label;
      const sub = document.createElement("span");
      sub.className = "face-sub";
      sub.textContent = face.sub;
      btn.appendChild(lab);
      btn.appendChild(sub);
      btn.addEventListener("click", () => onTileClick(tile.id));
      tile.el = btn;
      els.board.appendChild(btn);
    }
    refreshFreeStyles();
    scaleBoard();
  }

  function refreshFreeStyles() {
    if (!state) return;
    const grid = buildGrid(state.tiles);
    state.grid = grid;
    for (const t of state.tiles) {
      if (!t.el || t.removed) continue;
      const free = isFree(t, grid);
      t.el.classList.toggle("free", free);
      t.el.classList.toggle("selected", state.selectedId === t.id);
      t.el.disabled = !free;
    }
  }

  function scaleBoard() {
    const scroll = els.board.parentElement;
    els.board.style.transform = "scale(1)";
    const bw = els.board.offsetWidth;
    const bh = els.board.offsetHeight;
    if (!bw || !bh) return;
    const availW = Math.max(200, scroll.clientWidth - 8);
    const availH = Math.max(200, Math.min(window.innerHeight * 0.62, 640));
    const scale = Math.min(1, availW / bw, availH / bh);
    els.board.style.transform = `scale(${scale})`;
    els.board.style.marginBottom = bh * (scale - 1) + "px";
  }

  function tilesLeft() {
    let n = 0;
    for (const t of state.tiles) if (!t.removed) n++;
    return n;
  }

  function updateHud() {
    els.tiles.textContent = tilesLeft();
    els.pairs.textContent = state.pairsDone;
    const cfg = state.cfg;
    if (cfg.hardLose) {
      const left = Math.max(0, cfg.timerSec - state.elapsedSec);
      els.time.textContent = fmt(left);
      els.time.classList.toggle("danger", left <= 60 && !state.ended);
      els.timeWrap.title = "剩余时间";
    } else {
      els.time.textContent = fmt(state.elapsedSec);
      els.time.classList.remove("danger");
      els.timeWrap.title = "已用时间";
    }
    const best = bestSec();
    els.best.textContent = best != null ? `最佳 ${fmt(best)}` : "最佳 —";
  }

  function updateButtons() {
    if (!state) return;
    const cfg = state.cfg;
    const now = Date.now();
    if (cfg.hints === 0) {
      els.hintBtn.disabled = true;
      els.hintBtn.textContent = "💡 提示";
    } else if (cfg.hints === Infinity) {
      const cooling = now < state.hintReadyAt;
      els.hintBtn.disabled = cooling || state.ended;
      els.hintBtn.textContent = cooling
        ? `💡 提示 ${Math.ceil((state.hintReadyAt - now) / 1000)}s`
        : "💡 提示";
    } else {
      els.hintBtn.disabled = state.hintsLeft <= 0 || state.ended;
      els.hintBtn.textContent = `💡 提示 ×${state.hintsLeft}`;
    }

    if (cfg.undos === 0) {
      els.undoBtn.disabled = true;
      els.undoBtn.textContent = "↩ 撤销";
    } else {
      const none = state.undoStack.length === 0;
      const out = cfg.undos !== Infinity && state.undosLeft <= 0;
      els.undoBtn.disabled = none || out || state.ended;
      els.undoBtn.textContent = cfg.undos === Infinity
        ? "↩ 撤销"
        : `↩ 撤销 ×${state.undosLeft}`;
    }

    if (cfg.reshuffles === 0) {
      els.reshuffleBtn.disabled = true;
      els.reshuffleBtn.textContent = "🔀 洗牌";
    } else {
      els.reshuffleBtn.disabled = state.reshufflesLeft <= 0 || state.ended;
      els.reshuffleBtn.textContent = `🔀 洗牌 ×${state.reshufflesLeft}`;
    }
  }

  // ===== 流程 =====
  function startGame() {
    clearTimers();
    const cfg = LEVELS[levelKey];
    const slots = cfg.layout;
    const deck = buildDeck(cfg.copies);
    const faces = dealSolvable(slots, deck) || deck;   // 兜底:纯随机
    const tiles = slots.map((slot, i) => ({
      id: "t" + i,
      x: slot.x, y: slot.y, z: slot.z,
      faceId: faces[i],
      removed: false,
      el: null,
    }));

    state = {
      cfg,
      tiles,
      grid: new Map(),
      selectedId: null,
      undoStack: [],
      hintsLeft: cfg.hints,
      undosLeft: cfg.undos,
      reshufflesLeft: cfg.reshuffles,
      hintReadyAt: 0,
      elapsedSec: 0,
      pairsDone: 0,
      softWarned: false,
      ended: false,
    };

    els.ovOver.hidden = true;
    els.warn.hidden = true;
    els.warn.textContent = "";
    renderBoard();
    updateHud();
    updateButtons();
    timerId = setInterval(onTick, 1000);
    checkStuckOrWin();
  }

  function onTick() {
    if (!state || state.ended) return;
    state.elapsedSec++;
    updateHud();
    updateButtons();                                  // 提示冷却文案随 tick 刷新
    const cfg = state.cfg;
    if (cfg.softWarnSec != null && !state.softWarned && state.elapsedSec >= cfg.softWarnSec) {
      state.softWarned = true;
      els.warn.textContent = "⏰ 已用 12 分钟,注意节奏(本难度不限时)";
      els.warn.hidden = false;
    }
    if (cfg.hardLose && state.elapsedSec >= cfg.timerSec) {
      endGame("time", "⏰ 时间到", "8 分钟限时用完,再来一局?");
      sound.lose();
    }
  }

  function onTileClick(tileId) {
    if (!state || state.ended) return;
    const tile = state.tiles.find((t) => t.id === tileId);
    if (!tile || tile.removed || !isFree(tile, state.grid)) return;
    clearHints();

    if (state.selectedId === tileId) {                // 再点一次取消
      state.selectedId = null;
    } else if (state.selectedId) {
      const first = state.tiles.find((t) => t.id === state.selectedId);
      if (first && !first.removed && first.faceId === tile.faceId) {
        removePair(first, tile);
        return;
      }
      state.selectedId = tileId;
      sound.select();
    } else {
      state.selectedId = tileId;
      sound.select();
    }
    refreshFreeStyles();
  }

  function removePair(a, b) {
    state.selectedId = null;
    state.undoStack.push({ aId: a.id, bId: b.id, aFace: a.faceId, bFace: b.faceId });
    a.removed = true;
    b.removed = true;
    state.pairsDone++;
    sound.match();
    for (const t of [a, b]) {
      if (t.el) {
        t.el.classList.add("removing");
        t.el.classList.remove("selected", "free", "hint");
      }
    }
    setTimeout(() => {
      for (const t of [a, b]) {
        if (t.el && t.el.parentNode) t.el.parentNode.removeChild(t.el);
        t.el = null;
      }
      refreshFreeStyles();
      updateHud();
      updateButtons();
      checkStuckOrWin();
    }, 260);
  }

  function doUndo() {
    if (!state || state.ended) return;
    if (!state.undoStack.length) return;
    if (state.cfg.undos !== Infinity && state.undosLeft <= 0) return;
    const e = state.undoStack.pop();
    if (state.cfg.undos !== Infinity) state.undosLeft--;
    for (const key of ["a", "b"]) {
      const t = state.tiles.find((x) => x.id === e[key + "Id"]);
      if (t) {
        t.removed = false;
        t.faceId = e[key + "Face"];
      }
    }
    state.pairsDone--;
    state.selectedId = null;
    sound.undo();
    renderBoard();
    updateHud();
    updateButtons();
  }

  function doReshuffle() {
    if (!state || state.ended) return;
    if (state.reshufflesLeft <= 0) return;
    state.reshufflesLeft--;
    const alive = state.tiles.filter((t) => !t.removed);
    const slots = alive.map((t) => ({ x: t.x, y: t.y, z: t.z }));
    const faces = alive.map((t) => t.faceId);
    const redealt = dealSolvable(slots, faces) || faces;
    alive.forEach((t, i) => { t.faceId = redealt[i]; });
    state.selectedId = null;
    state.undoStack = [];
    sound.shuffle();
    renderBoard();
    updateHud();
    updateButtons();
    checkStuckOrWin();
  }

  function clearHints() {
    if (!state) return;
    for (const t of state.tiles) if (t.el) t.el.classList.remove("hint");
  }

  function doHint() {
    if (!state || state.ended) return;
    const cfg = state.cfg;
    const now = Date.now();
    if (cfg.hints === 0) return;
    if (cfg.hints === Infinity) {
      if (now < state.hintReadyAt) return;
    } else if (state.hintsLeft <= 0) return;

    const pair = findMatchingPair(state.tiles, state.grid);
    if (!pair) {
      checkStuckOrWin();
      return;
    }
    clearHints();
    pair.forEach((t) => t.el && t.el.classList.add("hint"));
    if (cfg.hints === Infinity) state.hintReadyAt = now + cfg.hintCooldownMs;
    else state.hintsLeft--;
    updateButtons();
  }

  function checkStuckOrWin() {
    if (!state || state.ended) return;
    if (tilesLeft() === 0) {
      const sec = state.elapsedSec;
      const best = bestSec();
      const isNew = best == null || sec < best;
      if (isNew) localStorage.setItem(bestKey(levelKey), String(sec));
      endGame("win",
        isNew ? "🎉 新纪录通关!" : "🎉 通关成功",
        `清空全部 ${state.pairsDone} 对牌`);
      els.overTime.textContent = fmt(sec);
      els.overBest.textContent = fmt(bestSec());
      els.overPairs.textContent = `${state.pairsDone} 对`;
      sound.win();
      return;
    }
    if (!findMatchingPair(state.tiles, state.grid)) {
      if (state.reshufflesLeft > 0) {
        endGame("stuck", "😶 没有可消的牌对了",
          "场上已无自由配对,可以洗牌重排剩余的牌继续", true);
      } else {
        endGame("stuck", "😵 卡死了", "没有可消牌对,也没有洗牌机会了");
      }
      sound.lose();
    }
  }

  function endGame(kind, title, msg, offerReshuffle) {
    if (!state) return;
    state.ended = true;
    state.selectedId = null;
    clearHints();
    clearTimers();
    if (kind !== "win") {
      els.overTime.textContent = fmt(state.elapsedSec);
      els.overBest.textContent = bestSec() != null ? fmt(bestSec()) : "—";
      els.overPairs.textContent = `${state.pairsDone} 对`;
    }
    els.overTitle.textContent = title;
    els.overMsg.textContent = msg;
    els.reshuffleAgainBtn.hidden = !offerReshuffle;
    els.ovOver.hidden = false;
    updateHud();
    updateButtons();
  }

  function switchLevel(lv) {
    if (lv === levelKey) return;
    levelKey = lv;
    localStorage.setItem(STORE_LEVEL, lv);
    document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.level === lv);
    });
    startGame();
  }

  // ===== 事件 =====
  document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
    b.addEventListener("click", () => switchLevel(b.dataset.level));
  });
  els.hintBtn.addEventListener("click", doHint);
  els.undoBtn.addEventListener("click", doUndo);
  els.reshuffleBtn.addEventListener("click", doReshuffle);
  els.newBtn.addEventListener("click", startGame);
  els.againBtn.addEventListener("click", startGame);
  els.reshuffleAgainBtn.addEventListener("click", () => {
    els.ovOver.hidden = true;
    state.ended = false;
    doReshuffle();
  });
  $("btn-help").addEventListener("click", () => { els.ovHelp.hidden = false; });
  $("btn-help-close").addEventListener("click", () => { els.ovHelp.hidden = true; });
  els.muteBtn.addEventListener("click", () => {
    sound.muted = !sound.muted;
    localStorage.setItem(STORE_MUTE, sound.muted ? "1" : "0");
    els.muteBtn.textContent = sound.muted ? "🔇" : "🔊";
  });
  els.muteBtn.textContent = sound.muted ? "🔇" : "🔊";
  window.addEventListener("resize", () => {
    if (state && els.board) scaleBoard();
  });

  // ===== 启动 =====
  document.querySelectorAll(".level-switch .level-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.level === levelKey);
  });
  startGame();
})();
