/*
 * 知识问答(重制版)
 * 原版问题:仅 19 道写死的英文题、无说明、样式简陋、不能管理题目
 * 重制:
 *  - 内置 60 道中文题(科学/地理/历史/文学/体育/生活 各 10 题),每局随机抽题、选项乱序
 *  - 中文游戏说明;现代化卡片式界面,点击选项立即判分
 *  - 题库管理:添加/编辑/删除自定义题目(localStorage 持久化),支持导入/导出 JSON
 *  - 在线题库:Open Trivia DB(英文,免密钥),可选难度;断网或失败自动回落本地题库
 *  - 每个配置(来源+题数)的最佳成绩记录,破纪录提示
 */

/* ---------------- 内置题库(只读) ---------------- */
const DEFAULT_QUESTIONS = [
  // 科学
  { c: '科学', q: '水的化学式是什么?', options: ['H₂O', 'CO₂', 'O₂', 'H₂O₂'], a: 'H₂O' },
  { c: '科学', q: '太阳系中体积最大的行星是?', options: ['木星', '土星', '地球', '海王星'], a: '木星' },
  { c: '科学', q: '人体最大的器官是?', options: ['皮肤', '肝脏', '大脑', '肺'], a: '皮肤' },
  { c: '科学', q: '声音在哪种介质中传播最快?', options: ['固体', '液体', '气体', '真空'], a: '固体' },
  { c: '科学', q: '空气中含量最多的气体是?', options: ['氮气', '氧气', '二氧化碳', '稀有气体'], a: '氮气' },
  { c: '科学', q: '光在真空中的速度约为每秒多少公里?', options: ['30 万公里', '3 万公里', '300 万公里', '3000 公里'], a: '30 万公里' },
  { c: '科学', q: 'DNA 的中文全称是?', options: ['脱氧核糖核酸', '核糖核酸', '核苷酸', '氨基酸'], a: '脱氧核糖核酸' },
  { c: '科学', q: '金的元素符号是?', options: ['Au', 'Ag', 'Fe', 'Cu'], a: 'Au' },
  { c: '科学', q: '"一光年"是计量什么的单位?', options: ['距离', '时间', '速度', '亮度'], a: '距离' },
  { c: '科学', q: '人体血液呈红色,主要是因为含有?', options: ['血红蛋白', '白细胞', '血小板', '葡萄糖'], a: '血红蛋白' },
  // 地理
  { c: '地理', q: '世界最高的山峰是?', options: ['珠穆朗玛峰', '乞力马扎罗山', '勃朗峰', '富士山'], a: '珠穆朗玛峰' },
  { c: '地理', q: '世界上最长的河流是?', options: ['尼罗河', '亚马逊河', '长江', '密西西比河'], a: '尼罗河' },
  { c: '地理', q: '中国最长的河流是?', options: ['长江', '黄河', '珠江', '黑龙江'], a: '长江' },
  { c: '地理', q: '世界上面积最大的国家是?', options: ['俄罗斯', '加拿大', '中国', '美国'], a: '俄罗斯' },
  { c: '地理', q: '世界上面积最小的国家是?', options: ['梵蒂冈', '摩纳哥', '圣马力诺', '列支敦士登'], a: '梵蒂冈' },
  { c: '地理', q: '世界上最大的沙漠是?', options: ['撒哈拉沙漠', '戈壁沙漠', '卡拉哈里沙漠', '阿塔卡马沙漠'], a: '撒哈拉沙漠' },
  { c: '地理', q: '澳大利亚的首都是?', options: ['堪培拉', '悉尼', '墨尔本', '珀斯'], a: '堪培拉' },
  { c: '地理', q: '地球上最大的海洋是?', options: ['太平洋', '大西洋', '印度洋', '北冰洋'], a: '太平洋' },
  { c: '地理', q: '亚马逊雨林主要位于哪个国家?', options: ['巴西', '秘鲁', '哥伦比亚', '委内瑞拉'], a: '巴西' },
  { c: '地理', q: '死海位于哪个大洲?', options: ['亚洲', '非洲', '欧洲', '大洋洲'], a: '亚洲' },
  // 历史
  { c: '历史', q: '中国历史上第一个统一的封建王朝是?', options: ['秦朝', '汉朝', '周朝', '商朝'], a: '秦朝' },
  { c: '历史', q: '下列哪项不属于中国古代四大发明?', options: ['地动仪', '造纸术', '印刷术', '指南针'], a: '地动仪' },
  { c: '历史', q: '丝绸之路的起点是古代中国的哪座城市?', options: ['长安', '洛阳', '开封', '杭州'], a: '长安' },
  { c: '历史', q: '第二次世界大战结束于哪一年?', options: ['1945 年', '1939 年', '1941 年', '1950 年'], a: '1945 年' },
  { c: '历史', q: '明朝最初的都城是?', options: ['南京', '北京', '西安', '开封'], a: '南京' },
  { c: '历史', q: '郑和下西洋主要发生在哪位皇帝在位期间?', options: ['明成祖朱棣', '明太祖朱元璋', '嘉靖帝', '万历帝'], a: '明成祖朱棣' },
  { c: '历史', q: '法国大革命爆发于哪一年?', options: ['1789 年', '1776 年', '1848 年', '1804 年'], a: '1789 年' },
  { c: '历史', q: '哥伦布到达美洲大陆是在哪个世纪?', options: ['15 世纪', '14 世纪', '16 世纪', '13 世纪'], a: '15 世纪' },
  { c: '历史', q: '鸦片战争爆发于哪一年?', options: ['1840 年', '1856 年', '1894 年', '1911 年'], a: '1840 年' },
  { c: '历史', q: '修筑万里长城主要是为了抵御哪个方向的入侵?', options: ['北方', '南方', '东方', '西方'], a: '北方' },
  // 文学
  { c: '文学', q: '被称为"诗仙"的唐代诗人是?', options: ['李白', '杜甫', '白居易', '王维'], a: '李白' },
  { c: '文学', q: '《红楼梦》的作者是?', options: ['曹雪芹', '罗贯中', '施耐庵', '吴承恩'], a: '曹雪芹' },
  { c: '文学', q: '《西游记》的作者是?', options: ['吴承恩', '曹雪芹', '罗贯中', '蒲松龄'], a: '吴承恩' },
  { c: '文学', q: '《三国演义》的作者是?', options: ['罗贯中', '施耐庵', '吴承恩', '曹雪芹'], a: '罗贯中' },
  { c: '文学', q: '中国现代文学奠基人、《狂人日记》的作者是?', options: ['鲁迅', '茅盾', '巴金', '老舍'], a: '鲁迅' },
  { c: '文学', q: '《哈姆雷特》的作者是?', options: ['莎士比亚', '托尔斯泰', '雨果', '狄更斯'], a: '莎士比亚' },
  { c: '文学', q: '《百年孤独》的作者是?', options: ['马尔克斯', '海明威', '博尔赫斯', '聂鲁达'], a: '马尔克斯' },
  { c: '文学', q: '"床前明月光"的下一句是?', options: ['疑是地上霜', '低头思故乡', '举头望明月', '对影成三人'], a: '疑是地上霜' },
  { c: '文学', q: '童话作家安徒生来自哪个国家?', options: ['丹麦', '德国', '法国', '英国'], a: '丹麦' },
  { c: '文学', q: '《水浒传》中的"智多星"是谁?', options: ['吴用', '宋江', '林冲', '武松'], a: '吴用' },
  // 体育
  { c: '体育', q: '现代奥林匹克运动会的发源地是?', options: ['希腊', '意大利', '法国', '英国'], a: '希腊' },
  { c: '体育', q: '足球世界杯每几年举办一届?', options: ['4 年', '2 年', '3 年', '5 年'], a: '4 年' },
  { c: '体育', q: '篮球比赛每队场上有几名球员?', options: ['5 人', '6 人', '7 人', '11 人'], a: '5 人' },
  { c: '体育', q: '标准马拉松全程约多少公里?', options: ['42.195 公里', '21.0975 公里', '50 公里', '30 公里'], a: '42.195 公里' },
  { c: '体育', q: '奥运会五环旗上的五个环共有几种颜色?', options: ['5 种', '4 种', '6 种', '3 种'], a: '5 种' },
  { c: '体育', q: '中国的"国球"是?', options: ['乒乓球', '羽毛球', '篮球', '排球'], a: '乒乓球' },
  { c: '体育', q: '一场标准足球比赛的常规时间是?', options: ['90 分钟', '60 分钟', '100 分钟', '120 分钟'], a: '90 分钟' },
  { c: '体育', q: '网球"大满贯"每年共有几项赛事?', options: ['4 项', '3 项', '2 项', '5 项'], a: '4 项' },
  { c: '体育', q: '2022 年冬季奥运会在中国哪座城市举办?', options: ['北京', '哈尔滨', '上海', '沈阳'], a: '北京' },
  { c: '体育', q: '排球比赛每队场上有几名球员?', options: ['6 人', '5 人', '7 人', '11 人'], a: '6 人' },
  // 生活
  { c: '生活', q: '光的三原色是?', options: ['红、绿、蓝', '红、黄、蓝', '红、黄、黑', '紫、绿、橙'], a: '红、绿、蓝' },
  { c: '生活', q: '标准钢琴共有多少个琴键?', options: ['88 个', '76 个', '61 个', '100 个'], a: '88 个' },
  { c: '生活', q: '闰年的 2 月有多少天?', options: ['29 天', '28 天', '30 天', '31 天'], a: '29 天' },
  { c: '生活', q: '标准大气压下水的沸点是?', options: ['100℃', '90℃', '80℃', '120℃'], a: '100℃' },
  { c: '生活', q: '人体缺乏哪种维生素容易得坏血病?', options: ['维生素 C', '维生素 A', '维生素 B', '维生素 D'], a: '维生素 C' },
  { c: '生活', q: '十二生肖中排在第一位的是?', options: ['鼠', '牛', '虎', '龙'], a: '鼠' },
  { c: '生活', q: '端午节主要是为纪念哪位历史人物?', options: ['屈原', '孔子', '李白', '岳飞'], a: '屈原' },
  { c: '生活', q: '蜂巢的横截面主要是几边形?', options: ['六边形', '四边形', '五边形', '八边形'], a: '六边形' },
  { c: '生活', q: '冬天摸铁比摸木头感觉更冷,是因为铁?', options: ['导热性好', '温度更低', '密度更大', '硬度更高'], a: '导热性好' },
  { c: '生活', q: '中国的"国宝"动物是?', options: ['大熊猫', '金丝猴', '东北虎', '丹顶鹤'], a: '大熊猫' },
];

/* ---------------- 存储 ---------------- */
const LS_CUSTOM = 'lf.quiz.custom';
const LS_CONFIG = 'lf.quiz.config';
const LS_BEST = 'lf.quiz.best';

function loadCustom() {
  try {
    const arr = JSON.parse(localStorage.getItem(LS_CUSTOM) || '[]');
    return Array.isArray(arr) ? arr.filter(isValidQ).map(normalizeQ) : [];
  } catch (e) { return []; }
}
function saveCustom() { localStorage.setItem(LS_CUSTOM, JSON.stringify(customQuestions)); }
function loadBest() {
  try { return JSON.parse(localStorage.getItem(LS_BEST) || '{}'); } catch (e) { return {}; }
}

function isValidQ(x) {
  return x && typeof x.q === 'string' && Array.isArray(x.options)
    && x.options.length >= 2 && typeof x.a === 'string' && x.options.includes(x.a);
}
function normalizeQ(x) {
  return {
    q: x.q.trim(),
    options: x.options.map(o => String(o).trim()),
    a: x.a.trim(),
    c: (typeof x.c === 'string' && x.c.trim()) || '综合',
  };
}

/* ---------------- 状态 ---------------- */
let customQuestions = loadCustom();
let best = loadBest();
let config = { source: 'local', count: 10, category: '全部', difficulty: 'any' };
try { Object.assign(config, JSON.parse(localStorage.getItem(LS_CONFIG) || '{}')); } catch (e) {}

let quizQuestions = [];     // 本局的题目
let idx = 0;
let score = 0;
let wrong = [];             // {q, your, correct, c}
let answering = false;      // 当前题是否已作答(锁定)
let editingIndex = -1;      // 管理面板正在编辑的下标

/* ---------------- 工具 ---------------- */
const $ = id => document.getElementById(id);
const shuffle = arr => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

let toastTimer = null;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

function decodeHtml(s) {
  const box = document.createElement('textarea');
  box.innerHTML = s;
  return box.value;
}

/* ---------------- 视图切换 ---------------- */
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  $('view' + name).classList.add('active');
}

/* ---------------- 首页配置 ---------------- */
function allCategories() {
  const set = new Set(DEFAULT_QUESTIONS.map(q => q.c));
  customQuestions.forEach(q => set.add(q.c));
  return [...set];
}

function renderCategoryOptions() {
  const sel = $('selCategory');
  const cats = ['全部', ...allCategories()];
  if (customQuestions.length) cats.push('我的题目');
  sel.innerHTML = '';
  cats.forEach(c => {
    const o = document.createElement('option');
    o.value = c;
    o.textContent = c;
    sel.appendChild(o);
  });
  if (cats.includes(config.category)) sel.value = config.category;
  else { sel.value = '全部'; config.category = '全部'; saveConfig(); }
  $('catList').innerHTML = allCategories().map(c => `<option value="${c}">`).join('');
}

function applySourceUI() {
  const online = config.source === 'online';
  $('rowCategory').hidden = online;
  $('rowDifficulty').hidden = !online;
  document.querySelectorAll('#segSource .seg-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.v === config.source));
  renderBestLine();
}

function bestKey() {
  return config.source + '-' + config.count;
}

function renderBestLine() {
  const v = best[bestKey()];
  $('bestLine').textContent = v == null
    ? '当前配置:暂无纪录,来创造第一个吧!'
    : `当前配置最佳:${v}/${config.count} 题(${Math.round(v / config.count * 100)}%)`;
}

function saveConfig() { localStorage.setItem(LS_CONFIG, JSON.stringify(config)); }

$('segSource').addEventListener('click', e => {
  const b = e.target.closest('.seg-btn');
  if (!b) return;
  config.source = b.dataset.v;
  saveConfig();
  applySourceUI();
});
$('segCount').addEventListener('click', e => {
  const b = e.target.closest('.seg-btn');
  if (!b) return;
  config.count = Number(b.dataset.v);
  document.querySelectorAll('#segCount .seg-btn').forEach(x =>
    x.classList.toggle('active', x === b));
  saveConfig();
  renderBestLine();
});
$('selCategory').addEventListener('change', e => { config.category = e.target.value; saveConfig(); });
$('selDifficulty').addEventListener('change', e => { config.difficulty = e.target.value; saveConfig(); });

$('helpToggle').addEventListener('click', () => {
  const hide = $('helpBody').style.display !== 'none';
  $('helpBody').style.display = hide ? 'none' : '';
  $('helpToggle').textContent = hide ? '展开' : '收起';
});

/* ---------------- 组题 ---------------- */
function buildLocalPool() {
  let pool = [...DEFAULT_QUESTIONS, ...customQuestions];
  if (config.category === '我的题目') pool = [...customQuestions];
  else if (config.category !== '全部') pool = pool.filter(q => q.c === config.category);
  return pool;
}

async function fetchOnlineQuestions(n) {
  const params = new URLSearchParams({ amount: String(n), type: 'multiple' });
  if (config.difficulty && config.difficulty !== 'any') params.set('difficulty', config.difficulty);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch('https://opentdb.com/api.php?' + params, { signal: ctrl.signal });
    const data = await res.json();
    if (data.response_code !== 0 || !Array.isArray(data.results) || !data.results.length) {
      throw new Error('empty');
    }
    return data.results.map(r => {
      const correct = decodeHtml(r.correct_answer);
      const options = shuffle([...r.incorrect_answers.map(decodeHtml), correct]);
      return {
        q: decodeHtml(r.question),
        options,
        a: correct,
        c: '在线·' + decodeHtml(r.category || '综合'),
      };
    });
  } finally {
    clearTimeout(timer);
  }
}

async function startQuiz() {
  const btn = $('btnStart');
  if (config.source === 'online') {
    btn.disabled = true;
    btn.textContent = '正在获取在线题目…';
    try {
      quizQuestions = await fetchOnlineQuestions(config.count);
    } catch (e) {
      toast('在线题库获取失败,已改用本地题库');
      quizQuestions = shuffle(buildLocalPool()).slice(0, config.count);
    } finally {
      btn.disabled = false;
      btn.textContent = '开始答题';
    }
  } else {
    const pool = buildLocalPool();
    if (!pool.length) { toast('该分类下没有题目,请先在题库管理中添加'); return; }
    quizQuestions = shuffle([...pool]).slice(0, config.count);
  }
  if (quizQuestions.length < config.count) {
    toast(`题库只有 ${quizQuestions.length} 题,本局按 ${quizQuestions.length} 题进行`);
  }
  idx = 0; score = 0; wrong = [];
  showView('Quiz');
  renderQuestion();
}

/* ---------------- 答题 ---------------- */
function renderQuestion() {
  answering = false;
  const q = quizQuestions[idx];
  $('quizPos').textContent = `第 ${idx + 1}/${quizQuestions.length} 题`;
  $('quizScore').textContent = `得分 ${score}`;
  $('progressBar').style.width = (idx / quizQuestions.length * 100) + '%';
  $('qCategory').textContent = q.c;
  $('qText').textContent = q.q;
  $('feedback').hidden = true;
  $('btnNext').hidden = true;

  const box = $('optBox');
  box.innerHTML = '';
  shuffle([...q.options]).forEach(text => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'option';
    b.textContent = text;
    b.addEventListener('click', () => chooseAnswer(b, q));
    box.appendChild(b);
  });
}

function chooseAnswer(btn, q) {
  if (answering) return;
  answering = true;
  const correct = btn.textContent === q.a;
  document.querySelectorAll('.option').forEach(o => {
    o.disabled = true;
    if (o.textContent === q.a) o.classList.add('correct');
  });
  if (correct) {
    score++;
    btn.classList.add('correct', 'picked');
    $('feedback').textContent = '回答正确!';
    $('feedback').className = 'feedback ok';
  } else {
    btn.classList.add('wrong', 'picked');
    wrong.push({ q: q.q, your: btn.textContent, correct: q.a, c: q.c });
    $('feedback').textContent = `答错了,正确答案是:${q.a}`;
    $('feedback').className = 'feedback bad';
  }
  $('feedback').hidden = false;
  $('quizScore').textContent = `得分 ${score}`;
  $('btnNext').textContent = idx + 1 >= quizQuestions.length ? '查看结果' : '下一题';
  $('btnNext').hidden = false;
}

$('btnNext').addEventListener('click', () => {
  idx++;
  if (idx < quizQuestions.length) renderQuestion();
  else finishQuiz();
});

/* ---------------- 结算 ---------------- */
function finishQuiz() {
  const total = quizQuestions.length;
  const pct = total ? Math.round(score / total * 100) : 0;
  const key = bestKey();
  const prev = best[key];
  const isRecord = prev == null || score > prev;
  if (isRecord && total) {
    best[key] = score;
    localStorage.setItem(LS_BEST, JSON.stringify(best));
  }
  $('resScore').textContent = `${score}/${total}`;
  $('resSub').textContent = total
    ? `正确率 ${pct}% · ${pct >= 90 ? '太出色了!' : pct >= 70 ? '表现不错!' : pct >= 50 ? '继续加油!' : '多多练习哦!'}`
    : '';
  $('resRecord').hidden = !isRecord;
  renderBestLine();

  const box = $('reviewBox');
  box.innerHTML = '';
  $('reviewTitle').hidden = !wrong.length;
  wrong.forEach(w => {
    const item = document.createElement('div');
    item.className = 'review-item';
    const cat = document.createElement('span');
    cat.className = 'review-cat';
    cat.textContent = w.c;
    const q = document.createElement('div');
    q.className = 'review-q';
    q.textContent = w.q;
    const a = document.createElement('div');
    a.className = 'review-a';
    a.textContent = `你的答案:${w.your} ｜ 正确答案:${w.correct}`;
    item.append(cat, q, a);
    box.appendChild(item);
  });
  showView('Result');
}

$('btnStart').addEventListener('click', startQuiz);
$('btnAgain').addEventListener('click', startQuiz);
$('btnHome').addEventListener('click', () => { showView('Home'); renderBestLine(); });

/* ---------------- 题库管理 ---------------- */
function renderManage() {
  renderCategoryOptions();
  $('manageStats').textContent =
    `内置题库 ${DEFAULT_QUESTIONS.length} 题(只读) · 我的题目 ${customQuestions.length} 题`;
  $('customCount').textContent = `(${customQuestions.length})`;
  const list = $('customList');
  list.innerHTML = '';
  $('emptyTip').hidden = customQuestions.length > 0;
  customQuestions.forEach((q, i) => {
    const li = document.createElement('li');
    li.className = 'custom-item';
    const cat = document.createElement('span');
    cat.className = 'review-cat';
    cat.textContent = q.c;
    const text = document.createElement('span');
    text.className = 'custom-q';
    text.textContent = q.q;
    const ops = document.createElement('span');
    ops.className = 'custom-ops';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn small';
    edit.textContent = '编辑';
    edit.addEventListener('click', () => fillForm(i));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn small danger';
    del.textContent = '删除';
    del.addEventListener('click', () => {
      if (!confirm(`删除这道题?\n${q.q}`)) return;
      if (editingIndex === i) resetForm();
      else if (editingIndex > i) editingIndex--;
      customQuestions.splice(i, 1);
      saveCustom();
      renderManage();
      toast('已删除');
    });
    ops.append(edit, del);
    li.append(cat, text, ops);
    list.appendChild(li);
  });
}

function fillForm(i) {
  const q = customQuestions[i];
  editingIndex = i;
  $('formTitle').textContent = `编辑第 ${i + 1} 题`;
  $('fQuestion').value = q.q;
  q.options.forEach((o, j) => { $('fOpt' + j).value = o; });
  document.querySelectorAll('input[name="fAnswer"]').forEach(r => {
    r.checked = q.options[Number(r.value)] === q.a;
  });
  $('fCategory').value = q.c;
  $('btnCancelEdit').hidden = false;
  $('qForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetForm() {
  editingIndex = -1;
  $('formTitle').textContent = '添加我的题目';
  $('qForm').reset();
  $('fCategory').value = '综合';
  document.querySelector('input[name="fAnswer"][value="0"]').checked = true;
  $('btnCancelEdit').hidden = true;
}

$('qForm').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('fQuestion').value.trim();
  const options = [0, 1, 2, 3].map(j => $('fOpt' + j).value.trim());
  const aIdx = Number(document.querySelector('input[name="fAnswer"]:checked').value);
  const c = $('fCategory').value.trim() || '综合';
  if (!q || options.some(o => !o)) { toast('题干和 4 个选项都不能为空'); return; }
  if (new Set(options).size !== 4) { toast('4 个选项不能重复'); return; }
  const item = normalizeQ({ q, options, a: options[aIdx], c });
  if (editingIndex >= 0) {
    customQuestions[editingIndex] = item;
    toast('题目已更新');
  } else {
    customQuestions.push(item);
    toast('题目已添加,将参与本地抽题');
  }
  saveCustom();
  resetForm();
  renderManage();
});

$('btnCancelEdit').addEventListener('click', resetForm);

$('btnClearCustom').addEventListener('click', () => {
  if (!customQuestions.length) { toast('没有可清空的题目'); return; }
  if (!confirm(`确定清空全部 ${customQuestions.length} 道自定义题目?`)) return;
  customQuestions = [];
  saveCustom();
  resetForm();
  renderManage();
  toast('已清空自定义题目');
});

$('btnExport').addEventListener('click', () => {
  if (!customQuestions.length) { toast('没有可导出的题目'); return; }
  const blob = new Blob([JSON.stringify(customQuestions, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '知识问答-我的题库.json';
  a.click();
  URL.revokeObjectURL(url);
});

$('fileImport').addEventListener('change', e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let arr;
    try { arr = JSON.parse(reader.result); } catch (err) { toast('文件不是合法的 JSON'); return; }
    if (!Array.isArray(arr)) { toast('JSON 需要是题目数组'); return; }
    const exist = new Set(customQuestions.map(q => q.q));
    let added = 0;
    arr.forEach(x => {
      if (!isValidQ(x)) return;
      const item = normalizeQ(x);
      if (exist.has(item.q)) return;   // 按题干去重
      exist.add(item.q);
      customQuestions.push(item);
      added++;
    });
    saveCustom();
    renderManage();
    toast(added ? `成功导入 ${added} 道题` : '没有可导入的新题目');
  };
  reader.readAsText(file, 'utf-8');
});

$('btnManage').addEventListener('click', () => { renderManage(); showView('Manage'); });
$('btnManageBack').addEventListener('click', () => showView('Home'));

/* ---------------- 启动 ---------------- */
document.querySelectorAll('#segCount .seg-btn').forEach(b =>
  b.classList.toggle('active', Number(b.dataset.v) === config.count));
renderCategoryOptions();
applySourceUI();
if (config.difficulty) $('selDifficulty').value = config.difficulty;
