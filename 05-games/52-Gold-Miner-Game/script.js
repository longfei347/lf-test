'use strict';
/* ============================================================
 * 黄金矿工 Gold Miner
 * 纯原生 Canvas 2D 实现:零依赖 / 零外部图片 / 零外部音频
 *  - 所有图形程序化绘制(渐变 + 圆角 + 高光)
 *  - 音效由 Web Audio API 合成,首次交互才创建 AudioContext
 *  - 主循环 requestAnimationFrame + delta time(切页保护,dt 上限 50ms)
 * ============================================================ */

/* ---------------- 常量配置 ---------------- */
const CANVAS_W = 800;
const CANVAS_H = 600;
const PIVOT = { x: 400, y: 84 };        // 井架滑轮圆心(钩子摆动支点)
const GROUND_Y = 114;                   // 地表高度
const PIT_TOP = 175;                    // 矿坑布物区上边界
const HOOK_MIN_LEN = 56;                // 钩子最短长度(摆动时)
const HOOK_MAX_LEN = 620;               // 钩子最大伸出长度
const HOOK_R = 13;                      // 钩头碰撞半径
const SWING_AMP = 75 * Math.PI / 180;   // 摆角幅度 ±75°(sin 摆)
const LEVEL_TIME = 60;                  // 每关限时(秒)
const DELTA_CAP = 0.05;                 // 帧间隔上限(秒):tab 切走后回来防跳变
const SHOOT_SPEED = 470;                // 伸钩速度 px/s
const EMPTY_SPEED = 520;                // 空钩回收速度
const FAST_SPEED = 760;                 // 爆炸 / 主动引爆后的快速回收速度
const RETRACT_BASE = 620;               // 载物回收:速度 = 基数 / 重量(越重越慢)

/* localStorage 键(命名空间 lf.goldminer.*) */
const LS_BEST = 'lf.goldminer.best';    // 历史最高资产
const LS_LEVEL = 'lf.goldminer.level';  // 最远到达关卡
const LS_MUTE = 'lf.goldminer.muted';   // 静音标记 '1'/'0'

/* 物件类型定义:价值 / 重量 / 半径(碰撞与间距)
 * 重量越大 → 回收速度越慢(速度 = RETRACT_BASE / weight) */
const ITEM_TYPES = {
  goldS:   { name: '小金块', value: 120, weight: 1.5, r: 14 },
  goldM:   { name: '中金块', value: 300, weight: 2.6, r: 22 },
  goldL:   { name: '大金块', value: 600, weight: 4.2, r: 32 },
  diamond: { name: '钻石',   value: 800, weight: 1.0, r: 11 },
  stoneS:  { name: '小石头', value: 20,  weight: 3.4, r: 16 },
  stoneL:  { name: '大石头', value: 50,  weight: 5.2, r: 27 },
  skull:   { name: '骷髅袋', value: 0,   weight: 2.4, r: 19 },  // value 生成时随机 100~700
  barrel:  { name: '炸药桶', value: 0,   weight: 1.0, r: 23, rect: { w: 34, h: 44 } },
  mouse:   { name: '老鼠',   value: 350, weight: 2.0, r: 14 },
};

/* 物件碎屑颜色(爆炸震碎 / 主动引爆时的粒子) */
const DEBRIS_COLOR = {
  goldS: '#ffd54f', goldM: '#ffd54f', goldL: '#ffd54f',
  diamond: '#80deea', stoneS: '#9e9e9e', stoneL: '#9e9e9e',
  skull: '#a1794a', barrel: '#e53935', mouse: '#90a4ae',
};

/* ---------------- 状态机 ---------------- */
/* MENU → (开始) READY → SWINGING ⇄ SHOOTING → RETRACTING →(DELIVER/EXPLODE)→ SWINGING
 * 关卡态:LEVEL_CLEAR / GAME_OVER */
const S = {
  MENU: 'MENU',
  READY: 'READY',
  SWINGING: 'SWINGING',
  SHOOTING: 'SHOOTING',
  RETRACTING: 'RETRACTING',
  EXPLODE: 'EXPLODE',
  LEVEL_CLEAR: 'LEVEL_CLEAR',
  GAME_OVER: 'GAME_OVER',
};

/* ---------------- 工具函数 ---------------- */
const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));

function loadNum(k) { try { return parseInt(localStorage.getItem(k) || '0', 10) || 0; } catch (e) { return 0; } }
function saveNum(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { /* 隐私模式等场景忽略 */ } }

/* ---------------- DOM / Canvas ---------------- */
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const DPR = Math.min(2, window.devicePixelRatio || 1);   // 高分屏清晰度
canvas.width = CANVAS_W * DPR;
canvas.height = CANVAS_H * DPR;

/* 画布小工具:圆角矩形路径 / 圆 / 线段 */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function circ(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

/* ============================================================
 * 音效系统:Web Audio API 合成(首次交互 ensure 创建上下文)
 * ============================================================ */
const AudioSys = {
  ctx: null,
  muted: (function () { try { return localStorage.getItem(LS_MUTE) === '1'; } catch (e) { return false; } })(),

  ensure() {                                   // 必须由用户手势触发调用
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  /* 单音:freq → slideTo 滑音,type 波形,delay 相对当前时间的延迟 */
  tone(freq, dur, opt) {
    if (!this.ctx || this.muted) return;
    opt = opt || {};
    const t0 = this.ctx.currentTime + (opt.delay || 0);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (opt.slideTo) o.frequency.exponentialRampToValueAtTime(opt.slideTo, t0 + dur);
    const v = opt.vol || 0.18;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.012);      // 快速起音,防爆音
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);   // 指数衰减
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },

  /* 白噪声 + 低通滑降:爆炸 / 发射风声 */
  noise(dur, opt) {
    if (!this.ctx || this.muted) return;
    opt = opt || {};
    const t0 = this.ctx.currentTime + (opt.delay || 0);
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(opt.from || 1200, t0);
    f.frequency.exponentialRampToValueAtTime(opt.to || 120, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(opt.vol || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.ctx.destination);
    src.start(t0); src.stop(t0 + dur + 0.05);
  },
};

/* 具体音效(全部合成,无音频文件) */
function sShoot() { AudioSys.noise(0.18, { vol: 0.12, from: 2500, to: 400 }); AudioSys.tone(300, 0.12, { type: 'square', vol: 0.05, slideTo: 140 }); }
function sCatch() { AudioSys.tone(520, 0.08, { type: 'square', vol: 0.1, slideTo: 260 }); }
function sCoin()  { AudioSys.tone(988, 0.09, { type: 'square', vol: 0.12 }); AudioSys.tone(1319, 0.28, { type: 'square', vol: 0.12, delay: 0.09 }); }
function sBoom()  { AudioSys.noise(0.55, { vol: 0.5, from: 900, to: 60 }); AudioSys.tone(120, 0.4, { type: 'sine', vol: 0.35, slideTo: 36 }); }
function sTick()  { AudioSys.tone(1150, 0.045, { type: 'square', vol: 0.06 }); }
function sClear() { [523, 659, 784, 1047].forEach((f, i) => AudioSys.tone(f, 0.16, { type: 'triangle', vol: 0.16, delay: i * 0.12 })); }
function sOver()  { [392, 330, 262, 196].forEach((f, i) => AudioSys.tone(f, 0.24, { type: 'triangle', vol: 0.16, delay: i * 0.16 })); }
function sClick() { AudioSys.tone(620, 0.06, { type: 'square', vol: 0.08 }); }

/* ============================================================
 * 游戏数据
 * ============================================================ */
const game = {
  state: S.MENU,
  stateT: 0,                 // 当前状态已持续时间
  level: 1,
  money: 0,                  // 总资产(跨关累计)
  levelStartMoney: 0,        // 本关开始时的资产(用于统计本关收获)
  target: 650,               // 本关目标金额
  timeLeft: LEVEL_TIME,
  lastWhole: LEVEL_TIME,     // 上次整秒(用于倒计时滴答音)
  dyn: 1,                    // 本关炸药数量
  items: [],                 // 矿坑内全部物件
  particles: [],             // 粒子(火花/碎屑/冲击环/彩带)
  floats: [],                // 飘字(+¥xxx / 轰!)
  hook: {
    angle: 0,                // 当前摆角(0 = 正下方,rad)
    phase: 0,                // sin 相位
    phaseDir: 1,             // 发射瞬间摆动方向(回收后恢复摆动用)
    len: HOOK_MIN_LEN,       // 当前绳长
    caught: null,            // 被钩住的物件
    fast: false,             // 爆炸/放弃后的快速空回标记
  },
  shake: 0,                  // 屏幕震动强度 0~1
  wheelAngle: 0,             // 滑轮转角(装饰)
  crankAngle: 0,             // 矿工摇柄转角(装饰)
  lastLen: HOOK_MIN_LEN,     // 上一帧绳长(计算滑轮转动量)
};

/* 背景装饰:云 / 泥土斑点(每关重新生成) */
let clouds = [];
let speckles = [];

/* ---------------- 关卡数值 ---------------- */

/* 目标金额:第 1 关 ¥650,每关 ×1.35,取整到 50 */
function targetFor(lv) {
  const t = 650 * Math.pow(1.35, lv - 1);
  return Math.round(t / 50) * 50;
}

/* 摆动角速度:随关卡小幅提升(更难瞄准) */
function swingSpeed() { return 1.7 + Math.min(0.8, (game.level - 1) * 0.07); }

/* 每关物件数量:随关卡微调(好东西变多,石头/炸药桶也变多) */
function levelCounts(lv) {
  return {
    goldS: 4 + Math.min(2, Math.floor(lv / 3)),
    goldM: 2 + Math.min(2, Math.floor(lv / 2)),
    goldL: 1 + Math.min(2, Math.floor((lv - 1) / 2)),
    diamond: 1 + Math.min(2, Math.floor(lv / 3)),
    stoneS: 3 + Math.min(3, lv),
    stoneL: 2 + Math.min(2, Math.floor(lv / 2)),
    skull: 1 + Math.min(2, Math.floor(lv / 2)),
    barrel: 1 + Math.min(3, Math.floor(lv / 2)),
    mouse: 1 + Math.min(2, Math.floor(lv / 3)),
  };
}

/* ---------------- 物件生成与布置 ---------------- */

/* 生成不规则轮廓顶点半径系数(让金块/石头看起来是天然的) */
function makeVerts() {
  const v = [];
  for (let i = 0; i < 9; i++) v.push(0.82 + Math.random() * 0.33);
  return v;
}

function makeItem(key) {
  const t = ITEM_TYPES[key];
  const it = {
    key: key,
    type: t,
    r: t.r,
    weight: t.weight,
    value: t.value,
    x: 0, y: 0,
    done: false,             // 已被回收 / 被炸毁
    verts: makeVerts(),
    seedRot: rand(0, Math.PI),
    phase: rand(0, Math.PI * 2),   // 闪光相位
    vx: 0,
  };
  if (key === 'skull') it.value = 100 + 10 * randInt(0, 60);   // ¥100~700 随机
  if (key === 'mouse') {
    it.vx = (70 + Math.min(60, game.level * 8)) * (Math.random() < 0.5 ? -1 : 1);
  }
  return it;
}

/* 随机布置:保证物件互不重叠且都在矿坑区域内(拒绝采样) */
function placeItem(it) {
  for (let k = 0; k < 80; k++) {
    const x = 44 + Math.random() * (CANVAS_W - 88);
    const y = PIT_TOP + 26 + Math.random() * (CANVAS_H - PIT_TOP - 62);
    let ok = true;
    for (let i = 0; i < game.items.length; i++) {
      const o = game.items[i];
      if (Math.hypot(o.x - x, o.y - y) < o.r + it.r + 16) { ok = false; break; }
    }
    if (ok) { it.x = x; it.y = y; return true; }
  }
  return false;
}

/* 可挖价值合计(不含石头/炸药桶),用于保底校验 */
function totalValue() {
  let s = 0;
  for (const it of game.items) {
    if (it.done) continue;
    if (it.key === 'stoneS' || it.key === 'stoneL' || it.key === 'barrel') continue;
    s += it.value;
  }
  return s;
}

/* 每关开始:按关卡数量随机布置一批新物件 */
function spawnItems() {
  game.items.length = 0;
  const counts = levelCounts(game.level);
  for (const key in counts) {
    for (let i = 0; i < counts[key]; i++) {
      const it = makeItem(key);
      if (placeItem(it)) game.items.push(it);
    }
  }
  /* 价值保底:若可挖总价值不足目标的 1.25 倍,补中金块 */
  let guard = 0;
  while (totalValue() < game.target * 1.25 && guard++ < 40) {
    const it = makeItem('goldM');
    if (placeItem(it)) game.items.push(it); else break;
  }
  makeDirtSpeckles();
}

/* 泥土装饰斑点(纯视觉) */
function makeDirtSpeckles() {
  speckles = [];
  for (let i = 0; i < 130; i++) {
    const dark = Math.random() < 0.6;
    speckles.push({
      x: rand(0, CANVAS_W),
      y: rand(122, CANVAS_H - 8),
      r: rand(1, 3.2),
      c: dark ? 'rgba(40,22,8,0.22)' : 'rgba(255,220,160,0.10)',
    });
  }
}

function makeClouds() {
  clouds = [
    { x: 110, y: 34, s: 1.0, v: 8 },
    { x: 430, y: 20, s: 0.7, v: 12 },
    { x: 660, y: 42, s: 1.2, v: 6 },
  ];
}

/* ============================================================
 * 状态流转
 * ============================================================ */
function setState(s) { game.state = s; game.stateT = 0; }

function resetHook() {
  game.hook.angle = 0;
  game.hook.phase = 0;
  game.hook.phaseDir = 1;
  game.hook.len = HOOK_MIN_LEN;
  game.hook.caught = null;
  game.hook.fast = false;
  game.lastLen = HOOK_MIN_LEN;
}

/* 钩头坐标:从支点沿当前角度伸出 len(角度 0 = 正下方) */
function hookTip() {
  const h = game.hook;
  return { x: PIVOT.x + Math.sin(h.angle) * h.len, y: PIVOT.y + Math.cos(h.angle) * h.len };
}

/* 发射:仅在摆动状态下允许 */
function shoot() {
  if (game.state !== S.SWINGING) return;
  game.hook.phaseDir = Math.cos(game.hook.phase) >= 0 ? 1 : -1;  // 记录摆动方向
  setState(S.SHOOTING);
  sShoot();
}

/* 回收结束回到摆动态:按发射前的方向恢复相位,避免角度突变 */
function resumeSwing() {
  const h = game.hook;
  const s = clamp(h.angle / SWING_AMP, -1, 1);
  const base = Math.asin(s);
  h.phase = h.phaseDir >= 0 ? base : Math.PI - base;
}

/* 玩家主动动作:点击 / 触摸 / 空格 */
function primaryAction() {
  if (game.state === S.SWINGING) shoot();
}

/* ---------------- 碰撞检测 ---------------- */

/* 圆(钩头) vs 矩形(炸药桶) */
function circleRectHit(cx, cy, cr, it) {
  const w = it.type.rect.w, hh = it.type.rect.h;
  const px = clamp(cx, it.x - w / 2, it.x + w / 2);
  const py = clamp(cy, it.y - hh / 2, it.y + hh / 2);
  const dx = cx - px, dy = cy - py;
  return dx * dx + dy * dy <= cr * cr;
}

/* 命中检测:钩头圆 vs 各物件(圆 / 矩形),返回命中的物件 */
function hitTest(tip) {
  for (const it of game.items) {
    if (it.done) continue;
    if (it.type.rect) {
      if (circleRectHit(tip.x, tip.y, HOOK_R, it)) return it;
    } else {
      const dx = it.x - tip.x, dy = it.y - tip.y;
      const rr2 = HOOK_R + it.r;
      if (dx * dx + dy * dy <= rr2 * rr2) return it;
    }
  }
  return null;
}

/* ---------------- 爆炸 ---------------- */
function explodeAt(x, y, big) {
  sBoom();
  game.shake = big ? 1 : 0.65;
  boom(x, y, big);
  /* 震碎附近物件(粒子化) */
  const R = big ? 135 : 75;
  for (const it of game.items) {
    if (it.done) continue;
    if (Math.hypot(it.x - x, it.y - y) < R + it.r) {
      it.done = true;
      debris(it);
    }
  }
  addFloat(x, y - 20, '轰!', '#ff7043');
}

/* 使用炸药道具:回收途中引爆放弃当前重物(仅该物件消失),钩子快速空回 */
function useDynamite() {
  if (game.state !== S.RETRACTING || !game.hook.caught || game.dyn <= 0) return;
  const it = game.hook.caught;
  game.dyn--;
  it.done = true;
  sBoom();
  game.shake = 0.55;
  boom(it.x, it.y, false);   // 爆破特效(不波及邻近物件)
  debris(it);
  addFloat(it.x, it.y - 20, '轰!', '#ff7043');
  game.hook.caught = null;
  game.hook.fast = true;
}

/* ---------------- 交付 / 计钱 ---------------- */
function deliver() {
  const h = game.hook;
  h.len = HOOK_MIN_LEN;
  if (h.caught) {
    const it = h.caught;
    it.done = true;
    game.money += it.value;                       // 拉回地表,按价值加钱
    addFloat(452, 58, '+¥' + it.value, '#ffd54f'); // 钱币飘字
    coinBurst(452, 64);
    sCoin();
    h.caught = null;
    h.fast = false;
    if (game.money >= game.target) { levelClear(); return; }  // 达标立即过关
  }
  h.fast = false;
  resumeSwing();
  setState(S.SWINGING);
}

/* ---------------- 倒计时(仅进行中的状态计时) ---------------- */
function tickTimer(dt) {
  game.timeLeft -= dt;
  const whole = Math.ceil(Math.max(0, game.timeLeft));
  if (game.timeLeft <= 10 && whole !== game.lastWhole) {
    game.lastWhole = whole;
    if (game.timeLeft > 0) sTick();
  }
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    gameOver();   // 时间到仍未达标(达标会在 deliver 时立即过关)
  }
}

/* 老鼠移动:沿水平轨道来回跑(被钩住或已消失的除外) */
function updateMice(dt) {
  for (const it of game.items) {
    if (it.done || it.key !== 'mouse' || it === game.hook.caught) continue;
    it.x += it.vx * dt;
    if (it.x < 60) { it.x = 60; it.vx = Math.abs(it.vx); }
    if (it.x > CANVAS_W - 60) { it.x = CANVAS_W - 60; it.vx = -Math.abs(it.vx); }
  }
}

/* ============================================================
 * 主更新逻辑(状态机)
 * ============================================================ */
function update(dt) {
  game.stateT += dt;

  /* 粒子与飘字在所有状态下持续更新(过关彩带等) */
  updateParticles(dt);
  updateFloats(dt);
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 2.4);

  /* 云飘动 */
  for (const c of clouds) {
    c.x += c.v * dt;
    if (c.x > CANVAS_W + 80) c.x = -80;
  }

  const h = game.hook;

  switch (game.state) {

    case S.MENU:   // 开始界面背景:钩子空摆
      h.phase += 1.4 * dt;
      h.angle = Math.sin(h.phase) * SWING_AMP;
      h.len = HOOK_MIN_LEN;
      break;

    case S.READY:  // 关卡开场短暂停顿
      if (game.stateT >= 0.5) setState(S.SWINGING);
      break;

    case S.SWINGING:   // 钟摆摆动:角度 = 幅度 × sin(相位)
      h.phase += swingSpeed() * dt;
      h.angle = Math.sin(h.phase) * SWING_AMP;
      h.len = HOOK_MIN_LEN;
      updateMice(dt);
      tickTimer(dt);
      break;

    case S.SHOOTING: {  // 沿发射瞬间的角度直线伸出
      updateMice(dt);
      h.len += SHOOT_SPEED * dt;
      const tip = hookTip();
      /* 到最大长度或出界 → 空手回收 */
      if (h.len >= HOOK_MAX_LEN || tip.x < 10 || tip.x > CANVAS_W - 10 || tip.y > CANVAS_H - 8) {
        h.fast = false;
        setState(S.RETRACTING);
        break;
      }
      const it = hitTest(tip);
      if (it) {
        if (it.key === 'barrel') {
          /* 钩中炸药桶:立即爆炸,损失本次机会,桶与附近物件一并震碎(粒子化) */
          h.caught = null;
          explodeAt(tip.x, tip.y, true);
          setState(S.EXPLODE);
        } else {
          /* 钩中普通物件:转入回收 */
          h.caught = it;
          h.fast = false;
          sCatch();
          setState(S.RETRACTING);
        }
      }
      tickTimer(dt);
      break;
    }

    case S.RETRACTING: {  // 回收:速度 = 基数 / 重量(越重越慢);空钩快回
      updateMice(dt);
      const sp = h.fast ? FAST_SPEED : (h.caught ? RETRACT_BASE / h.caught.weight : EMPTY_SPEED);
      h.len -= sp * dt;
      if (h.caught) {   /* 钩中物件跟随钩头 */
        const tp = hookTip();
        const off = h.caught.r * 0.55;
        h.caught.x = tp.x + Math.sin(h.angle) * off;
        h.caught.y = tp.y + Math.cos(h.angle) * off;
      }
      if (h.len <= HOOK_MIN_LEN) {
        deliver();
        if (game.state !== S.RETRACTING) break;   // deliver 可能触发过关/回摆
      }
      tickTimer(dt);
      break;
    }

    case S.EXPLODE:   // 爆炸停顿片刻 → 快速空回
      if (game.stateT >= 0.45) {
        h.fast = true;
        setState(S.RETRACTING);
      }
      break;

    case S.LEVEL_CLEAR:
    case S.GAME_OVER:
      break;   // 冻结等待玩家操作浮层
  }

  /* 滑轮 / 摇柄随绳长变化转动(装饰动画) */
  const d = h.len - game.lastLen;
  game.wheelAngle += d * 0.06;
  game.crankAngle += d * 0.16;
  if (game.state === S.MENU || game.state === S.SWINGING) game.crankAngle += dt * 1.5;
  game.lastLen = h.len;
}

/* ============================================================
 * 粒子与飘字
 * ============================================================ */
function boom(x, y, big) {
  const n = big ? 30 : 18;
  for (let i = 0; i < n; i++) {   // 火花
    const a = Math.random() * Math.PI * 2;
    const sp = rand(60, 320);
    game.particles.push({
      kind: 'spark', x: x, y: y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      age: 0, max: rand(0.45, 0.95), size: rand(2, 5.5),
      color: Math.random() < 0.5 ? '#ffca28' : '#ff7043', grav: 260, rot: 0, vr: 0,
    });
  }
  for (let i = 0; i < 8; i++) {   // 烟
    game.particles.push({
      kind: 'spark', x: x + rand(-10, 10), y: y + rand(-10, 10),
      vx: rand(-20, 20), vy: rand(-80, -30),
      age: 0, max: rand(0.9, 1.4), size: rand(6, 14),
      color: '#6d6d6d', grav: -30, rot: 0, vr: 0,
    });
  }
  game.particles.push({ kind: 'ring', x: x, y: y, age: 0, max: 0.45, size: big ? 150 : 90, vx: 0, vy: 0, grav: 0, rot: 0, vr: 0, color: '#ffca28' });
}

/* 物件碎屑(被炸毁时) */
function debris(it) {
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = rand(60, 220);
    game.particles.push({
      kind: 'debris', x: it.x, y: it.y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
      age: 0, max: rand(0.6, 1.1), size: rand(3, 6.5),
      color: DEBRIS_COLOR[it.key] || '#999', grav: 420, rot: rand(0, 6.28), vr: rand(-8, 8),
    });
  }
}

/* 交付时的小金花 */
function coinBurst(x, y) {
  for (let i = 0; i < 8; i++) {
    game.particles.push({
      kind: 'spark', x: x + rand(-14, 14), y: y,
      vx: rand(-50, 50), vy: rand(-160, -60),
      age: 0, max: rand(0.4, 0.7), size: rand(1.8, 3.4),
      color: '#ffe082', grav: 300, rot: 0, vr: 0,
    });
  }
}

/* 过关彩带 */
function confetti() {
  const colors = ['#ffd54f', '#ef5350', '#4dd0e1', '#66bb6a', '#ab47bc'];
  for (let i = 0; i < 60; i++) {
    game.particles.push({
      kind: 'debris', x: rand(0, CANVAS_W), y: rand(-60, -8),
      vx: rand(-35, 35), vy: rand(40, 130),
      age: 0, max: rand(1.8, 2.6), size: rand(3, 6),
      color: colors[randInt(0, colors.length - 1)], grav: 55, rot: rand(0, 6.28), vr: rand(-6, 6),
    });
  }
}

function updateParticles(dt) {
  const ps = game.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.age += dt;
    if (p.age >= p.max) { ps.splice(i, 1); continue; }
    if (p.kind !== 'ring') {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
      p.rot += p.vr * dt;
    }
  }
}

function addFloat(x, y, txt, color) {
  game.floats.push({ x: x, y: y, txt: txt, color: color, age: 0, max: 1.2 });
}

function updateFloats(dt) {
  const fs = game.floats;
  for (let i = fs.length - 1; i >= 0; i--) {
    fs[i].age += dt;
    fs[i].y -= 34 * dt;
    if (fs[i].age >= fs[i].max) fs.splice(i, 1);
  }
}

/* ============================================================
 * 绘制:全部程序化 Canvas 2D
 * ============================================================ */

/* --- 背景:天空 / 太阳 / 云 / 泥土 / 草地 --- */
function drawBackground(t) {
  /* 天空 */
  let g = ctx.createLinearGradient(0, 0, 0, GROUND_Y - 20);
  g.addColorStop(0, '#79c4f0');
  g.addColorStop(1, '#dff3ff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, GROUND_Y - 20);

  /* 太阳(光晕 + 本体) */
  ctx.fillStyle = 'rgba(255,224,130,0.35)';
  circ(72, 38, 26); ctx.fill();
  ctx.fillStyle = '#ffe082';
  circ(72, 38, 15); ctx.fill();

  /* 云 */
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (const c of clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 28 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 20 * c.s, c.y + 4 * c.s, 18 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 20 * c.s, c.y + 4 * c.s, 20 * c.s, 11 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /* 泥土(越深越暗) */
  g = ctx.createLinearGradient(0, GROUND_Y - 20, 0, CANVAS_H);
  g.addColorStop(0, '#9a6b35');
  g.addColorStop(0.25, '#7c5226');
  g.addColorStop(1, '#4a2f13');
  ctx.fillStyle = g;
  ctx.fillRect(0, GROUND_Y - 20, CANVAS_W, CANVAS_H - GROUND_Y + 20);

  /* 深度分层带 */
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, 300, CANVAS_W, CANVAS_H - 300);
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  ctx.fillRect(0, 440, CANVAS_W, CANVAS_H - 440);

  /* 泥土斑点 */
  for (const s of speckles) {
    ctx.fillStyle = s.c;
    circ(s.x, s.y, s.r); ctx.fill();
  }

  /* 草地 */
  g = ctx.createLinearGradient(0, GROUND_Y - 22, 0, GROUND_Y);
  g.addColorStop(0, '#8bc34a');
  g.addColorStop(1, '#558b2f');
  ctx.fillStyle = g;
  ctx.fillRect(0, GROUND_Y - 22, CANVAS_W, 22);

  /* 草地边缘圆弧过渡 */
  ctx.fillStyle = '#558b2f';
  for (let x = 8; x < CANVAS_W; x += 26) {
    ctx.beginPath();
    ctx.arc(x, GROUND_Y, 9, 0, Math.PI);
    ctx.fill();
  }

  /* 几撮草 */
  ctx.strokeStyle = '#33691e';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const sway = Math.sin(t * 1.6) * 1.5;
  for (const gx of [80, 190, 300, 560, 660, 740]) {
    line(gx, GROUND_Y - 20, gx - 2 + sway, GROUND_Y - 28);
    line(gx + 4, GROUND_Y - 20, gx + 5 + sway, GROUND_Y - 27);
  }
}

/* --- 井架(A 形木架 + 摇柄支架) --- */
function drawDerrick() {
  ctx.lineCap = 'round';
  /* 底座 */
  ctx.fillStyle = '#4e342e';
  rr(372, GROUND_Y - 5, 56, 7, 3); ctx.fill();
  /* 支腿 */
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 7;
  line(382, GROUND_Y - 2, 397, 90);
  line(418, GROUND_Y - 2, 403, 90);
  /* 横撑 */
  ctx.lineWidth = 4;
  line(388, 106, 412, 106);
  line(392, 97, 408, 97);
  /* 摇柄支架(伸向矿工一侧) */
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 4;
  line(409, 98, 427, 98);
}

/* --- 滑轮(绳长变化时转动) --- */
function drawWheel() {
  ctx.save();
  ctx.translate(PIVOT.x, PIVOT.y);
  ctx.fillStyle = '#8d6e63';
  circ(0, 0, 11); ctx.fill();
  ctx.strokeStyle = '#4e342e';
  ctx.lineWidth = 3;
  circ(0, 0, 11); ctx.stroke();
  ctx.rotate(game.wheelAngle);
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI / 3;
    line(Math.cos(a) * -9, Math.sin(a) * -9, Math.cos(a) * 9, Math.sin(a) * 9);
  }
  ctx.fillStyle = '#3e2723';
  circ(0, 0, 3); ctx.fill();
  ctx.restore();
}

/* --- 矿工小人(站在井架旁,摇柄跟随回收动作转动) --- */
function drawMiner(t) {
  const x = 458;
  const busy = game.state === S.RETRACTING || game.state === S.SHOOTING;
  const bob = busy ? 0 : Math.sin(t * 2.2) * 1.2;
  ctx.save();
  ctx.translate(x, GROUND_Y);

  /* 腿与靴子 */
  ctx.fillStyle = '#3b5aa8';
  rr(-7, -20, 6, 16, 2); ctx.fill();
  rr(1, -20, 6, 16, 2); ctx.fill();
  ctx.fillStyle = '#4e342e';
  rr(-8, -6, 8, 6, 2); ctx.fill();
  rr(0, -6, 8, 6, 2); ctx.fill();

  /* 身体:红上衣 */
  ctx.fillStyle = '#c0392b';
  rr(-10, -46 + bob * 0.4, 20, 28, 7); ctx.fill();
  /* 背带裤胸口 + 扣带 */
  ctx.fillStyle = '#3b5aa8';
  rr(-6, -40 + bob * 0.4, 12, 18, 3); ctx.fill();
  ctx.fillStyle = '#f4c430';
  ctx.fillRect(-6, -33 + bob * 0.4, 12, 2.5);

  /* 后臂(搭在腰间) */
  ctx.strokeStyle = '#a93226';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  line(-6, -40, 2, -30);

  /* 头(面朝左侧井架) */
  const hy = -58 + bob;
  ctx.fillStyle = '#f2c98a';
  circ(0, hy, 11); ctx.fill();
  /* 胡子(下半圆) */
  ctx.fillStyle = '#8d5524';
  ctx.beginPath();
  ctx.arc(0, hy + 3, 9, 0.15, Math.PI - 0.15);
  ctx.closePath();
  ctx.fill();
  /* 眼睛 + 鼻子 */
  ctx.fillStyle = '#2b2b2b';
  circ(-5, hy - 1.5, 1.6); ctx.fill();
  circ(1, hy - 1.5, 1.6); ctx.fill();
  ctx.fillStyle = '#e0a878';
  circ(-3, hy + 1.5, 2.2); ctx.fill();
  /* 安全帽 + 头灯 */
  ctx.fillStyle = '#f4c430';
  ctx.beginPath();
  ctx.arc(0, hy - 2, 12, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  rr(-13, hy - 3, 26, 4, 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,249,196,0.55)';
  circ(-8, hy - 7, 6); ctx.fill();
  ctx.fillStyle = '#fff9c4';
  circ(-8, hy - 7, 3); ctx.fill();

  /* 摇柄转轴 + 手柄(世界坐标换算到本地) */
  const cx = 426 - x, cy = 98 - GROUND_Y;
  ctx.fillStyle = '#3e2723';
  circ(cx, cy, 3); ctx.fill();
  const kx = cx + Math.cos(game.crankAngle) * 7;
  const ky = cy + Math.sin(game.crankAngle) * 7;
  ctx.strokeStyle = '#78909c';
  ctx.lineWidth = 2.5;
  line(cx, cy, kx, ky);

  /* 前臂连向摇柄手柄 */
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 5.5;
  line(-6, -42 + bob * 0.4, kx, ky);
  ctx.fillStyle = '#f4c430';
  circ(kx, ky, 3.2); ctx.fill();

  ctx.restore();
}

/* --- 不规则 blob 路径(金块 / 石头 / 骷髅袋袋身) --- */
function blobPath(r, verts) {
  ctx.beginPath();
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const px = Math.cos(a) * r * verts[i];
    const py = Math.sin(a) * r * verts[i];
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/* --- 四角星闪光(钻石 / 大金块点缀) --- */
function drawGlint(x, y, s, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  line(x - s, y, x + s, y);
  line(x, y - s, x, y + s);
  ctx.restore();
}

/* --- 单个物件绘制 --- */
function drawItem(it, t, hanging) {
  const r = it.r;
  ctx.save();

  /* 地面投影(挂在钩上时不画) */
  if (!hanging) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(it.x, it.y + r * 0.9, r * 0.9, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(it.x, it.y);

  switch (it.key) {

    case 'goldS':
    case 'goldM':
    case 'goldL': {
      /* 金块:不规则轮廓 + 径向渐变 + 高光 */
      ctx.rotate(it.seedRot * 0.3);
      blobPath(r, it.verts);
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r * 1.15);
      g.addColorStop(0, '#fff3b0');
      g.addColorStop(0.55, '#ffcf3f');
      g.addColorStop(1, '#c8860a');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#8a5f06';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
      /* 高光 */
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.35, -r * 0.42, r * 0.3, r * 0.16, -0.6, 0, Math.PI * 2);
      ctx.fill();
      /* 大金块额外闪光 */
      if (it.key === 'goldL') {
        const a = (Math.sin(t * 3 + it.phase) + 1) / 2;
        drawGlint(r * 0.45, -r * 0.3, 4 + a * 3, 0.3 + a * 0.6);
      }
      break;
    }

    case 'diamond': {
      /* 钻石:风筝形 + 切面线 + 动态闪光 */
      const rr2 = r;
      ctx.beginPath();
      ctx.moveTo(0, -rr2 * 1.5);
      ctx.lineTo(rr2, -rr2 * 0.5);
      ctx.lineTo(0, rr2 * 1.5);
      ctx.lineTo(-rr2, -rr2 * 0.5);
      ctx.closePath();
      const g = ctx.createLinearGradient(-rr2, -rr2 * 1.5, rr2, rr2 * 1.5);
      g.addColorStop(0, '#e0f7fa');
      g.addColorStop(0.5, '#4dd0e1');
      g.addColorStop(1, '#0288d1');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(225,255,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      /* 切面线 */
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      line(0, -rr2 * 1.5, 0, rr2 * 1.5);
      line(-rr2, -rr2 * 0.5, rr2, -rr2 * 0.5);
      /* 环绕闪光(相位错开的三枚) */
      for (let i = 0; i < 3; i++) {
        const a = (Math.sin(t * 3.2 + it.phase + i * 2.1) + 1) / 2;
        const gx = Math.cos(t * 1.3 + it.phase + i * 2.1) * (rr2 + 9);
        const gy = Math.sin(t * 1.1 + it.phase + i * 2.1) * (rr2 + 4);
        drawGlint(gx, gy, 2.5 + a * 3.5, 0.25 + a * 0.7);
      }
      break;
    }

    case 'stoneS':
    case 'stoneL': {
      /* 石头:灰色 blob + 裂纹 */
      ctx.rotate(it.seedRot * 0.25);
      blobPath(r, it.verts);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.15, 0, 0, r * 1.1);
      g.addColorStop(0, '#bdbdbd');
      g.addColorStop(0.6, '#8e8e8e');
      g.addColorStop(1, '#5a5a5a');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#424242';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
      /* 裂纹 */
      ctx.strokeStyle = 'rgba(40,40,40,0.55)';
      ctx.lineWidth = 1.5;
      line(-r * 0.5, -r * 0.15, -r * 0.05, r * 0.2);
      line(-r * 0.05, r * 0.2, r * 0.45, -r * 0.05);
      break;
    }

    case 'skull': {
      /* 骷髅袋:麻袋 + 扎口 + 骷髅标记 */
      blobPath(r, it.verts);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.15, 0, 0, r * 1.15);
      g.addColorStop(0, '#b08b52');
      g.addColorStop(1, '#6d4c25');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#4e3418';
      ctx.lineWidth = 2;
      ctx.stroke();
      /* 扎口与绳 */
      ctx.fillStyle = '#8d6e3f';
      rr(-5, -r - 7, 10, 8, 2); ctx.fill();
      ctx.strokeStyle = '#d7a94a';
      ctx.lineWidth = 2;
      line(-6, -r - 3, 6, -r - 3);
      /* 骷髅标记 */
      ctx.fillStyle = '#f5f0e6';
      circ(0, 2, r * 0.52); ctx.fill();
      ctx.fillStyle = '#2b2b2b';
      circ(-r * 0.18, -r * 0.02, r * 0.11); ctx.fill();
      circ(r * 0.18, -r * 0.02, r * 0.11); ctx.fill();
      ctx.beginPath();   // 鼻子三角
      ctx.moveTo(0, r * 0.12);
      ctx.lineTo(-r * 0.07, r * 0.24);
      ctx.lineTo(r * 0.07, r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2b2b2b';   // 牙缝
      ctx.lineWidth = 1;
      line(-r * 0.12, r * 0.32, -r * 0.12, r * 0.46);
      line(0, r * 0.32, 0, r * 0.46);
      line(r * 0.12, r * 0.32, r * 0.12, r * 0.46);
      break;
    }

    case 'barrel': {
      /* 炸药桶:红色圆角矩形 + 束带 + “炸”警示标 + 引信火花 */
      const w = it.type.rect.w, hh = it.type.rect.h;
      const g = ctx.createLinearGradient(0, -hh / 2, 0, hh / 2);
      g.addColorStop(0, '#d64541');
      g.addColorStop(1, '#8e1b16');
      ctx.fillStyle = g;
      rr(-w / 2, -hh / 2, w, hh, 6); ctx.fill();
      ctx.strokeStyle = '#5d0f0b';
      ctx.lineWidth = 2;
      rr(-w / 2, -hh / 2, w, hh, 6); ctx.stroke();
      ctx.fillStyle = '#6d1210';   // 上下束带
      ctx.fillRect(-w / 2, -hh / 2 + 6, w, 5);
      ctx.fillRect(-w / 2, hh / 2 - 11, w, 5);
      /* 白色警示圆 + “炸”字 */
      ctx.fillStyle = '#fafafa';
      circ(0, 1, 9.5); ctx.fill();
      ctx.fillStyle = '#b71c1c';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('炸', 0, 2);
      /* 引信 + 闪烁火花 */
      ctx.strokeStyle = '#4e342e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -hh / 2);
      ctx.quadraticCurveTo(6, -hh / 2 - 7, 11, -hh / 2 - 9);
      ctx.stroke();
      const sparkA = 0.4 + 0.6 * (Math.sin(t * 9 + it.phase) + 1) / 2;
      ctx.globalAlpha = sparkA;
      ctx.fillStyle = '#ffca28';
      circ(11, -hh / 2 - 9, 2.6); ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }

    case 'mouse': {
      /* 老鼠:椭圆身体 + 耳朵 + 胡须 + 摆动尾巴(朝向随速度翻转) */
      const dir = it.vx >= 0 ? 1 : -1;
      ctx.scale(dir, 1);
      /* 尾巴 */
      const wig = Math.sin(t * 6 + it.phase) * 4;
      ctx.strokeStyle = '#90a4ae';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-r * 1.05, 2);
      ctx.quadraticCurveTo(-r * 1.7, -2 + wig, -r * 2.0, -6 + wig);
      ctx.stroke();
      /* 身体 */
      const g = ctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.2, 0, 0, r * 1.3);
      g.addColorStop(0, '#cfd8dc');
      g.addColorStop(1, '#78909c');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.15, r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#546e7a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      /* 耳朵 */
      ctx.fillStyle = '#b0bec5';
      circ(-r * 0.35, -r * 0.78, r * 0.36); ctx.fill();
      ctx.fillStyle = '#f8bbd0';
      circ(-r * 0.35, -r * 0.78, r * 0.18); ctx.fill();
      /* 眼睛 / 鼻子 */
      ctx.fillStyle = '#263238';
      circ(r * 0.55, -r * 0.22, 1.8); ctx.fill();
      ctx.fillStyle = '#f48fb1';
      circ(r * 1.12, 0, 2.2); ctx.fill();
      /* 胡须 */
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1;
      line(r * 0.85, 0.5, r * 1.55, -2);
      line(r * 0.85, 0.5, r * 1.6, 1.5);
      line(r * 0.85, 0.5, r * 1.5, 4.5);
      /* 小脚(跑动抖动) */
      ctx.fillStyle = '#546e7a';
      const step = Math.sin(t * 14 + it.phase) * 1.5;
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, r * 0.78 + step, r * 0.25, r * 0.14, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.35, r * 0.78 - step, r * 0.25, r * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

/* --- 矿坑内全部物件(被钩住的除外,它跟钩子一起画) --- */
function drawItems(t) {
  for (const it of game.items) {
    if (it.done || it === game.hook.caught) continue;
    drawItem(it, t, false);
  }
}

/* --- 绳索 + 钩爪(张开 / 闭合两态) --- */
function drawHookAndRope(t) {
  const h = game.hook;
  const tip = hookTip();

  /* 绳索:线段 */
  ctx.strokeStyle = '#4e342e';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  line(PIVOT.x, PIVOT.y, tip.x, tip.y);

  /* 被钩住的物件跟随钩头 */
  if (h.caught) drawItem(h.caught, t, true);

  /* 钩爪:张开(摆动/伸钩/空回)或闭合(持有物件) */
  const open = h.caught ? 0 : 1;
  const w = 7 + open * 9;
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(-h.angle);   // 局部 +y 轴对齐绳索方向
  ctx.strokeStyle = '#37474f';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -2);
  ctx.quadraticCurveTo(-w - 3, 8, -w * 0.55, 18);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4, -2);
  ctx.quadraticCurveTo(w + 3, 8, w * 0.55, 18);
  ctx.stroke();
  /* 连接块与铆钉 */
  ctx.fillStyle = '#455a64';
  rr(-4, -9, 8, 10, 3); ctx.fill();
  ctx.fillStyle = '#78909c';
  circ(0, -5, 2.2); ctx.fill();
  ctx.restore();
}

/* --- 粒子 --- */
function drawParticlesFx() {
  for (const p of game.particles) {
    const k = 1 - p.age / p.max;
    if (p.kind === 'spark') {
      ctx.globalAlpha = Math.max(0, k);
      ctx.fillStyle = p.color;
      circ(p.x, p.y, p.size * (0.5 + k * 0.5)); ctx.fill();
    } else if (p.kind === 'debris') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, k);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      ctx.restore();
    } else if (p.kind === 'ring') {
      const prog = p.age / p.max;
      ctx.globalAlpha = Math.max(0, (1 - prog) * 0.8);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1 + 3 * (1 - prog);
      circ(p.x, p.y, 8 + p.size * prog); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/* --- 飘字(+¥xxx / 轰!) --- */
function drawFloatsFx() {
  ctx.font = 'bold 22px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of game.floats) {
    const a = Math.max(0, 1 - f.age / f.max);
    ctx.globalAlpha = a;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(50,25,0,0.9)';
    ctx.strokeText(f.txt, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.txt, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

/* --- 暗角 --- */
function drawVignette() {
  const g = ctx.createRadialGradient(CANVAS_W / 2, CANVAS_H / 2, CANVAS_H * 0.32, CANVAS_W / 2, CANVAS_H / 2, CANVAS_H * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

/* --- 总绘制 --- */
function draw(t) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.save();
  if (game.shake > 0) {   // 爆炸屏幕震动
    ctx.translate((Math.random() - 0.5) * game.shake * 16, (Math.random() - 0.5) * game.shake * 12);
  }
  drawBackground(t);
  drawItems(t);
  drawDerrick();
  drawHookAndRope(t);
  drawWheel();
  drawMiner(t);
  drawParticlesFx();
  ctx.restore();

  drawVignette();
  drawFloatsFx();
}

/* ============================================================
 * HUD 与浮层
 * ============================================================ */
function isRunState() {
  return game.state === S.SWINGING || game.state === S.SHOOTING ||
         game.state === S.RETRACTING || game.state === S.EXPLODE;
}

function updateHUD() {
  $('hud-level').textContent = game.level;
  $('hud-target').textContent = game.target;
  $('hud-money').textContent = game.money;
  $('hud-time').textContent = Math.ceil(game.timeLeft);
  $('hud-time-wrap').classList.toggle('danger', game.timeLeft <= 10 && isRunState());
  $('hud-dyn').textContent = game.dyn;
  /* 引爆按钮:仅“回收中 + 钩着重物 + 有炸药”时可用 */
  $('btn-dyn').disabled = !(game.state === S.RETRACTING && game.hook.caught && game.dyn > 0);
}

function showOverlay(id) {
  for (const ov of ['ov-start', 'ov-clear', 'ov-over']) {
    $(ov).classList.toggle('hidden', ov !== id);
  }
}
function hideOverlays() {
  for (const ov of ['ov-start', 'ov-clear', 'ov-over']) {
    $(ov).classList.add('hidden');
  }
}

function renderMute() {
  $('btn-mute').textContent = AudioSys.muted ? '🔇' : '🔊';
}

function toggleMute() {
  AudioSys.muted = !AudioSys.muted;
  try { localStorage.setItem(LS_MUTE, AudioSys.muted ? '1' : '0'); } catch (e) { /* 忽略 */ }
  renderMute();
}

/* ---------------- 关卡流转 ---------------- */
function levelClear() {
  setState(S.LEVEL_CLEAR);
  sClear();
  confetti();
  $('clear-level').textContent = game.level;
  $('clear-earned').textContent = game.money - game.levelStartMoney;
  $('clear-total').textContent = game.money;
  $('clear-next').textContent = targetFor(game.level + 1);
  showOverlay('ov-clear');
}

function nextLevel() {
  game.level++;
  game.target = targetFor(game.level);
  game.timeLeft = LEVEL_TIME;
  game.lastWhole = LEVEL_TIME;
  game.dyn = 1;                       // 每关 1 根炸药
  game.levelStartMoney = game.money;
  resetHook();
  spawnItems();                       // 新的一批随机物件
  hideOverlays();
  setState(S.READY);
}

function gameOver() {
  setState(S.GAME_OVER);
  sOver();
  const best = loadNum(LS_BEST);
  const isNew = game.money > best;
  if (isNew) saveNum(LS_BEST, game.money);
  if (game.level > loadNum(LS_LEVEL)) saveNum(LS_LEVEL, game.level);
  $('over-money').textContent = game.money;
  $('over-best').textContent = Math.max(best, game.money);
  $('over-new').classList.toggle('hidden', !isNew);
  $('over-level').textContent = game.level;
  showOverlay('ov-over');
}

function startGame() {
  game.level = 1;
  game.money = 0;
  game.levelStartMoney = 0;
  game.target = targetFor(1);
  game.timeLeft = LEVEL_TIME;
  game.lastWhole = LEVEL_TIME;
  game.dyn = 1;
  game.particles.length = 0;
  game.floats.length = 0;
  game.shake = 0;
  resetHook();
  spawnItems();
  hideOverlays();
  setState(S.READY);
}

/* ============================================================
 * 输入绑定
 * ============================================================ */
canvas.addEventListener('pointerdown', function (e) {
  e.preventDefault();
  AudioSys.ensure();          // 首次交互创建 AudioContext
  primaryAction();
});

window.addEventListener('keydown', function (e) {
  if (e.code === 'Space') {
    e.preventDefault();       // 阻止空格滚动页面
    AudioSys.ensure();
    primaryAction();
  } else if (e.code === 'KeyD') {
    AudioSys.ensure();
    useDynamite();
  }
});

function bindBtn(id, fn) {
  const b = $(id);
  b.addEventListener('click', function () {
    AudioSys.ensure();
    fn();
    b.blur();                 // 防止空格重复触发按钮
  });
}

/* ============================================================
 * 主循环 + 启动
 * ============================================================ */
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (dt > DELTA_CAP) dt = DELTA_CAP;   // tab 切走后回来,delta 封顶 50ms
  if (dt < 0) dt = 0;
  update(dt);
  draw(ts / 1000);
  updateHUD();
}

function boot() {
  renderMute();
  $('start-best').textContent = loadNum(LS_BEST);
  makeClouds();
  makeDirtSpeckles();
  resetHook();

  bindBtn('btn-start', function () { sClick(); startGame(); });
  bindBtn('btn-next', function () { sClick(); nextLevel(); });
  bindBtn('btn-restart', function () { sClick(); startGame(); });
  bindBtn('btn-dyn', function () { sClick(); useDynamite(); });
  bindBtn('btn-mute', function () { toggleMute(); });

  setState(S.MENU);
  requestAnimationFrame(frame);
}

boot();
