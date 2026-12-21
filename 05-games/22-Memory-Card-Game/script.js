/*
 * 翻牌记忆配对(增强版)
 * 原版问题:卡片写死在 HTML、无说明、无计时、无难度选择、无成绩记录
 * 增强:
 *  - 游戏说明面板(可收起/展开)
 *  - 三档难度:简单 4对(4×2) / 中等 6对(4×3) / 困难 8对(4×4),切换即重开一局
 *  - 翻开第一张牌开始计时,全部配对成功计时结束,用时越少成绩越好
 *  - 各难度最佳用时分别记录在 localStorage,破纪录时提示
 *  - 步数(每翻两张算一步)统计
 */
const DIFFS = {
  easy:   { pairs: 4, rows: 2, label: '简单' },
  medium: { pairs: 6, rows: 3, label: '中等' },
  hard:   { pairs: 8, rows: 4, label: '困难' },
};

const cardsBox = document.getElementById('cardsBox');
const timerEl = document.getElementById('timer');
const bestEl = document.getElementById('bestTime');
const movesEl = document.getElementById('moves');
const resultEl = document.getElementById('resultBox');
const restartBtn = document.getElementById('restartBtn');
const diffBox = document.getElementById('diffBox');
const helpToggle = document.getElementById('helpToggle');
const helpBody = document.getElementById('helpBody');

let diff = localStorage.getItem('lf.memory.diff');
if (!DIFFS[diff]) diff = 'easy';

let matched = 0;
let moves = 0;
let cardOne = null;
let cardTwo = null;
let disableDeck = false;
let started = false;
let startAt = 0;
let elapsed = 0;
let timerId = null;

function bestKey() {
  return 'lf.memory.best.' + diff;
}

function fmt(sec) {
  return sec.toFixed(1) + 's';
}

function renderBest() {
  const v = localStorage.getItem(bestKey());
  bestEl.textContent = v ? fmt(Number(v)) : '--';
}

function tick() {
  elapsed = (performance.now() - startAt) / 1000;
  timerEl.textContent = fmt(elapsed);
}

function startTimer() {
  startAt = performance.now();
  timerId = setInterval(tick, 100);
}

function stopTimer() {
  clearInterval(timerId);
  timerId = null;
  tick();
}

/* Fisher-Yates 洗牌,比 sort(random) 分布更均匀 */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDeck() {
  const { pairs, rows } = DIFFS[diff];
  cardsBox.dataset.rows = rows;   // CSS 按行数确定网格
  cardsBox.innerHTML = '';
  const nums = [];
  for (let i = 1; i <= pairs; i++) nums.push(i, i);
  shuffle(nums);
  nums.forEach(n => {
    const li = document.createElement('li');
    li.className = 'card';
    li.innerHTML =
      '<div class="view front-view"><img src="images/que_icon.svg" alt="icon"></div>' +
      '<div class="view back-view"><img src="images/img-' + n + '.png" alt="card-img"></div>';
    li.addEventListener('click', flipCard);
    cardsBox.appendChild(li);
  });
}

function resetGame() {
  matched = 0;
  moves = 0;
  cardOne = cardTwo = null;
  disableDeck = false;
  started = false;
  stopTimer();
  elapsed = 0;
  timerEl.textContent = '0.0s';
  movesEl.textContent = '0';
  resultEl.textContent = '';
  resultEl.classList.remove('new-record');
  buildDeck();
}

function flipCard(e) {
  const clickedCard = e.currentTarget;
  if (cardOne === clickedCard || disableDeck) return;
  clickedCard.classList.add('flip');
  if (!started) {           // 第一张牌翻开才开始计时,等待不算时间
    started = true;
    startTimer();
  }
  if (!cardOne) {
    cardOne = clickedCard;
    return;
  }
  cardTwo = clickedCard;
  disableDeck = true;
  moves++;
  movesEl.textContent = moves;
  matchCards(
    cardOne.querySelector('.back-view img').src,
    cardTwo.querySelector('.back-view img').src
  );
}

function matchCards(img1, img2) {
  if (img1 === img2) {
    matched++;
    cardOne.removeEventListener('click', flipCard);
    cardTwo.removeEventListener('click', flipCard);
    cardOne = cardTwo = null;
    disableDeck = false;
    if (matched === DIFFS[diff].pairs) finish();
    return;
  }
  setTimeout(() => {
    cardOne.classList.add('shake');
    cardTwo.classList.add('shake');
  }, 400);
  setTimeout(() => {
    cardOne.classList.remove('shake', 'flip');
    cardTwo.classList.remove('shake', 'flip');
    cardOne = cardTwo = null;
    disableDeck = false;
  }, 1200);
}

/* 全部配对成功:结算用时并更新该难度最佳纪录(用时最少为最佳) */
function finish() {
  stopTimer();
  const best = Number(localStorage.getItem(bestKey()) || Infinity);
  if (elapsed < best) {
    localStorage.setItem(bestKey(), elapsed.toFixed(1));
    resultEl.textContent = '全部配对成功!用时 ' + fmt(elapsed) + ',刷新最佳纪录!';
    resultEl.classList.add('new-record');
  } else {
    resultEl.textContent = '全部配对成功!用时 ' + fmt(elapsed) + ',最佳 ' + fmt(best);
  }
  renderBest();
}

diffBox.addEventListener('click', e => {
  const btn = e.target.closest('.diff-btn');
  if (!btn || btn.dataset.diff === diff) return;
  diff = btn.dataset.diff;
  localStorage.setItem('lf.memory.diff', diff);
  diffBox.querySelectorAll('.diff-btn').forEach(b =>
    b.classList.toggle('active', b === btn)
  );
  renderBest();
  resetGame();
});

restartBtn.addEventListener('click', resetGame);

helpToggle.addEventListener('click', () => {
  const hide = helpBody.style.display !== 'none';
  helpBody.style.display = hide ? 'none' : '';
  helpToggle.textContent = hide ? '展开' : '收起';
});

document.querySelectorAll('.diff-btn').forEach(b =>
  b.classList.toggle('active', b.dataset.diff === diff)
);
renderBest();
resetGame();
