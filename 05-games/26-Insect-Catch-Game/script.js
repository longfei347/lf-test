/*
 * 捕虫大作战(重制版)
 * 原版问题:拍一只虫就多生两只,虫子无限增多、没有目标也没有结束,纯属"整人"玩笑
 * 重制玩法:
 *  - 限时 60 秒得分挑战:虫子会飞会逃走,场上数量有上限,不再无限增殖
 *  - 分值:🪰苍蝇+1 🦟蚊子+2 🕷️蜘蛛+3 🪳蟑螂+5;🐝蜜蜂是陷阱,拍到扣 5 分
 *  - 连击:2 秒内连续捕捉累积连击,连击≥3 时每次额外 +连击数 分;点空地断连击
 *  - ✨金虫 +10 分并加时 2 秒,存活约 1.8 秒
 *  - 三档难度影响虫速/刷新速度/存活时间/蜜蜂比例,各难度最高分分别记录
 *  - WebAudio 音效(可静音),结算展示最高连击/捕获数/命中率
 */
const GAME_SECONDS = 60;
const COMBO_WINDOW = 2000;   // 连击判定窗口(ms)

const INSECT_TYPES = {
  fly:      { emoji: '🪰', size: 54, value: 1,  speed: [55, 95],   weight: 38 },
  mosquito: { emoji: '🦟', size: 42, value: 2,  speed: [95, 145],  weight: 26 },
  spider:   { emoji: '🕷️', size: 56, value: 3,  speed: [35, 60],   weight: 16 },
  roach:    { emoji: '🪳', size: 56, value: 5,  speed: [135, 195], weight: 10, horizontal: true },
  bee:      { emoji: '🐝', size: 46, value: -5, speed: [70, 110] },
};

const DIFFS = {
  easy:   { label: '简单', spawnMs: 1100, life: [3800, 5200], maxOnScreen: 7,  beeRatio: 0.08, goldenRatio: 0.06 },
  medium: { label: '中等', spawnMs: 850,  life: [3000, 4200], maxOnScreen: 9,  beeRatio: 0.14, goldenRatio: 0.05 },
  hard:   { label: '困难', spawnMs: 620,  life: [2400, 3400], maxOnScreen: 11, beeRatio: 0.20, goldenRatio: 0.04 },
};

const screens = document.querySelectorAll('.screen');
const startBtn = document.getElementById('start-btn');
const diffList = document.getElementById('diffList');
const gameContainer = document.getElementById('game-container');
const timeEl = document.getElementById('time');
const timeBox = document.getElementById('timeBox');
const scoreEl = document.getElementById('score');
const comboEl = document.getElementById('combo');
const bestEl = document.getElementById('best');
const muteBtn = document.getElementById('muteBtn');
const helpToggle = document.getElementById('helpToggle');
const helpBody = document.getElementById('helpBody');
const endOverlay = document.getElementById('endOverlay');
const endTitle = document.getElementById('endTitle');
const endScore = document.getElementById('endScore');
const newRecord = document.getElementById('newRecord');
const statMaxCombo = document.getElementById('statMaxCombo');
const statCaught = document.getElementById('statCaught');
const statAcc = document.getElementById('statAcc');
const againBtn = document.getElementById('againBtn');
const changeDiffBtn = document.getElementById('changeDiffBtn');
const flashEl = document.getElementById('flash');

let diff = localStorage.getItem('lf.insect.diff');
if (!DIFFS[diff]) diff = 'easy';
let muted = localStorage.getItem('lf.insect.muted') === '1';

let running = false;
let secondsLeft = GAME_SECONDS;
let score = 0, combo = 0, maxCombo = 0, lastCatchAt = 0;
let caughtCount = 0, totalClicks = 0;
let spawnTimer = null, clockTimer = null, rafId = null, lastTs = 0;
const insects = new Set();

const rand = (min, max) => min + Math.random() * (max - min);

/* ---------------- 音效(WebAudio 合成,无外部资源) ---------------- */
let audioCtx = null;
function sound(kind) {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) { return; }
  const t = audioCtx.currentTime;
  const play = (freq, start, dur, type = 'square', vol = 0.1) => {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t + start);
    g.gain.exponentialRampToValueAtTime(0.001, t + start + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t + start);
    o.stop(t + start + dur);
  };
  if (kind === 'catch') play(500 + Math.min(combo, 10) * 60, 0, 0.09);
  else if (kind === 'bee') { play(180, 0, 0.18, 'sawtooth', 0.12); play(140, 0.09, 0.18, 'sawtooth', 0.12); }
  else if (kind === 'gold') { play(660, 0, 0.08); play(880, 0.07, 0.08); play(1320, 0.14, 0.12); }
  else if (kind === 'end') { play(440, 0, 0.15); play(330, 0.15, 0.15); play(220, 0.3, 0.25); }
  else if (kind === 'start') play(520, 0, 0.1, 'triangle');
}

/* ---------------- HUD ---------------- */
function renderBest() {
  const v = localStorage.getItem('lf.insect.best.' + diff);
  bestEl.textContent = v ? v : '--';
}

function renderTime() {
  timeEl.textContent = secondsLeft;
  timeBox.classList.toggle('urgent', running && secondsLeft <= 10);
}

function updateHUD() {
  scoreEl.textContent = score;
  comboEl.textContent = '连击 ×' + combo;
  comboEl.classList.toggle('on', combo >= 3);
}

/* ---------------- 加分飘字 ---------------- */
function popup(x, y, text, kind) {
  const p = document.createElement('div');
  p.className = 'pop ' + kind;
  p.textContent = text;
  p.style.left = x + 'px';
  p.style.top = y + 'px';
  gameContainer.appendChild(p);
  setTimeout(() => p.remove(), 850);
}

/* ---------------- 生成与运动 ---------------- */
function pickType() {
  const d = DIFFS[diff];
  const r = Math.random();
  if (r < d.goldenRatio) return 'golden';
  if (r < d.goldenRatio + d.beeRatio) return 'bee';
  // 其余按权重选(蜜蜂不参与加权,数量只由 beeRatio 控制)
  const pool = Object.entries(INSECT_TYPES).filter(([k]) => k !== 'bee');
  const total = pool.reduce((s, [, v]) => s + v.weight, 0);
  let t = Math.random() * total;
  for (const [k, v] of pool) {
    t -= v.weight;
    if (t <= 0) return k;
  }
  return 'fly';
}

function spawnInsect() {
  if (!running || insects.size >= DIFFS[diff].maxOnScreen) return;
  const type = pickType();
  const isGolden = type === 'golden';
  const base = isGolden ? INSECT_TYPES.fly : INSECT_TYPES[type];
  const el = document.createElement('div');
  el.className = 'insect' + (type === 'bee' ? ' bee' : '') + (isGolden ? ' golden' : '');
  const x = rand(60, window.innerWidth - 60);
  const y = rand(115, window.innerHeight - 60);
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  el.style.fontSize = base.size + 'px';
  const speed = rand(base.speed[0], base.speed[1]);
  let ang;
  if (base.horizontal) ang = Math.random() < 0.5 ? 0 : Math.PI;   // 蟑螂横冲直撞
  else ang = Math.random() * Math.PI * 2;
  const vx = Math.cos(ang) * speed;
  const vy = Math.sin(ang) * speed * (base.horizontal ? 0.15 : 1);
  el.innerHTML = '<span class="wob"><span class="emo">' + base.emoji + '</span></span>';
  const ins = {
    el, x, y, vx, vy, type, golden: isGolden, value: base.value,
    born: performance.now(),
    life: isGolden ? 1800 : rand(DIFFS[diff].life[0], DIFFS[diff].life[1]),
    turnAt: performance.now() + rand(400, 1200),
    horizontal: !!base.horizontal,
  };
  el.addEventListener('click', e => { e.stopPropagation(); catchIt(ins); });
  insects.add(ins);
  gameContainer.appendChild(el);
}

function escapeInsect(ins) {
  insects.delete(ins);
  ins.el.classList.add('escape');
  setTimeout(() => ins.el.remove(), 450);
}

function loop(ts) {
  if (!running) return;
  const dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;
  const w = window.innerWidth, h = window.innerHeight;
  for (const ins of [...insects]) {
    if (ts - ins.born > ins.life) { escapeInsect(ins); continue; }
    if (!ins.horizontal && ts > ins.turnAt) {   // 随机转向
      const ang = Math.random() * Math.PI * 2;
      const sp = Math.hypot(ins.vx, ins.vy);
      ins.vx = Math.cos(ang) * sp;
      ins.vy = Math.sin(ang) * sp;
      ins.turnAt = ts + rand(400, 1200);
    }
    ins.x += ins.vx * dt;
    ins.y += ins.vy * dt;
    if (ins.x < 50) { ins.x = 50; ins.vx = Math.abs(ins.vx); }
    if (ins.x > w - 50) { ins.x = w - 50; ins.vx = -Math.abs(ins.vx); }
    if (ins.y < 115) { ins.y = 115; ins.vy = Math.abs(ins.vy); }
    if (ins.y > h - 50) { ins.y = h - 50; ins.vy = -Math.abs(ins.vy); }
    ins.el.style.left = ins.x + 'px';
    ins.el.style.top = ins.y + 'px';
    const emo = ins.el.querySelector('.emo');
    if (emo) emo.style.transform = ins.vx > 0 ? 'scaleX(-1)' : '';
  }
  rafId = requestAnimationFrame(loop);
}

/* ---------------- 捕捉 ---------------- */
function catchIt(ins) {
  if (!running || ins.el.classList.contains('caught')) return;
  totalClicks++;
  const now = performance.now();
  if (ins.type === 'bee') {
    score = Math.max(0, score - 5);
    combo = 0;
    popup(ins.x, ins.y, '-5 🐝', 'minus');
    flashEl.classList.remove('on');
    void flashEl.offsetWidth;   // 重触发动画
    flashEl.classList.add('on');
    sound('bee');
  } else {
    caughtCount++;
    combo = (now - lastCatchAt < COMBO_WINDOW) ? combo + 1 : 1;
    lastCatchAt = now;
    maxCombo = Math.max(maxCombo, combo);
    let gain = ins.golden ? 10 : ins.value;
    if (combo >= 3) gain += combo;   // 连击奖励
    score += gain;
    if (ins.golden) {
      secondsLeft = Math.min(99, secondsLeft + 2);
      renderTime();
      popup(ins.x, ins.y, '✨+' + gain + ' 加时2s', 'gold');
      sound('gold');
    } else {
      popup(ins.x, ins.y, '+' + gain, 'plus');
      sound('catch');
    }
  }
  updateHUD();
  ins.el.classList.add('caught');
  insects.delete(ins);
  setTimeout(() => ins.el.remove(), 350);
}

/* 点空地:中断连击(不扣分) */
gameContainer.addEventListener('click', e => {
  if (!running) return;
  totalClicks++;
  if (combo >= 3) popup(e.clientX, e.clientY, '连击中断', 'break');
  combo = 0;
  updateHUD();
});

/* ---------------- 一局流程 ---------------- */
function startGame(d) {
  diff = d;
  localStorage.setItem('lf.insect.diff', diff);
  clearInterval(spawnTimer);
  clearInterval(clockTimer);
  cancelAnimationFrame(rafId);
  insects.forEach(ins => ins.el.remove());
  insects.clear();
  gameContainer.querySelectorAll('.pop').forEach(p => p.remove());
  score = 0; combo = 0; maxCombo = 0; lastCatchAt = 0;
  caughtCount = 0; totalClicks = 0;
  secondsLeft = GAME_SECONDS;
  running = true;
  renderTime();
  updateHUD();
  renderBest();
  endOverlay.classList.remove('show');
  screens[1].classList.add('up');
  spawnTimer = setInterval(spawnInsect, DIFFS[diff].spawnMs);
  for (let i = 0; i < 3; i++) setTimeout(spawnInsect, 150 + i * 250);   // 开局先来几只
  clockTimer = setInterval(() => {
    secondsLeft--;
    renderTime();
    if (secondsLeft <= 0) endGame();
  }, 1000);
  lastTs = performance.now();
  rafId = requestAnimationFrame(loop);
  sound('start');
}

function endGame() {
  running = false;
  clearInterval(spawnTimer);
  clearInterval(clockTimer);
  cancelAnimationFrame(rafId);
  insects.forEach(ins => {
    ins.el.classList.add('escape');
    setTimeout(() => ins.el.remove(), 450);
  });
  insects.clear();
  sound('end');
  const best = Number(localStorage.getItem('lf.insect.best.' + diff) || 0);
  const isRecord = score > best;
  if (isRecord) localStorage.setItem('lf.insect.best.' + diff, String(score));
  endTitle.textContent = isRecord ? '🏆 新纪录!' : '时间到!';
  endScore.textContent = score;
  newRecord.classList.toggle('show', isRecord);
  statMaxCombo.textContent = maxCombo;
  statCaught.textContent = caughtCount;
  statAcc.textContent = totalClicks ? Math.round((caughtCount / totalClicks) * 100) + '%' : '--';
  endOverlay.classList.add('show');
  renderBest();
}

/* ---------------- 界面事件 ---------------- */
startBtn.addEventListener('click', () => screens[0].classList.add('up'));

diffList.addEventListener('click', e => {
  const btn = e.target.closest('.diff-btn');
  if (btn) startGame(btn.dataset.diff);
});

againBtn.addEventListener('click', e => {
  e.stopPropagation();
  startGame(diff);
});

changeDiffBtn.addEventListener('click', e => {
  e.stopPropagation();
  endOverlay.classList.remove('show');
  screens[1].classList.remove('up');   // 滑回难度选择屏
});

muteBtn.addEventListener('click', e => {
  e.stopPropagation();
  muted = !muted;
  localStorage.setItem('lf.insect.muted', muted ? '1' : '0');
  muteBtn.textContent = muted ? '🔇' : '🔊';
});

helpToggle.addEventListener('click', () => {
  const hide = helpBody.style.display !== 'none';
  helpBody.style.display = hide ? 'none' : '';
  helpToggle.textContent = hide ? '展开' : '收起';
});

muteBtn.textContent = muted ? '🔇' : '🔊';
renderBest();
