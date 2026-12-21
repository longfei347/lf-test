/*!
 * 跳一跳 · 伪等轴测网页小游戏
 * 纯原生 HTML/CSS/JS + Canvas 2D 程序化绘制,零外部依赖。
 *
 * ── 坐标系 ─────────────────────────────────────────────────
 * 平台平面位置用逻辑坐标 (x, y) 表示;绘制时做 2:1 伪等轴测投影:
 *     screenX = (x − y) × 0.86
 *     screenY = (x + y) × 0.43     (高度 z 直接叠加在 screenY 上)
 * 基向量:+x → 屏幕右下,−x → 屏幕左上(左前);+y → 屏幕左下,−y → 屏幕右上(右前)。
 * 跳跃方向、落点与命中判定全部在逻辑坐标系完成,与绘制解耦,天然精确。
 *
 * ── 数值自洽走查(蓄力 → 起跳 → 落地) ─────────────────────
 * 生成:中心距 = √(dist² + off²) ∈ [120, 222.1](dist∈[120,220], off∈[−30,30]);
 *       平台半径 ∈ [26, 52](首个 54);最大需求位移 = 220 + 52 = 272。
 * 蓄力:power = t / 1.2 ∈ [0,1](按住维持满值)。
 * 起跳:位移 = 90 + 230·power ∈ [90, 320] ≥ 272 ✓;
 *       飞行时间 = 0.35 + 0.5·power ∈ [0.35, 0.85]s;
 *       抛物线 z(u) = 120·4u(1−u),顶高约 120px;最短位移 90 > 60 ✓。
 * 落地:距中心 < r×0.12 → 完美(连击加分 2/4/6…);≤ r → 普通 +1;超出 → 坠落失败。
 */
(() => {
  'use strict';

  /* ══════════════ 常量 ══════════════ */
  const W = 420, H = 640;               // 逻辑分辨率(内部固定,对外等比缩放)
  const ISO_X = 0.86, ISO_Y = 0.43;     // 等轴测投影系数(2:1)
  const PH = 26;                        // 平台(立方体)高度
  const CHARGE_TIME = 1.2;              // 蓄力至满力耗时(秒)
  const MIN_JUMP = 90, MAX_JUMP = 320;  // 起跳水平位移映射区间(逻辑 px)
  const MIN_T = 0.35, MAX_T = 0.85;     // 飞行时间映射区间(秒)
  const APEX = 120;                     // 抛物线顶高(px)
  const PERFECT_RATIO = 0.12;           // 完美判定:距中心 < 半径×0.12
  const GEN_MIN = 120, GEN_MAX = 220;   // 平台生成距离区间
  const GEN_OFF = 30;                   // 法向偏移上限
  const LS_BEST = 'lf.jump.best';       // 最高分持久化键
  const LS_MUTED = 'lf.jump.muted';     // 静音持久化键
  const FONT = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
  // 马卡龙调色板(平台基色,随机取且不与上一个重复)
  const PALETTE = ['#ffadad', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#a0c4ff', '#bdb2ff', '#ffc6ff'];

  /* ══════════════ 工具 ══════════════ */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const mod = (a, m) => ((a % m) + m) % m;

  // 颜色明暗:f > 0 向白色靠拢,f < 0 向黑色压暗
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const t = f > 0 ? 255 : 0;
    const k = Math.abs(f);
    const r = Math.round(lerp((n >> 16) & 255, t, k));
    const g = Math.round(lerp((n >> 8) & 255, t, k));
    const b = Math.round(lerp(n & 255, t, k));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function loadBest() {
    try { const v = parseInt(localStorage.getItem(LS_BEST), 10); return isNaN(v) ? 0 : v; }
    catch (e) { return 0; }
  }
  function saveBest(v) { try { localStorage.setItem(LS_BEST, String(v)); } catch (e) { /* 隐私模式忽略 */ } }
  function loadMuted() { try { return localStorage.getItem(LS_MUTED) === '1'; } catch (e) { return false; } }
  function saveMuted(v) { try { localStorage.setItem(LS_MUTED, v ? '1' : '0'); } catch (e) { /* 忽略 */ } }

  /* ══════════════ DOM ══════════════ */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const ui = {
    start: document.getElementById('ov-start'),
    over: document.getElementById('ov-over'),
    btnStart: document.getElementById('btn-start'),
    btnRetry: document.getElementById('btn-retry'),
    finalScore: document.getElementById('final-score'),
    bestOver: document.getElementById('best-over'),
    bestStart: document.getElementById('best-start'),
    recordTag: document.getElementById('record-tag'),
    mute: document.getElementById('btn-mute')
  };

  /* ══════════════ 音效(Web Audio 合成,首次交互时创建) ══════════════ */
  let muted = loadMuted();

  const Sfx = {
    ctx: null,
    master: null,
    chargeNodes: null,

    // 首次用户交互时调用:创建并唤醒 AudioContext
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = muted ? 0 : 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    },

    // 通用短音:频率滑音 + 指数衰减包络
    tone(freq0, freq1, dur, type, vol, delay) {
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(1, freq0), t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, freq1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + dur + 0.06);
    },

    jump() { this.tone(280, 640, 0.16, 'triangle', 0.22); },
    land() {
      this.tone(190, 110, 0.14, 'sine', 0.35);
      this.tone(950, 500, 0.06, 'triangle', 0.08);
    },
    // 完美连击"叮":双音铃,连击数越高音阶越升
    perfect(combo) {
      const k = Math.pow(2, Math.min(combo - 1, 8) / 12);
      this.tone(1318 * k, 1318 * k, 0.28, 'sine', 0.22);
      this.tone(1976 * k, 1976 * k, 0.4, 'triangle', 0.16, 0.04);
    },
    fall() { this.tone(520, 90, 0.55, 'sawtooth', 0.16); },

    // 蓄力渐升音:持续振荡器,频率随力度 180 → 760
    chargeStart() {
      if (!this.ctx || this.chargeNodes) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = 180;
      g.gain.value = 0.07;
      o.connect(g);
      g.connect(this.master);
      o.start();
      this.chargeNodes = { o: o, g: g };
    },
    chargeUpdate(p) {
      if (!this.chargeNodes || !this.ctx) return;
      this.chargeNodes.o.frequency.setTargetAtTime(180 + p * 580, this.ctx.currentTime, 0.03);
    },
    chargeStop() {
      if (!this.chargeNodes || !this.ctx) return;
      const n = this.chargeNodes;
      this.chargeNodes = null;
      n.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
      n.o.stop(this.ctx.currentTime + 0.2);
    }
  };

  /* ══════════════ 游戏状态 ══════════════ */
  // 状态机:ready → charging → flying → landed(→ ready)/ fallen(→ over)
  let state = 'ready';
  let score = 0;            // 当前分数
  let combo = 0;            // 连续完美次数
  let best = loadBest();    // 历史最高分
  let prevBest = best;      // 本局开始时的最高分(用于判定"新纪录!")
  let platforms = [];       // 存活的平台链
  let current = null;       // 棋子所在平台
  let next = null;          // 下一目标平台
  let landedOn = null;      // 本次落地命中的平台
  let sideFlip = false;     // 跳跃方向交替开关(左前 / 右前)
  let lastColor = '';       // 上一个平台颜色(避免连续重复)

  let piece = { x: 0, y: 0, z: PH, rot: 0, sx: 1, sy: 1, look: 0 };
  let power = 0;            // 蓄力力度 0~1
  let chargeT = 0;          // 蓄力已持续时间
  let powerBarA = 0;        // 力度条透明度(淡入淡出)
  let flight = null;        // 飞行参数 {fx,fy,tx,ty,T,t,screenVx}
  let fall = null;          // 坠落参数 {vx,vy,vz,rotV}
  let landedT = 0;          // 落地缓冲计时
  let effects = [];         // 落地特效(白圈 / 尘土)
  let floaters = [];        // 漂浮得分文字
  let cam = { x: 0, y: 0 }; // 相机(等轴测投影后的目标点)
  let time = 0;             // 全局时间(引导动画等)
  let viewScale = 1;        // 画布缩放(含 DPR)

  /* ══════════════ 坐标变换 ══════════════ */
  // 逻辑坐标 → 屏幕坐标:等轴测投影 + 相机偏移 + 画布锚点,z(高度)向上为正
  function w2s(x, y, z) {
    return {
      x: (x - y) * ISO_X - cam.x + W / 2,
      y: (x + y) * ISO_Y - cam.y + H * 0.62 - (z || 0)
    };
  }
  // 两平台中点的等轴测投影(相机目标:保证当前与下一平台同框)
  function midScreen(a, b) {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    return { x: (mx - my) * ISO_X, y: (mx + my) * ISO_Y };
  }

  /* ══════════════ 平台链生成 ══════════════ */
  function makePlatform(x, y, r) {
    let c = PALETTE[(Math.random() * PALETTE.length) | 0];
    let guard = 0;
    while (c === lastColor && guard++ < 8) c = PALETTE[(Math.random() * PALETTE.length) | 0];
    lastColor = c;
    return { x: x, y: y, r: r, color: c, press: 0 };
  }

  // 平台半径:34~52 随分数缓慢收缩,下限 26
  function nextRadius() {
    const shrink = Math.min(10, score * 0.25);
    const lo = Math.max(26, 34 - shrink);
    const hi = Math.max(lo + 4, 52 - shrink);
    return rand(lo, hi);
  }

  // 生成下一平台:方向轴在"左前(−x)/ 右前(−y)"间交替,叠加法向偏移;与已有平台保持不重叠
  function spawnNext(firstGap) {
    sideFlip = !sideFlip;
    const ax = sideFlip ? -1 : 0;   // (−1,0) → 屏幕左前
    const ay = sideFlip ? 0 : -1;   // (0,−1) → 屏幕右前
    const nx0 = -ay, ny0 = ax;      // 单位法向
    let plat = null;
    for (let i = 0; i < 24 && !plat; i++) {
      const d = firstGap ? rand(125, 170) : rand(GEN_MIN, GEN_MAX); // 首跳距离更友好
      const off = rand(-GEN_OFF, GEN_OFF);
      const x = current.x + ax * d + nx0 * off;
      const y = current.y + ay * d + ny0 * off;
      const r = nextRadius();
      let ok = true;
      for (let j = 0; j < platforms.length; j++) {
        const p = platforms[j];
        if (Math.hypot(p.x - x, p.y - y) < p.r + r + 16) { ok = false; break; }
      }
      if (ok) plat = makePlatform(x, y, r);
    }
    if (!plat) plat = makePlatform(current.x + ax * GEN_MIN, current.y + ay * GEN_MIN, nextRadius()); // 兜底
    platforms.push(plat);
    next = plat;
  }

  function resetGame() {
    score = 0;
    combo = 0;
    prevBest = best;
    sideFlip = false;
    lastColor = '';
    platforms = [];
    current = makePlatform(0, 0, 54);   // 首个平台:大而居中
    platforms.push(current);
    spawnNext(true);
    landedOn = current;
    piece = { x: 0, y: 0, z: PH, rot: 0, sx: 1, sy: 1, look: 0 };
    power = 0;
    chargeT = 0;
    flight = null;
    fall = null;
    effects = [];
    floaters = [];
    const m = midScreen(current, next);
    cam.x = m.x;
    cam.y = m.y;                        // 相机直接对准开局场景
    state = 'ready';
  }

  /* ══════════════ 输入 ══════════════ */
  function overlayVisible() {
    return !ui.start.classList.contains('hidden') || !ui.over.classList.contains('hidden');
  }

  function pressStart() {
    Sfx.ensure();                        // 首次交互创建 AudioContext
    if (state !== 'ready' || overlayVisible()) return;
    state = 'charging';
    chargeT = 0;
    power = 0;
    Sfx.chargeStart();
  }

  function pressEnd() {
    if (state !== 'charging') return;
    Sfx.chargeStop();
    launch();
  }

  // 起跳:力度 → 距离/飞行时间的比例映射;方向 = 棋子站位指向下一平台中心(逻辑坐标系单位向量)
  function launch() {
    const p = power;
    const dist = MIN_JUMP + p * (MAX_JUMP - MIN_JUMP); // 位移 90~320
    const T = MIN_T + p * (MAX_T - MIN_T);             // 时间 0.35~0.85s
    let dx = next.x - piece.x, dy = next.y - piece.y;
    const L = Math.hypot(dx, dy) || 1;
    dx /= L; dy /= L;
    const screenVx = ((dx - dy) * ISO_X) / T;          // 屏幕水平速度(用于空中倾斜/眼神)
    flight = {
      fx: piece.x, fy: piece.y,
      tx: piece.x + dx * dist, ty: piece.y + dy * dist,
      T: T, t: 0,
      screenVx: screenVx
    };
    piece.look = screenVx > 40 ? 1.2 : (screenVx < -40 ? -1.2 : 0);
    piece.rot = 0;
    state = 'flying';
    Sfx.jump();
  }

  /* ══════════════ 落地判定(逻辑坐标系) ══════════════ */
  // 落点 = 棋子底中心;到平台中心的距离决定 完美 / 普通 / 坠落
  function resolveLanding() {
    const lx = flight.tx, ly = flight.ty;
    piece.x = lx;
    piece.y = ly;
    const dNext = Math.hypot(lx - next.x, ly - next.y);
    const dCur = Math.hypot(lx - current.x, ly - current.y);

    let target = null;
    let perfect = false;
    if (dNext <= next.r) {
      target = next;
      perfect = dNext < next.r * PERFECT_RATIO;   // 距中心 < 半径×0.12 → 完美
    } else if (dCur <= current.r) {
      target = current;                            // 极限几何下可能落回原平台
    }
    if (!target) { startFall(); return; }

    piece.z = PH;
    piece.look = 0;
    if (target === next && perfect) {
      combo++;
      const gain = combo * 2;                      // 连击得分 2,4,6…
      score += gain;
      addFloater(lx, ly, '+' + gain, '#ff8f3f', 20);
      addRing(lx, ly);
      Sfx.perfect(combo);
    } else {
      combo = 0;                                   // 普通落地,连击清零
      score += 1;
      addFloater(lx, ly, '+1', '#7b88a8', 16);
      Sfx.land();
    }
    if (score > best) best = score;                // 最高分实时跟进(结束时持久化)
    addDust(lx, ly);
    landedOn = target;
    landedT = 0;
    state = 'landed';
  }

  function advance() {
    if (landedOn === next) {
      // 清理身后过远的平台(等轴测深度 = x+y,链式前进方向上该值递减)
      const depth = current.x + current.y;
      platforms = platforms.filter(function (pl) { return pl.x + pl.y >= depth - 560; });
      current = next;
      spawnNext(false);
    }
    state = 'ready';
  }

  /* ══════════════ 坠落与结束 ══════════════ */
  function startFall() {
    state = 'fallen';
    const dirx = flight.tx - flight.fx, diry = flight.ty - flight.fy;
    const L = Math.hypot(dirx, diry) || 1;
    fall = {
      vx: (dirx / L) * 90,
      vy: (diry / L) * 90,
      vz: -40,
      rotV: (flight.screenVx >= 0 ? 1 : -1) * 3.2
    };
    Sfx.fall();
  }

  function finishGameOver() {
    state = 'over';
    Sfx.chargeStop();
    const isNew = score > prevBest && score > 0;
    if (score > best) best = score;
    saveBest(best);
    ui.finalScore.textContent = String(score);
    ui.bestOver.textContent = String(best);
    ui.recordTag.classList.toggle('hidden', !isNew);
    ui.over.classList.remove('hidden');
  }

  /* ══════════════ 特效 ══════════════ */
  function addRing(x, y) { effects.push({ type: 'ring', x: x, y: y, life: 0, dur: 0.55 }); }
  function addDust(x, y) {
    for (let i = 0; i < 7; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(24, 70);
      effects.push({ type: 'dust', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, dur: rand(0.35, 0.55) });
    }
  }
  function addFloater(x, y, text, color, size) {
    floaters.push({ x: x, y: y, text: text, color: color, size: size, life: 0 });
  }

  /* ══════════════ 更新(每帧,dt 已限幅) ══════════════ */
  function update(dt) {
    time += dt;

    // 相机平滑跟随:lerp 0.08/帧(按 60fps 折算成帧率无关的指数平滑)
    const m = midScreen(current, next);
    const k = 1 - Math.pow(0.92, dt * 60);
    cam.x += (m.x - cam.x) * k;
    cam.y += (m.y - cam.y) * k;

    // 平台按压:蓄力时当前平台下压,松开后回弹
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      const target = (p === current && state === 'charging') ? power * 6 : 0;
      p.press += (target - p.press) * Math.min(1, dt * 18);
    }

    // 棋子形变默认回弹
    piece.sx += (1 - piece.sx) * Math.min(1, dt * 12);
    piece.sy += (1 - piece.sy) * Math.min(1, dt * 12);
    piece.rot += (0 - piece.rot) * Math.min(1, dt * 10);

    // 力度条淡入淡出
    powerBarA += ((state === 'charging' ? 1 : 0) - powerBarA) * Math.min(1, dt * 10);

    if (state === 'charging') {
      // 蓄力:0→1 约 1.2s,按住维持满值
      chargeT += dt;
      power = Math.min(1, chargeT / CHARGE_TIME);
      piece.sy = 1 - 0.32 * power;                 // Q 弹压缩
      piece.sx = 1 + 0.2 * power;
      piece.z = PH - current.press;                // 跟随平台下压
      Sfx.chargeUpdate(power);

    } else if (state === 'flying' && flight) {
      flight.t += dt;
      const u = Math.min(1, flight.t / flight.T);
      piece.x = lerp(flight.fx, flight.tx, u);     // 水平方向匀速插值
      piece.y = lerp(flight.fy, flight.ty, u);
      piece.z = PH + APEX * 4 * u * (1 - u);       // 抛物线,顶高 120px
      const s = Math.abs(1 - 2 * u);               // 垂直速度越大越拉伸
      piece.sy = 1 + 0.26 * s;
      piece.sx = 1 - 0.12 * s;
      piece.rot = clamp(flight.screenVx / 1400, -0.3, 0.3);  // 空中前倾
      if (flight.t >= flight.T) resolveLanding();

    } else if (state === 'landed') {
      landedT += dt;
      const e = 0.3 * Math.exp(-10 * landedT) * Math.cos(18 * landedT);
      piece.sy = 1 - e;                            // 落地 Q 弹(阻尼弹簧)
      piece.sx = 1 + 0.7 * e;
      piece.z = PH - landedOn.press;
      if (landedT >= 0.28) advance();

    } else if (state === 'fallen' && fall) {
      fall.vz -= 2300 * dt;                        // 重力
      piece.z += fall.vz * dt;
      piece.x += fall.vx * dt;
      piece.y += fall.vy * dt;
      fall.vx *= Math.max(0, 1 - 2 * dt);          // 空气阻尼
      fall.vy *= Math.max(0, 1 - 2 * dt);
      piece.rot += fall.rotV * dt;                 // 翻滚倒下
      if (piece.z < -300) finishGameOver();

    } else {
      // ready / over:站立在当前平台上,跟随按压回弹
      piece.z = PH - current.press;
    }

    // 特效寿命
    for (let i = 0; i < effects.length; i++) effects[i].life += dt;
    effects = effects.filter(function (e) { return e.life < e.dur; });
    for (let i = 0; i < floaters.length; i++) floaters[i].life += dt;
    floaters = floaters.filter(function (f) { return f.life < 1; });
  }

  /* ══════════════ 绘制 ══════════════ */
  // 圆角矩形路径(兼容无 roundRect 的环境)
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // 背景:柔和渐变,色相随分数缓慢变化;远景光斑带视差
  function drawBg() {
    const hue = (205 + score * 5) % 360;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'hsl(' + hue + ', 62%, 90%)');
    g.addColorStop(1, 'hsl(' + ((hue + 36) % 360) + ', 58%, 80%)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) {
      const px = mod(i * 173.3 - cam.x * 0.25, W + 240) - 120;
      const py = mod(i * 331.7 - cam.y * 0.25, H + 240) - 120;
      const r = 18 + (i * 37) % 42;
      ctx.fillStyle = 'hsla(' + ((hue + 40 + i * 25) % 360) + ', 70%, 82%, 0.16)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 平台:伪等轴测立方体(顶面浅色椭圆 + 左右暗色渐变侧面 + 靶心圆点)
  function drawPlatform(p) {
    const base = w2s(p.x, p.y, 0);
    const rx = p.r * 1.216, ry = p.r * 0.608;  // 逻辑圆经 2:1 投影后的屏幕椭圆半径
    const topZ = PH - p.press;
    const cyT = base.y - topZ;                 // 顶面椭圆中心 y
    const h = topZ;                            // 可见侧面高度(随按压压缩)

    // 地面柔和投影
    ctx.fillStyle = 'rgba(60, 60, 100, 0.10)';
    ctx.beginPath();
    ctx.ellipse(base.x + 4, base.y + 5, rx * 1.04, ry * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // 左侧面(暗色渐变,光源在右上)
    let g = ctx.createLinearGradient(base.x - rx, 0, base.x, 0);
    g.addColorStop(0, shade(p.color, -0.46));
    g.addColorStop(1, shade(p.color, -0.3));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(base.x - rx, cyT);
    ctx.ellipse(base.x, cyT, rx, ry, 0, Math.PI, Math.PI / 2, true);        // 顶面下半弧:左→底
    ctx.lineTo(base.x, cyT + ry + h);
    ctx.ellipse(base.x, cyT + h, rx, ry, 0, Math.PI / 2, Math.PI, false);   // 底椭圆:底→左
    ctx.closePath();
    ctx.fill();

    // 右侧面(稍亮)
    g = ctx.createLinearGradient(base.x, 0, base.x + rx, 0);
    g.addColorStop(0, shade(p.color, -0.18));
    g.addColorStop(1, shade(p.color, -0.34));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(base.x, cyT + ry);
    ctx.ellipse(base.x, cyT, rx, ry, 0, Math.PI / 2, 0, true);              // 顶面下半弧:底→右
    ctx.lineTo(base.x + rx, cyT + h);
    ctx.ellipse(base.x, cyT + h, rx, ry, 0, 0, Math.PI / 2, false);         // 底椭圆:右→底
    ctx.closePath();
    ctx.fill();

    // 顶面(浅色)
    g = ctx.createLinearGradient(0, cyT - ry, 0, cyT + ry);
    g.addColorStop(0, shade(p.color, 0.38));
    g.addColorStop(1, shade(p.color, 0.05));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(base.x, cyT, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 靶心小圆点
    ctx.fillStyle = shade(p.color, -0.38);
    ctx.beginPath();
    ctx.arc(base.x, cyT, Math.max(2.6, p.r * 0.09), 0, Math.PI * 2);
    ctx.fill();

    // 下一目标平台:靶心外一圈呼吸提示
    if (p === next) {
      const pr = p.r * (0.42 + 0.05 * Math.sin(time * 4));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(base.x, cyT, pr * 1.216, pr * 0.608, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 棋子:细圆柱身 + 球头(渐变 + 投影),底部为原点便于压缩/拉伸/旋转
  function drawPiece() {
    const BR = 7.2, BH = 30, HR = 10.5;

    // 支撑面:棋子正下方平台顶(否则地面),用于投影
    let supZ = 0;
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (Math.hypot(piece.x - p.x, piece.y - p.y) <= p.r) { supZ = PH - p.press; break; }
    }
    const height = piece.z - supZ;

    // 投影(越高越小越淡;坠入地下后不画)
    if (height > -8) {
      const sh = w2s(piece.x, piece.y, supZ);
      const sc = 1 / (1 + Math.max(0, height) / 170);
      ctx.fillStyle = 'rgba(50, 55, 90, ' + (0.22 * sc).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y + 2, BR * 1.7 * sc, BR * 0.9 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const b = w2s(piece.x, piece.y, piece.z);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(piece.rot);
    ctx.scale(piece.sx, piece.sy);

    // 细圆柱身:横向三段渐变模拟受光
    let g = ctx.createLinearGradient(-BR, 0, BR, 0);
    g.addColorStop(0, '#c3cfdd');
    g.addColorStop(0.45, '#ffffff');
    g.addColorStop(1, '#aebccf');
    ctx.fillStyle = g;
    rr(-BR, -BH, BR * 2, BH, BR);
    ctx.fill();
    // 身体顶面
    ctx.fillStyle = '#f4f8fc';
    ctx.beginPath();
    ctx.ellipse(0, -BH, BR, BR * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    // 脚底暗面
    ctx.fillStyle = 'rgba(140, 152, 175, 0.8)';
    ctx.beginPath();
    ctx.ellipse(0, 0, BR, BR * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 球头:径向渐变 + 高光
    const hy = -BH - HR * 0.85;
    g = ctx.createRadialGradient(-HR * 0.35, hy - HR * 0.4, HR * 0.15, 0, hy, HR);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#bfe0ff');
    g.addColorStop(1, '#5f9ee0');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, hy, HR, 0, Math.PI * 2);
    ctx.fill();

    // 眼睛(朝跳跃方向)
    ctx.fillStyle = '#3a4a66';
    ctx.beginPath();
    ctx.arc(-2.6 + piece.look, hy - 1, 1.3, 0, Math.PI * 2);
    ctx.arc(2.6 + piece.look, hy - 1, 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawEffects() {
    for (let i = 0; i < effects.length; i++) {
      const e = effects[i];
      const k = e.life / e.dur;
      if (e.type === 'ring') {
        // 完美落地:白色椭圆扩散圈(等轴测)
        const s = w2s(e.x, e.y, PH);
        const r = 10 + k * 52;
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + ((1 - k) * 0.9).toFixed(3) + ')';
        ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, r * 1.216, r * 0.608, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // 尘土
        const s = w2s(e.x + e.vx * e.life, e.y + e.vy * e.life, PH);
        ctx.fillStyle = 'rgba(255, 255, 255, ' + ((1 - k) * 0.8).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.6 * (1 - k) + 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawFloaters() {
    ctx.textAlign = 'center';
    for (let i = 0; i < floaters.length; i++) {
      const f = floaters[i];
      const s = w2s(f.x, f.y, PH + 46 + f.life * 55);
      ctx.globalAlpha = Math.max(0, 1 - f.life * f.life);
      ctx.font = '700 ' + f.size + 'px ' + FONT;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, s.x, s.y);
    }
    ctx.globalAlpha = 1;
  }

  // 开局引导:"按住蓄力,松开起跳"(带浮动与指向箭头)
  function drawGuide() {
    if (!(state === 'ready' && score === 0)) return;
    const s = w2s(piece.x, piece.y, PH);
    const bob = Math.sin(time * 3) * 5;
    const y = Math.min(s.y - 150, 430) + bob;
    const text = '按住蓄力,松开起跳';
    ctx.font = '700 15px ' + FONT;
    const tw = ctx.measureText(text).width;
    rr(W / 2 - tw / 2 - 14, y - 21, tw + 28, 30, 15);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();
    ctx.fillStyle = '#54627f';
    ctx.textAlign = 'center';
    ctx.fillText(text, W / 2, y);
    const ax = clamp(s.x, W / 2 - 60, W / 2 + 60);
    ctx.beginPath();
    ctx.moveTo(ax - 6, y + 13);
    ctx.lineTo(ax + 6, y + 13);
    ctx.lineTo(ax, y + 23);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();
  }

  // 顶部 HUD:大字分数 + 连击 + 最高分 + 力度条
  function drawHUD() {
    ctx.textAlign = 'center';
    ctx.font = '800 46px ' + FONT;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText(String(score), W / 2 + 1.5, 64.5);
    ctx.fillStyle = '#4c5a7d';
    ctx.fillText(String(score), W / 2, 63);
    if (combo >= 2) {
      ctx.font = '700 15px ' + FONT;
      ctx.fillStyle = '#ff7eab';
      ctx.fillText('连击 ×' + combo, W / 2, 86);
    }
    ctx.textAlign = 'left';
    ctx.font = '600 12px ' + FONT;
    ctx.fillStyle = 'rgba(76, 90, 125, 0.55)';
    ctx.fillText('最高 ' + best, 12, 24);

    // 力度条
    if (powerBarA > 0.01) {
      const bw = 190, bh = 13, bx = (W - bw) / 2, by = 104;
      ctx.globalAlpha = powerBarA;
      rr(bx, by, bw, bh, bh / 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fill();
      if (power > 0.02) {
        const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        g.addColorStop(0, '#67d38a');
        g.addColorStop(0.6, '#ffd166');
        g.addColorStop(1, '#ff6b6b');
        ctx.fillStyle = g;
        rr(bx + 2, by + 2, Math.max(bh - 4, (bw - 4) * power), bh - 4, (bh - 4) / 2);
        ctx.fill();
      }
      if (power >= 1) {
        ctx.font = '700 12px ' + FONT;
        ctx.fillStyle = 'rgba(255, 110, 110, ' + (0.6 + 0.4 * Math.sin(time * 10)).toFixed(3) + ')';
        ctx.textAlign = 'center';
        ctx.fillText('满力!', W / 2, by + bh + 15);
      }
      ctx.globalAlpha = 1;
    }
  }

  function draw() {
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    drawBg();
    // 等轴测深度排序:x+y 越大越靠近镜头,越后绘制
    const sorted = platforms.slice().sort(function (a, b) { return (a.x + a.y) - (b.x + b.y); });
    for (let i = 0; i < sorted.length; i++) drawPlatform(sorted[i]);
    drawPiece();
    drawEffects();
    drawFloaters();
    drawGuide();
    drawHUD();
  }

  /* ══════════════ 主循环(rAF + delta time,dt 上限 50ms) ══════════════ */
  let last = performance.now();
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05;   // dt 上限 50ms
    if (dt < 0) dt = 0;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  /* ══════════════ 自适应缩放(容器适配 + DPR) ══════════════ */
  function resize() {
    const rect = stage.getBoundingClientRect();
    const scale = Math.min(rect.width / W, rect.height / H) || 1;
    const cssW = Math.max(1, Math.floor(W * scale));
    const cssH = Math.max(1, Math.floor(H * scale));
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    viewScale = canvas.width / W;   // 绘制时统一按逻辑分辨率 420×640 换算
  }

  /* ══════════════ 事件绑定 ══════════════ */
  function startRun() {
    Sfx.ensure();
    Sfx.chargeStop();
    ui.start.classList.add('hidden');
    ui.over.classList.add('hidden');
    resetGame();
  }

  ui.btnStart.addEventListener('click', startRun);
  ui.btnRetry.addEventListener('click', startRun);

  ui.mute.addEventListener('click', function () {
    Sfx.ensure();
    muted = !muted;
    if (Sfx.master) Sfx.master.gain.value = muted ? 0 : 0.5;
    ui.mute.classList.toggle('muted', muted);
    saveMuted(muted);
  });

  canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); pressStart(); });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('pointerup', pressEnd);
  window.addEventListener('pointercancel', pressEnd);
  window.addEventListener('blur', pressEnd);
  window.addEventListener('resize', resize);

  window.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' && e.code !== 'ArrowUp' && e.code !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    Sfx.ensure();
    // 面板可见:空格/回车直接开局或重开
    if (overlayVisible()) { startRun(); return; }
    if (e.code === 'Enter') return;
    pressStart();
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      pressEnd();
    }
  });

  /* ══════════════ 启动 ══════════════ */
  ui.bestStart.textContent = String(best);
  ui.mute.classList.toggle('muted', muted);
  resize();
  resetGame();
  requestAnimationFrame(frame);
})();
