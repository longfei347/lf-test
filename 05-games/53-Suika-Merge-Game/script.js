(function () {
  'use strict';

  /* ============================================================
   * 合成大西瓜 · 纯原生实现(零依赖)
   * 物理:固定 1/120s 子步 + 半隐式欧拉积分 + 冲量法圆碰撞求解
   * 渲染:Canvas 2D 程序化绘制(径向渐变 + 高光 + 微笑表情)
   * ============================================================ */

  /* ---------------- 工具函数 ---------------- */
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lsGet(key, fallback) {
    try { var v = window.localStorage.getItem(key); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function lsSet(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) {}
  }
  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    return {
      r: parseInt(h.substring(0, 2), 16),
      g: parseInt(h.substring(2, 4), 16),
      b: parseInt(h.substring(4, 6), 16)
    };
  }
  /* k>0 提亮,k<0 压暗 */
  function shade(hex, k) {
    var c = hexToRgb(hex), r, g, b;
    if (k >= 0) { r = c.r + (255 - c.r) * k; g = c.g + (255 - c.g) * k; b = c.b + (255 - c.b) * k; }
    else { r = c.r * (1 + k); g = c.g * (1 + k); b = c.b * (1 + k); }
    return 'rgb(' + Math.round(clamp(r, 0, 255)) + ',' + Math.round(clamp(g, 0, 255)) + ',' + Math.round(clamp(b, 0, 255)) + ')';
  }
  function easeOutBack(t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }

  /* ---------------- 常量 ---------------- */
  var W = 400, H = 600;          /* 逻辑坐标尺寸(等比缩放到屏幕) */
  var WALL = 8;                  /* 左右墙 / 地板厚度 */
  var FLOOR = H - WALL;          /* 地板表面 y */
  var DANGER_Y = 110;            /* 危险线 y */
  var HANG_Y = 60;               /* 悬吊水果中心 y */
  var GRAVITY = 1800;            /* 重力加速度 px/s^2 */
  var SUB_DT = 1 / 120;          /* 固定物理子步长 */
  var MAX_SUBSTEPS = 5;          /* 每帧最多子步数 */
  var MAX_FRAME_DT = 0.05;       /* 单帧时间上限 50ms */
  var DAMP = 0.998;              /* 每子步线性阻尼 */
  var MAX_SPEED = 1400;          /* 速度上限 */
  var RESTITUTION = 0.12;        /* 法向弹性(恢复系数) */
  var TANGENT_DAMP = 0.06;       /* 碰撞切向阻尼(模拟摩擦) */
  var CORRECT_PERCENT = 0.8;     /* 每次迭代的位置修正比例(软化,抑振) */
  var CORRECT_SLOP = 0.3;        /* 允许的残余重叠 px */
  var SOLVER_ITERS = 6;          /* 每子步碰撞迭代次数 */
  var COOLDOWN = 0.5;            /* 投放后冷却 500ms */
  var MERGE_RATIO = 0.3;         /* 合成所需重叠深度 / 较小圆半径 */
  var ATTRACT = 520;             /* 同级相邻吸引加速度(帮助达到合成深度) */
  var OVER_TIME = 2.0;           /* 危险线持续 2 秒 => 游戏结束 */
  var POP_T = 0.15;              /* 合成弹入缩放动画时长 */
  var MAX_LEVEL = 9;             /* 最高等级:西瓜 */

  /* 水果等级表:r 半径,color 主色,其余为纹理标记 */
  var FRUITS = [
    { name: '樱桃',   r: 14,  color: '#e23b44', stem: 1 },
    { name: '草莓',   r: 19,  color: '#f06d8f', seeds: 1 },
    { name: '葡萄',   r: 26,  color: '#9a5bd0' },
    { name: '橘子',   r: 34,  color: '#f59a23', leaf: 1 },
    { name: '苹果',   r: 44,  color: '#d9433b', leaf: 1 },
    { name: '梨',     r: 56,  color: '#b8d34a', stem: 1 },
    { name: '桃子',   r: 70,  color: '#f09a76', crease: 1 },
    { name: '菠萝',   r: 85,  color: '#f2c53d', pineapple: 1 },
    { name: '哈密瓜', r: 102, color: '#a8dd7c', net: 1 },
    { name: '西瓜',   r: 122, color: '#2f8f5b', stripes: 1 }
  ];

  /* 投放权重:等级越高越难出现(仅 0-4 可投放) */
  var DROP_WEIGHTS = [30, 25, 20, 15, 10];

  /* 合成得分:合成出等级 n 得 (n+1)(n+2)/2 => 3,6,10,15,21,28,36,45,55 */
  function mergeScore(n) { return (n + 1) * (n + 2) / 2; }

  /* ---------------- DOM 引用 ---------------- */
  var canvas = $('game');
  var ctx = canvas.getContext('2d');
  var scoreEl = $('score');
  var bestEl = $('best');
  var nextCv = $('nextCv');
  var muteBtn = $('muteBtn');
  var restartBtn = $('restartBtn');
  var startOverlay = $('startOverlay');
  var startBtn = $('startBtn');
  var overOverlay = $('overOverlay');
  var againBtn = $('againBtn');
  var finalScoreEl = $('finalScore');
  var finalBestEl = $('finalBest');
  var finalFruitCv = $('finalFruit');
  var finalFruitNameEl = $('finalFruitName');
  var newRecordEl = $('newRecord');
  var titleFruitCv = $('titleFruit');
  var evolutionBox = $('evolution');

  /* ---------------- 全局状态 ---------------- */
  var state = {
    mode: 'menu',        /* menu | waiting | dropping | over */
    fruits: [],          /* 物理世界中的水果(渲染与物理分离) */
    score: 0,
    best: parseInt(lsGet('lf.suika.best', '0'), 10) || 0,
    maxLevel: 0,         /* 本局出现过的最大水果等级 */
    current: 0,          /* 当前悬吊水果等级 */
    next: 0,             /* 下一个水果等级 */
    aimX: W / 2,
    cooldown: 0,         /* 投放冷却剩余时间 */
    dangerT: 0,          /* 危险线累计时间 */
    time: 0,             /* 游戏内时钟 */
    nextId: 1
  };
  state.current = rollLevel();
  state.next = rollLevel();

  var startBest = state.best;
  var overAt = 0;          /* 游戏结束时刻 */
  var overShown = true;    /* 结束面板是否已弹出 */
  var frameId = 0;         /* 帧号:用于"一帧内新合成水果不再合成"的去重 */
  var acc = 0;             /* 物理时间累积器 */
  var dragging = false;    /* 是否正在按住瞄准 */

  /* 特效缓冲(与物理世界分离) */
  var rings = [];
  var particles = [];
  var floats = [];
  var evoCanvases = [];

  /* 视口缩放(逻辑 400x600 => 屏幕,含 DPR) */
  var viewSX = 1, viewSY = 1;

  /* ---------------- 音频:Web Audio 合成 ---------------- */
  var actx = null;
  var master = null;
  var muted = lsGet('lf.suika.muted', '0') === '1';

  /* 首次交互时才创建 AudioContext(浏览器自动播放策略) */
  function ensureAudio() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(actx.destination);
    }
    if (actx.state === 'suspended') actx.resume();
  }

  /* 通用音色:振荡器频率滑动 + 指数衰减包络 */
  function playTone(type, f0, f1, dur, vol, delay) {
    if (!actx || muted) return;
    var t0 = actx.currentTime + (delay || 0);
    var o = actx.createOscillator();
    var g = actx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  function sfxThud(k) { playTone('sine', 150, 55, 0.13, 0.10 + 0.22 * k); }          /* 落地闷响 */
  function sfxDrop() { playTone('triangle', 420, 240, 0.07, 0.10); }                 /* 投放轻响 */
  function sfxPop(level) {                                                           /* 合成"啵",等级越高越低沉 */
    var f = 720 * Math.pow(0.9, level);
    playTone('sine', f * 0.6, f * 1.7, 0.16, 0.30);
    if (level >= 6) playTone('sine', 110, 70, 0.22, 0.20);
  }
  function sfxOver() {                                                               /* 游戏结束低音 */
    playTone('sawtooth', 170, 46, 0.9, 0.18);
    playTone('sine', 90, 40, 1.0, 0.24);
  }
  function sfxCelebrate() {                                                          /* 双西瓜消除庆祝琶音 */
    var notes = [523, 659, 784, 1046, 1318];
    for (var i = 0; i < notes.length; i++) {
      playTone('sine', notes[i] * 0.9, notes[i] * 1.4, 0.18, 0.20, i * 0.07);
    }
  }

  function applyMute() {
    if (master) master.gain.value = muted ? 0 : 1;
    muteBtn.classList.toggle('muted', muted);
    muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    muteBtn.title = muted ? '开启音效' : '关闭音效';
  }

  /* ---------------- 水果工厂 ---------------- */
  function makeFruit(level, x, y) {
    return {
      id: state.nextId++,
      level: level,
      r: FRUITS[level].r,
      x: x, y: y,
      vx: 0, vy: 0,
      settled: false,      /* 是否已落定(接触过其他水果或地面),用于结束判定 */
      pop: 0,              /* 合成弹入动画剩余时间 */
      bornFrame: frameId,  /* 出生帧号(合成去重用) */
      removed: false
    };
  }

  /* 按权重随机投放等级 0-4 */
  function rollLevel() {
    var total = 0, i;
    for (i = 0; i < DROP_WEIGHTS.length; i++) total += DROP_WEIGHTS[i];
    var v = Math.random() * total;
    for (i = 0; i < DROP_WEIGHTS.length; i++) {
      v -= DROP_WEIGHTS[i];
      if (v < 0) return i;
    }
    return 0;
  }

  /* ============================================================
   * 物理:固定子步推进
   * ============================================================ */

  /* 墙壁与地板:位置钳制 + 微弱反弹 + 地面摩擦;首次触地视为"落定" */
  function wallClamp(f) {
    var l = WALL + f.r;
    var rgt = W - WALL - f.r;
    if (f.x < l) { f.x = l; if (f.vx < 0) f.vx = -f.vx * RESTITUTION; }
    if (f.x > rgt) { f.x = rgt; if (f.vx > 0) f.vx = -f.vx * RESTITUTION; }
    if (f.y > FLOOR - f.r) {
      f.y = FLOOR - f.r;
      if (!f.settled) {
        f.settled = true;
        sfxThud(clamp(f.vy / 900, 0.15, 1));
      }
      if (f.vy > 0) f.vy = -f.vy * RESTITUTION;
      f.vx *= 0.99; /* 地面摩擦 */
    }
  }

  /* NaN 防护:任何分量出现 NaN/Inf 立即置零(位置置零后钳回场内) */
  function sanitize(f) {
    if (!Number.isFinite(f.vx)) f.vx = 0;
    if (!Number.isFinite(f.vy)) f.vy = 0;
    if (!Number.isFinite(f.x)) f.x = clamp(0, WALL + f.r, W - WALL - f.r);
    if (!Number.isFinite(f.y)) f.y = clamp(0, WALL + f.r, FLOOR - f.r);
  }

  /* 圆-圆碰撞:位置修正按 invMass(质量∝r²)分摊 + 法向冲量 + 切向阻尼
   * skipSameLevel:同级对跳过求解——它们相互吸引并即将合成,不互相排开 */
  function resolvePair(a, b, skipSameLevel) {
    if (skipSameLevel && a.level === b.level) return;
    var dx = b.x - a.x, dy = b.y - a.y;
    var rSum = a.r + b.r;
    var d2 = dx * dx + dy * dy;
    if (d2 >= rSum * rSum) return;

    var d = Math.sqrt(d2), nx, ny;
    if (d < 1e-6) { nx = 0; ny = -1; d = 1e-6; }   /* 完全重合:给定分离方向避免除零 */
    else { nx = dx / d; ny = dy / d; }

    var ma = a.r * a.r, mb = b.r * b.r;             /* 质量 ∝ r² */
    var invA = 1 / ma, invB = 1 / mb;
    var invSum = invA + invB;

    /* --- 位置修正:重叠量(扣除 slop 后按比例)按 invMass 分摊 --- */
    var overlap = rSum - d;
    var corr = Math.max(overlap - CORRECT_SLOP, 0) * CORRECT_PERCENT / invSum;
    a.x -= nx * corr * invA; a.y -= ny * corr * invA;
    b.x += nx * corr * invB; b.y += ny * corr * invB;

    /* --- 法向冲量 --- */
    var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
    var velN = rvx * nx + rvy * ny;                 /* velN<0 表示两圆相互接近 */

    /* 接触即视为"落定",并按撞击强度播放落地闷响(每果一次) */
    if (!a.settled) { a.settled = true; sfxThud(clamp(-velN / 900, 0.15, 1)); }
    if (!b.settled) { b.settled = true; sfxThud(clamp(-velN / 900, 0.15, 1)); }

    if (velN < 0) {
      /* j = -(1+e)·velN / (1/ma+1/mb),沿法向把两圆推开(注意方向:a 减 b 加) */
      var j = -(1 + RESTITUTION) * velN / invSum;
      a.vx -= j * invA * nx; a.vy -= j * invA * ny;
      b.vx += j * invB * nx; b.vy += j * invB * ny;

      /* 切向阻尼:小幅削减相对切向速度(模拟摩擦,让堆稳定) */
      var tx = -ny, ty = nx;
      var velT = rvx * tx + rvy * ty;
      var jt = -velT * TANGENT_DAMP / invSum;
      a.vx -= jt * invA * tx; a.vy -= jt * invA * ty;
      b.vx += jt * invB * tx; b.vy += jt * invB * ty;
    }
  }

  /* 同级接触处理:轻微相互吸引(帮助达到合成深度)+ 达阈值立即合成
   * 去重保证:合成即标记 removed;本帧新出生的水果(bornFrame===frameId)
   * 当帧不再参与合成,防止一帧内同一对 / 链式重复合成 */
  function contactAndMerge(dt) {
    var arr = state.fruits;
    var born = [];
    var merged = false;
    var i, j, a, b;

    for (i = 0; i < arr.length; i++) {
      a = arr[i];
      if (a.removed) continue;
      for (j = i + 1; j < arr.length; j++) {
        b = arr[j];
        if (b.removed || a.removed) continue;
        if (a.level !== b.level) continue;

        var dx = b.x - a.x, dy = b.y - a.y;
        var rSum = a.r + b.r;
        var reach = rSum * 1.15;
        var d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;

        var d = Math.sqrt(Math.max(d2, 1e-9));
        var depth = rSum - d;                            /* 重叠深度 */
        if (depth >= Math.min(a.r, b.r) * MERGE_RATIO) {
          /* 本帧新生的水果不当帧合成(帧锁),下一帧再处理 */
          if (a.bornFrame === frameId || b.bornFrame === frameId) continue;
          a.removed = true;
          b.removed = true;
          var nf = mergePair(a, b);
          if (nf) born.push(nf);
          merged = true;
          break; /* a 已消耗,跳出内层 */
        }
        /* 未达阈值:同级相吸,让它们继续挤进彼此直到合成 */
        var nx = dx / d, ny = dy / d;
        var pull = ATTRACT * dt;
        a.vx += nx * pull; a.vy += ny * pull;
        b.vx -= nx * pull; b.vy -= ny * pull;
      }
    }
    if (merged) {
      var kept = [];
      for (i = 0; i < arr.length; i++) if (!arr[i].removed) kept.push(arr[i]);
      for (i = 0; i < born.length; i++) kept.push(born[i]);
      state.fruits = kept;
    }
  }

  /* 执行一次合成:返回新水果(双西瓜消除返回 null)
   * 位置取质心、速度按动量守恒;对周围施加轻微径向推力让堆"呼吸" */
  function mergePair(a, b) {
    var ma = a.r * a.r, mb = b.r * b.r, m = ma + mb;
    var cx = (a.x * ma + b.x * mb) / m;
    var cy = (a.y * ma + b.y * mb) / m;
    var vx = (a.vx * ma + b.vx * mb) / m;
    var vy = (a.vy * ma + b.vy * mb) / m;

    if (a.level >= MAX_LEVEL) {
      /* 两个西瓜:直接消除 + 100 分,全屏彩色粒子庆祝 */
      addScore(100, cx, cy - 40);
      spawnRing(cx, cy, 150);
      celebrate(cx, cy);
      sfxCelebrate();
      return null;
    }

    var nl = a.level + 1;
    var f = makeFruit(nl, cx, cy);
    f.vx = vx;
    f.vy = vy;
    f.settled = true;   /* 出生于堆内,视为已落定 */
    f.pop = POP_T;      /* 弹入缩放动画 */

    if (nl > state.maxLevel) { state.maxLevel = nl; refreshEvo(); }
    addScore(mergeScore(nl), cx, cy - FRUITS[nl].r * 0.4);
    spawnRing(cx, cy, f.r);
    spawnParticles(cx, cy, shade(FRUITS[nl].color, 0.25), 16, false);
    radialPush(cx, cy, f.r);
    sfxPop(nl);
    return f;
  }

  /* 轻微径向推力:让周围水果向外散开一点,堆有"呼吸"感 */
  function radialPush(cx, cy, r0) {
    var arr = state.fruits;
    for (var i = 0; i < arr.length; i++) {
      var f = arr[i];
      var dx = f.x - cx, dy = f.y - cy;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var range = r0 * 1.6 + f.r + 40;
      if (d < range) {
        var k = (1 - d / range) * 110;
        f.vx += (dx / d) * k;
        f.vy += (dy / d) * k;
      }
    }
  }

  /* 单个物理子步:积分 => 同级吸引/合成 => 碰撞迭代求解 => NaN 防护 */
  function physSubstep(dt) {
    var mergingActive = (state.mode === 'waiting' || state.mode === 'dropping');
    var arr = state.fruits;
    var i, j, f;

    /* 1) 半隐式欧拉积分:重力 → 阻尼 → 限速 → 位移 → 墙壁钳制 */
    for (i = 0; i < arr.length; i++) {
      f = arr[i];
      f.vy += GRAVITY * dt;
      f.vx *= DAMP; f.vy *= DAMP;
      var sp2 = f.vx * f.vx + f.vy * f.vy;
      if (sp2 > MAX_SPEED * MAX_SPEED) {
        var s = MAX_SPEED / Math.sqrt(sp2);
        f.vx *= s; f.vy *= s;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      wallClamp(f);
    }

    /* 2) 同级接触:吸引 + 合成(在求解前排掉,避免堆内死锁) */
    if (mergingActive) contactAndMerge(dt);
    arr = state.fruits;

    /* 3) 碰撞求解:多次迭代提升堆叠稳定性 */
    for (var it = 0; it < SOLVER_ITERS; it++) {
      for (i = 0; i < arr.length; i++) {
        for (j = i + 1; j < arr.length; j++) {
          resolvePair(arr[i], arr[j], mergingActive);
        }
      }
      for (i = 0; i < arr.length; i++) wallClamp(arr[i]);
    }

    /* 4) NaN 防护 */
    for (i = 0; i < arr.length; i++) sanitize(arr[i]);
  }

  /* ---------------- 得分 / 特效 ---------------- */
  function addScore(n, x, y) {
    state.score += n;
    if (state.score > state.best) {
      state.best = state.score;
      lsSet('lf.suika.best', String(state.best));
    }
    updateHUD();
    spawnFloat(x, y, '+' + n, '#ffe08a');
  }

  function spawnRing(x, y, r) {
    rings.push({ x: x, y: y, r0: r * 0.4, r1: r * 1.7, t: 0, life: 0.32 });
  }

  function spawnParticles(x, y, color, n, square) {
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = 60 + Math.random() * 260;
      particles.push({
        x: x, y: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 60,
        g: 650, drag: 1.4,
        s: 2.5 + Math.random() * 3,
        color: color, sq: !!square,
        t: 0, life: 0.45 + Math.random() * 0.35
      });
    }
    if (particles.length > 700) particles.splice(0, particles.length - 700);
  }

  function celebrate(cx, cy) {
    /* 全屏庆祝:中心大爆发 + 顶部彩色纸雨 */
    var palette = ['#ff6b8a', '#ffd166', '#7ae582', '#4cc9f0', '#c792ea', '#ff9a62'];
    var i, ang, sp;
    for (i = 0; i < 90; i++) {
      ang = Math.random() * Math.PI * 2;
      sp = 250 + Math.random() * 520;
      particles.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        g: 420, drag: 0.8,
        s: 3 + Math.random() * 4,
        color: palette[(Math.random() * palette.length) | 0], sq: true,
        t: 0, life: 1.0 + Math.random() * 0.8
      });
    }
    for (i = 0; i < 70; i++) {
      particles.push({
        x: Math.random() * W, y: -10 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 60, vy: 80 + Math.random() * 220,
        g: 300, drag: 0.3,
        s: 3 + Math.random() * 4,
        color: palette[(Math.random() * palette.length) | 0], sq: true,
        t: 0, life: 1.6 + Math.random() * 0.9
      });
    }
    if (particles.length > 700) particles.splice(0, particles.length - 700);
  }

  function spawnFloat(x, y, text, color) {
    floats.push({
      x: clamp(x, 46, W - 46),
      y: clamp(y, 50, H - 16),
      text: text, color: color || '#ffe08a',
      t: 0, life: 0.9
    });
  }

  function updateEffects(dt) {
    var i, p;
    for (i = rings.length - 1; i >= 0; i--) {
      rings[i].t += dt;
      if (rings[i].t >= rings[i].life) rings.splice(i, 1);
    }
    for (i = particles.length - 1; i >= 0; i--) {
      p = particles[i];
      p.t += dt;
      if (p.t >= p.life) { particles.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.vx *= (1 - Math.min(0.9, p.drag * dt));
      p.vy *= (1 - Math.min(0.9, p.drag * 0.35 * dt));
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (i = floats.length - 1; i >= 0; i--) {
      floats[i].t += dt;
      floats[i].y -= 46 * dt;
      if (floats[i].t >= floats[i].life) floats.splice(i, 1);
    }
  }

  /* ---------------- 游戏流程 ---------------- */
  function isPlaying() { return state.mode === 'waiting' || state.mode === 'dropping'; }

  /* 结束判定:已"落定"的水果圆心高于危险线并持续 2 秒。
   * 下落中的水果(settled=false)不会误触发 */
  function dangerCheck(dt) {
    var above = false;
    for (var i = 0; i < state.fruits.length; i++) {
      var f = state.fruits[i];
      if (f.settled && f.y < DANGER_Y) { above = true; break; }
    }
    if (above) {
      state.dangerT += dt;
      if (state.dangerT >= OVER_TIME) {
        state.dangerT = OVER_TIME;
        gameOver();
      }
    } else {
      state.dangerT = 0;
    }
  }

  function gameOver() {
    state.mode = 'over';
    overAt = state.time;
    overShown = false;
    sfxOver();
    finalScoreEl.textContent = String(state.score);
    finalBestEl.textContent = String(state.best);
    newRecordEl.classList.toggle('hidden', !(state.score > startBest && state.score > 0));
    drawFruitIcon(finalFruitCv, state.maxLevel, 72);
    finalFruitNameEl.textContent = FRUITS[state.maxLevel].name;
  }

  function reset() {
    state.fruits.length = 0;
    state.score = 0;
    state.maxLevel = 0;
    state.dangerT = 0;
    state.cooldown = 0;
    state.aimX = W / 2;
    state.current = rollLevel();
    state.next = rollLevel();
    state.mode = 'waiting';
    startBest = state.best;
    rings.length = 0;
    particles.length = 0;
    floats.length = 0;
    startOverlay.classList.add('hidden');
    overOverlay.classList.add('hidden');
    overShown = true;
    updateHUD();
    drawNextPreview();
    refreshEvo();
  }

  function tryDrop() {
    if (state.mode !== 'waiting' || state.cooldown > 0) return;
    var r = FRUITS[state.current].r;
    var x = clamp(state.aimX, WALL + r, W - WALL - r);
    var f = makeFruit(state.current, x, HANG_Y);
    f.vy = 120;
    state.fruits.push(f);
    if (f.level > state.maxLevel) { state.maxLevel = f.level; refreshEvo(); }
    state.mode = 'dropping';
    state.cooldown = COOLDOWN;
    sfxDrop();
  }

  function updateHUD() {
    scoreEl.textContent = String(state.score);
    bestEl.textContent = String(state.best);
  }

  /* ---------------- 水果绘制(全程序化) ---------------- */
  function drawStem(g, r) {
    g.strokeStyle = '#7a4a21';
    g.lineWidth = Math.max(1.2, r * 0.08);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, -r * 0.82);
    g.quadraticCurveTo(r * 0.1, -r * 1.12, r * 0.3, -r * 1.16);
    g.stroke();
  }

  function drawLeaf(g, r) {
    g.save();
    g.translate(r * 0.16, -r * 0.86);
    g.rotate(-0.5);
    g.fillStyle = '#4caf50';
    g.beginPath();
    g.ellipse(r * 0.18, 0, r * 0.24, r * 0.11, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function drawCrown(g, r) { /* 菠萝叶冠 */
    for (var i = -2; i <= 2; i++) {
      var len = (i === 0 ? 0.36 : 0.26) * r;
      g.save();
      g.translate(0, -r * 0.86);
      g.rotate(i * 0.42);
      g.fillStyle = (i % 2 === 0) ? '#3f9e4f' : '#2f7d3d';
      g.beginPath();
      g.moveTo(-r * 0.1, 0);
      g.quadraticCurveTo(0, -len * 0.6, 0, -len);
      g.quadraticCurveTo(0, -len * 0.6, r * 0.1, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
  }

  /* 表情:微笑的眯眯眼 + 上扬嘴角 + 腮红 */
  function drawFace(g, r) {
    var ex = r * 0.36, ey = -r * 0.16, er = Math.max(1.8, r * 0.14);
    g.strokeStyle = 'rgba(62,38,32,0.95)';
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.4, r * 0.075);
    g.beginPath(); g.arc(-ex, ey, er, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.beginPath(); g.arc(ex, ey, er, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.beginPath(); g.arc(0, r * 0.06, r * 0.24, Math.PI * 0.18, Math.PI * 0.82); g.stroke();
    g.fillStyle = 'rgba(255,110,110,0.30)';
    g.beginPath(); g.ellipse(-r * 0.55, r * 0.12, r * 0.13, r * 0.085, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(r * 0.55, r * 0.12, r * 0.13, r * 0.085, 0, 0, Math.PI * 2); g.fill();
  }

  /* 绘制一个水果:径向渐变主体 + 等级纹理 + 高光 + 表情 */
  function drawFruit(g, x, y, r, level) {
    var def = FRUITS[level];
    var col = def.color;
    var i, k;
    g.save();
    g.translate(x, y);

    /* 主体渐变(左上受光 → 右下压暗) */
    var grad = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.08, 0, 0, r * 1.02);
    grad.addColorStop(0, shade(col, 0.42));
    grad.addColorStop(0.55, col);
    grad.addColorStop(1, shade(col, -0.28));
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fillStyle = grad;
    g.fill();
    g.lineWidth = Math.max(1.2, r * 0.045);
    g.strokeStyle = shade(col, -0.42);
    g.stroke();

    /* 等级纹理(裁剪在圆内) */
    g.save();
    g.beginPath();
    g.arc(0, 0, r * 0.97, 0, Math.PI * 2);
    g.clip();
    if (def.seeds) { /* 草莓籽 */
      g.fillStyle = '#ffe9a8';
      var pts = [[-0.45, 0.12], [0.42, 0.16], [-0.2, 0.45], [0.18, 0.5], [0.02, -0.02],
                 [-0.55, -0.22], [0.56, -0.24], [0.3, 0.4], [-0.38, 0.4], [0.0, 0.22]];
      for (i = 0; i < pts.length; i++) {
        g.beginPath();
        g.arc(pts[i][0] * r, pts[i][1] * r, Math.max(0.7, r * 0.05), 0, Math.PI * 2);
        g.fill();
      }
    }
    if (def.crease) { /* 桃子缝线 */
      g.strokeStyle = shade(col, -0.25);
      g.globalAlpha = 0.6;
      g.lineWidth = Math.max(1.5, r * 0.05);
      g.beginPath();
      g.moveTo(0, -r * 0.96);
      g.quadraticCurveTo(r * 0.3, -r * 0.45, 0, r * 0.05);
      g.stroke();
      g.globalAlpha = 1;
    }
    if (def.pineapple) { /* 菠萝菱形纹 */
      g.strokeStyle = shade(col, -0.2);
      g.globalAlpha = 0.65;
      g.lineWidth = Math.max(1, r * 0.035);
      var step = r * 0.4;
      for (k = -4; k <= 4; k++) {
        g.beginPath(); g.moveTo(-r, -r + k * step); g.lineTo(r, r + k * step); g.stroke();
        g.beginPath(); g.moveTo(-r, r + k * step); g.lineTo(r, -r + k * step); g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (def.net) { /* 哈密瓜网纹 */
      g.strokeStyle = 'rgba(255,255,255,0.30)';
      g.lineWidth = Math.max(1, r * 0.03);
      var nstep = r * 0.22;
      for (k = -8; k <= 8; k++) {
        g.beginPath(); g.moveTo(-r, -r + k * nstep); g.lineTo(r, r + k * nstep); g.stroke();
        g.beginPath(); g.moveTo(-r, r + k * nstep); g.lineTo(r, -r + k * nstep); g.stroke();
      }
    }
    if (def.stripes) { /* 西瓜条纹 */
      g.strokeStyle = shade(col, -0.34);
      g.lineWidth = r * 0.14;
      for (k = -2; k <= 2; k++) {
        var x0 = k * r * 0.42;
        g.beginPath();
        g.moveTo(x0 * 1.18, -r);
        g.quadraticCurveTo(x0 * 0.55, 0, x0 * 1.18, r);
        g.stroke();
      }
    }
    g.restore();

    /* 顶部果柄 / 叶片(可超出圆形) */
    if (def.stem) drawStem(g, r);
    if (def.leaf) drawLeaf(g, r);
    if (def.pineapple) drawCrown(g, r);

    /* 高光 */
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath();
    g.ellipse(-r * 0.38, -r * 0.44, r * 0.22, r * 0.12, -0.65, 0, Math.PI * 2);
    g.fill();

    /* 表情 */
    drawFace(g, r);

    g.restore();
  }

  /* 在小画布上画水果图标(下一个预览 / 进化表 / 结算展示,同一样式) */
  function drawFruitIcon(cv, level, cssSize) {
    var dpr = 2;
    if (cv.width !== cssSize * dpr) { cv.width = cssSize * dpr; cv.height = cssSize * dpr; }
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cssSize, cssSize);
    drawFruit(g, cssSize / 2, cssSize / 2, cssSize * 0.36, level);
  }

  function drawNextPreview() { drawFruitIcon(nextCv, state.next, 44); }

  function buildEvo() {
    for (var i = 0; i < FRUITS.length; i++) {
      var c = document.createElement('canvas');
      c.className = 'evo-item';
      c.title = FRUITS[i].name;
      c.setAttribute('aria-label', FRUITS[i].name);
      evolutionBox.appendChild(c);
      evoCanvases.push(c);
      drawFruitIcon(c, i, 32);
    }
  }

  function refreshEvo() {
    for (var i = 0; i < evoCanvases.length; i++) {
      evoCanvases[i].classList.toggle('lit', i <= state.maxLevel);
    }
  }

  /* ---------------- 场景绘制 ---------------- */
  function roundRectPath(g, x, y, w, h, rad) {
    g.beginPath();
    g.moveTo(x, y + rad);
    g.lineTo(x, y + h - rad);
    g.quadraticCurveTo(x, y + h, x + rad, y + h);
    g.lineTo(x + w - rad, y + h);
    g.quadraticCurveTo(x + w, y + h, x + w, y + h - rad);
    g.lineTo(x + w, y + rad);
    g.quadraticCurveTo(x + w, y, x + w - rad, y);
    g.lineTo(x + rad, y);
    g.quadraticCurveTo(x, y, x, y + rad);
    g.closePath();
  }

  /* 果酱罐背景(与物理墙体对应:左右壁 + 底板) */
  function drawJar() {
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#28345f');
    bg.addColorStop(0.6, '#1c2547');
    bg.addColorStop(1, '#141b38');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    roundRectPath(ctx, 0, 0, W, H, 16);
    ctx.clip();

    var inner = ctx.createLinearGradient(0, 0, 0, H);
    inner.addColorStop(0, 'rgba(255,255,255,0.05)');
    inner.addColorStop(1, 'rgba(255,255,255,0.015)');
    ctx.fillStyle = inner;
    ctx.fillRect(WALL, 0, W - 2 * WALL, H);

    var wl = ctx.createLinearGradient(0, 0, WALL, 0);
    wl.addColorStop(0, '#3d4d80'); wl.addColorStop(1, '#26305a');
    ctx.fillStyle = wl;
    ctx.fillRect(0, 0, WALL, H);
    var wr = ctx.createLinearGradient(W - WALL, 0, W, 0);
    wr.addColorStop(0, '#26305a'); wr.addColorStop(1, '#3d4d80');
    ctx.fillStyle = wr;
    ctx.fillRect(W - WALL, 0, WALL, H);
    var fl = ctx.createLinearGradient(0, FLOOR, 0, H);
    fl.addColorStop(0, '#3d4d80'); fl.addColorStop(1, '#202a50');
    ctx.fillStyle = fl;
    ctx.fillRect(0, FLOOR, W, H - FLOOR);
    ctx.restore();

    roundRectPath(ctx, 1, 1, W - 2, H - 2, 15);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(130,158,235,0.45)';
    ctx.stroke();
  }

  /* 危险线:红色虚线,危险期间闪烁 */
  function drawDangerLine() {
    var hot = state.dangerT > 0;
    var a = hot ? 0.55 + 0.45 * Math.sin(state.time * 14) : 0.55;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,90,90,' + clamp(a, 0.15, 1).toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(WALL, DANGER_Y);
    ctx.lineTo(W - WALL, DANGER_Y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,130,130,0.8)';
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('危险线', W - WALL - 4, DANGER_Y - 6);
    ctx.restore();
  }

  /* 危险期间顶部红色脉冲警示 */
  function drawDangerVignette() {
    if (state.dangerT <= 0 || state.mode === 'over') return;
    var pulse = 0.5 + 0.5 * Math.sin(state.time * 14);
    var g = ctx.createLinearGradient(0, 0, 0, DANGER_Y + 70);
    g.addColorStop(0, 'rgba(255,60,60,' + (0.16 + 0.14 * pulse).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,60,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(WALL, 0, W - 2 * WALL, DANGER_Y + 70);
  }

  function drawEffects() {
    var i, e, t;
    for (i = 0; i < rings.length; i++) { /* 合成白圈扩散 */
      e = rings[i];
      t = e.t / e.life;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r0 + (e.r1 - e.r0) * easeOut(t), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (i = 0; i < particles.length; i++) { /* 粒子 */
      e = particles[i];
      ctx.globalAlpha = clamp(1 - e.t / e.life, 0, 1);
      ctx.fillStyle = e.color;
      if (e.sq) ctx.fillRect(e.x - e.s / 2, e.y - e.s / 2, e.s, e.s);
      else {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.s * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < floats.length; i++) { /* 分数飘字 */
      e = floats[i];
      t = e.t / e.life;
      ctx.globalAlpha = clamp(1 - t * t, 0, 1);
      ctx.font = '700 20px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(40,20,40,0.6)';
      ctx.strokeText(e.text, e.x, e.y);
      ctx.fillStyle = e.color;
      ctx.fillText(e.text, e.x, e.y);
    }
    ctx.globalAlpha = 1;
  }

  function popScaleOf(f) {
    if (f.pop <= 0) return 1;
    var t = 1 - f.pop / POP_T; /* 0→1 */
    return 0.3 + 0.7 * easeOutBack(t);
  }

  /* 渲染(与物理完全分离,只读状态) */
  function render() {
    ctx.setTransform(viewSX, 0, 0, viewSY, 0, 0);
    drawJar();

    if (state.mode === 'menu') return;

    drawDangerLine();

    /* 悬吊水果 + 瞄准引导线 */
    if (state.mode === 'waiting') {
      var r = FRUITS[state.current].r;
      var hx = clamp(state.aimX, WALL + r, W - WALL - r);
      var hy = HANG_Y + Math.sin(state.time * 2.6) * 2.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 9]);
      ctx.beginPath();
      ctx.moveTo(hx, hy + r + 4);
      ctx.lineTo(hx, FLOOR);
      ctx.stroke();
      ctx.restore();
      drawFruit(ctx, hx, hy, r, state.current);
    }

    /* 场上水果 */
    for (var i = 0; i < state.fruits.length; i++) {
      var f = state.fruits[i];
      drawFruit(ctx, f.x, f.y, f.r * popScaleOf(f), f.level);
    }

    drawEffects();
    drawDangerVignette();
  }

  /* ---------------- 主循环 ---------------- */
  function update(dt) {
    frameId++;
    state.time += dt;

    if (state.mode !== 'menu') {
      /* 固定步长:累积时间,以 1/120s 子步推进,每帧最多 5 子步 */
      acc += dt;
      var steps = 0;
      while (acc >= SUB_DT && steps < MAX_SUBSTEPS) {
        physSubstep(SUB_DT);
        acc -= SUB_DT;
        steps++;
      }
      if (steps === MAX_SUBSTEPS) acc = 0; /* 丢弃积压,避免死亡螺旋 */
      if (isPlaying()) dangerCheck(dt);

      /* 合成弹入动画计时 */
      for (var i = 0; i < state.fruits.length; i++) {
        var f = state.fruits[i];
        if (f.pop > 0) f.pop = Math.max(0, f.pop - dt);
      }
    }

    /* 投放冷却结束:换下一个水果上手 */
    if (state.mode === 'dropping') {
      state.cooldown -= dt;
      if (state.cooldown <= 0) {
        state.current = state.next;
        state.next = rollLevel();
        state.mode = 'waiting';
        drawNextPreview();
      }
    }

    /* 结束面板延迟弹出,先让玩家看清局面 */
    if (state.mode === 'over' && !overShown && state.time - overAt > 0.55) {
      overShown = true;
      overOverlay.classList.remove('hidden');
    }

    updateEffects(dt);
  }

  function tick(t) {
    requestAnimationFrame(tick);
    if (!lastT) { lastT = t; return; }
    var dt = (t - lastT) / 1000;
    lastT = t;
    if (dt > MAX_FRAME_DT) dt = MAX_FRAME_DT; /* 单帧上限 50ms */
    update(dt);
    render();
  }
  var lastT = 0;

  /* ---------------- 视口自适应(含 DPR) ---------------- */
  function fitCanvas() {
    var rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var w = Math.round(rect.width * dpr);
    var h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    viewSX = w / W;
    viewSY = h / H;
  }

  /* ---------------- 输入:按住拖动瞄准,松手投放 ---------------- */
  function aimFromClientX(cx) {
    var rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return state.aimX;
    var r = FRUITS[state.current].r;
    return clamp((cx - rect.left) / rect.width * W, WALL + r, W - WALL - r);
  }

  window.addEventListener('pointerdown', ensureAudio, { passive: true });
  canvas.addEventListener('pointerdown', function (e) {
    dragging = true;
    state.aimX = aimFromClientX(e.clientX);
    if (e.cancelable) e.preventDefault();
  });
  window.addEventListener('pointermove', function (e) {
    /* 鼠标悬停即瞄准;触屏/手写笔仅在按住时瞄准 */
    if (dragging || e.pointerType === 'mouse') {
      state.aimX = aimFromClientX(e.clientX);
    }
  }, { passive: true });
  window.addEventListener('pointerup', function (e) {
    if (dragging) {
      dragging = false;
      state.aimX = aimFromClientX(e.clientX);
      tryDrop();
    }
  });
  window.addEventListener('pointercancel', function () { dragging = false; });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  startBtn.addEventListener('click', function () { ensureAudio(); reset(); });
  againBtn.addEventListener('click', function () { ensureAudio(); reset(); });
  restartBtn.addEventListener('click', function () { ensureAudio(); reset(); });
  muteBtn.addEventListener('click', function () {
    muted = !muted;
    lsSet('lf.suika.muted', muted ? '1' : '0');
    ensureAudio();
    applyMute();
  });

  window.addEventListener('resize', fitCanvas);
  window.addEventListener('orientationchange', fitCanvas);

  /* ---------------- 启动 ---------------- */
  fitCanvas();
  buildEvo();
  drawFruitIcon(titleFruitCv, MAX_LEVEL, 56);
  drawNextPreview();
  refreshEvo();
  updateHUD();
  applyMute();
  requestAnimationFrame(tick);
})();
