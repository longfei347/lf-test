const fs = require('fs');
const path = require('path');

const root = __dirname;
const categoryNames = {
  '01-css-html': 'CSS / HTML',
  '02-canvas': 'Canvas / SVG',
  '03-js-api': 'JS / API',
  '04-vue-other': 'Vue / 框架',
  '05-games': '小游戏',
  '99-playground': '待整理实验',
};

/* 技术标签自动识别：扫描页面源码命中即打标，新文件也会自动带上标签 */
const autoTags = [
  ['Canvas', /getContext\(\s*['"]2d['"]/],
  ['WebGL', /webgl|THREE\./i],
  ['SVG', /<svg|createElementNS/],
  ['RAF', /requestAnimationFrame/],
  ['Flex', /display:\s*flex/],
  ['Grid', /display:\s*grid/],
  ['Keyframes', /@keyframes/],
  ['3D', /rotate3d|perspective|transform-style/],
  ['clip-path', /clip-path/],
  ['FileAPI', /FileReader|readAsDataURL|Blob\(/],
  ['IndexedDB', /indexedDB/],
  ['Clipboard', /clipboard/i],
  ['WebSocket', /WebSocket/],
  ['SSE', /EventSource/],
  ['Media', /getUserMedia|mediaDevices|createObjectURL|<video|AudioContext|new Audio|<audio/],
  ['Speech', /SpeechRecognition|speechSynthesis/],
  ['Geolocation', /geolocation/],
  ['Worker', /\bWorker\(|SharedWorker/],
  ['Fetch', /fetch\(|XMLHttpRequest|axios/i],
  ['Promise', /new Promise|Promise\.all|async\s+function/],
  ['Proxy', /new Proxy|Reflect\./],
  ['Observer', /IntersectionObserver|MutationObserver|ResizeObserver/],
  ['Drag', /dragstart|draggable/],
  ['Touch', /touchstart|ontouchstart/],
  ['jQuery', /jquery|jQuery/],
  ['Vue', /createApp|Vue\.|v-model|petite-vue/],
  ['React', /react|ReactDOM/],
  ['Swiper', /swiper/i],
  ['ECharts', /echarts/i],
  ['地图', /BMap|bmap|AMap/],
  ['算法', /贪吃蛇|数独|迷宫|俄罗斯方块|五子棋|二叉树|前序|中序|minimax|碰撞/],
];

const manifest = (() => {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(root, 'demo-catalog.json'), 'utf8'));
    const map = new Map();
    (raw.demos || []).forEach((item) => map.set(item.path.replace(/\\/g, '/'), item));
    return map;
  } catch (error) {
    console.warn('未找到或无法解析 demo-catalog.json，将只显示文件名:', error.message);
    return new Map();
  }
})();

const files = [];

function scan(currentPath) {
  fs.readdirSync(currentPath, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }))
    .forEach((entry) => {
      const absolutePath = path.join(currentPath, entry.name);
      if (entry.isDirectory()) return scan(absolutePath);
      const relativePath = path.relative(root, absolutePath).replaceAll(path.sep, '/');
      /* 只排除仓库根部的导航页，子项目自己的 index.html（游戏入口等）正常收录 */
      if (!entry.isFile() || !entry.name.endsWith('.html') || relativePath === 'index.html') return;
      const [folder = 'other'] = relativePath.split('/');
      const meta = manifest.get(relativePath) || {};

      let source = '';
      try { source = fs.readFileSync(absolutePath, 'utf8'); } catch (error) { /* 读不了的文件不打自动标签 */ }
      const detected = autoTags.filter(([, pattern]) => pattern.test(source)).map(([label]) => label);

      const tags = [...new Set([...(meta.tags || []), ...detected])];
      files.push({
        path: relativePath,
        name: entry.name.replace(/\.html$/, ''),
        category: categoryNames[folder] || folder,
        folder,
        title: meta.title || entry.name.replace(/\.html$/, ''),
        desc: meta.desc || '',
        tags,
        draft: Boolean(meta.draft),
        rename: meta.rename || '',
      });
    });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]));
}

scan(root);
const categories = [...new Set(files.map((file) => file.folder))];
const allTags = [...new Set(files.flatMap((file) => file.tags))].sort();
const draftCount = files.filter((file) => file.draft).length;
const renameCount = files.filter((file) => file.rename).length;

const cards = files.map((file, index) => `
        <article class="demo-card${file.draft ? ' is-draft' : ''}" data-category="${escapeHtml(file.folder)}" data-tags="${escapeHtml(file.tags.join('|'))}" data-search="${escapeHtml(`${file.title} ${file.desc} ${file.tags.join(' ')} ${file.name} ${file.path}`.toLowerCase())}">
          <div class="card-topline"><span class="card-index">${String(index + 1).padStart(3, '0')}</span><span class="card-folder">${escapeHtml(file.category)}</span></div>
          <h3 title="${escapeHtml(file.path)}">${escapeHtml(file.title)}${file.draft ? '<em class="draft-flag" title="标题为推测，可在 demo-catalog.json 中修正">?</em>' : ''}</h3>
          ${file.desc ? `<p class="card-desc">${escapeHtml(file.desc)}</p>` : ''}
          <div class="card-tags">${file.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}</div>
          <div class="card-actions"><button class="preview-button" type="button" data-path="${escapeHtml(file.path)}" data-title="${escapeHtml(file.title)}">预览效果</button><a href="${escapeHtml(file.path)}" target="_blank" rel="noopener">新窗口 ↗</a></div>
        </article>`).join('');

fs.writeFileSync(path.join(root, 'index.html'), `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="前端实验与学习笔记的本地可视化索引">
  <title>LF Lab · 前端实验室</title>
  <style>
    :root { --ink: #20251f; --muted: #687068; --paper: #f4f0e8; --line: #d9d4c8; --accent: #d65a3a; --accent-dark: #8f3325; --panel: #fffdf8; }
    * { box-sizing: border-box; }
    body { margin: 0; color: var(--ink); background: radial-gradient(circle at 10% 0%, #fffaf0 0, transparent 34rem), var(--paper); font: 15px/1.5 "Segoe UI", "Microsoft YaHei", sans-serif; }
    button, input { font: inherit; }
    .shell { max-width: 1440px; margin: 0 auto; padding: 42px 5vw 72px; }
    header { display: flex; justify-content: space-between; gap: 32px; align-items: end; margin-bottom: 34px; }
    .eyebrow { margin: 0 0 10px; color: var(--accent); font: 700 12px/1 "Segoe UI", sans-serif; letter-spacing: .16em; text-transform: uppercase; }
    h1 { max-width: 620px; margin: 0; font: 700 clamp(38px, 6vw, 76px)/.98 Georgia, "Times New Roman", serif; letter-spacing: 0; }
    .intro { max-width: 370px; margin: 0 0 4px; color: var(--muted); }
    .toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px; border: 1px solid var(--line); background: rgba(255,253,248,.75); }
    .search { flex: 1 1 260px; min-width: 200px; padding: 12px 14px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); outline-color: var(--accent); }
    .filters { display: flex; flex-wrap: wrap; gap: 7px; }
    .filter { padding: 9px 12px; border: 1px solid var(--line); background: transparent; color: var(--muted); cursor: pointer; }
    .filter.active, .filter:hover { border-color: var(--ink); background: var(--ink); color: #fff; }
    .tagbar { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .tagfilter { padding: 4px 9px; border: 1px dashed var(--line); background: transparent; color: var(--muted); font-size: 12px; cursor: pointer; }
    .tagfilter.active { border-style: solid; border-color: var(--accent); color: var(--accent); }
    .meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; margin: 18px 0 10px; color: var(--muted); font-size: 13px; }
    .catalog { display: grid; grid-template-columns: repeat(auto-fill, minmax(245px, 1fr)); gap: 12px; }
    .demo-card { min-height: 190px; flex-direction: column; padding: 16px; border: 1px solid var(--line); background: var(--panel); transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease; }
    .demo-card:hover { transform: translateY(-3px); border-color: var(--accent); box-shadow: 5px 5px 0 rgba(32,37,31,.08); }
    .demo-card.is-draft { border-style: dashed; }
    .card-topline, .card-actions { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .card-index { color: var(--accent); font: 700 12px Georgia, serif; }
    .card-folder { color: var(--muted); font-size: 12px; }
    h3 { margin: 16px 0 6px; font: 700 17px/1.25 Georgia, "Microsoft YaHei", serif; }
    .draft-flag { margin-left: 5px; color: var(--accent); font-style: normal; cursor: help; }
    .card-desc { margin: 0 0 10px; color: var(--muted); font-size: 12.5px; line-height: 1.45; }
    .card-tags { display: flex; flex-wrap: wrap; gap: 5px; margin: 0 0 14px; }
    .tag { padding: 2px 7px; border: 1px solid var(--line); color: var(--muted); font-size: 11px; }
    .card-actions { margin-top: auto; }
    .preview-button { padding: 8px 11px; border: 0; background: var(--accent); color: white; cursor: pointer; }
    .preview-button:hover { background: var(--accent-dark); }
    .card-actions a { color: var(--ink); font-size: 13px; text-decoration: none; }
    .empty { grid-column: 1/-1; padding: 48px; text-align: center; color: var(--muted); }
    dialog { width: min(1100px, 92vw); height: min(82vh, 800px); padding: 0; border: 1px solid var(--line); background: var(--panel); box-shadow: 12px 12px 0 rgba(32,37,31,.16); }
    dialog::backdrop { background: rgba(32,37,31,.52); }
    .preview-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--line); }
    .preview-head strong { font: 700 18px Georgia, serif; }
    .close { border: 0; background: transparent; color: var(--muted); font-size: 24px; cursor: pointer; }
    iframe { display: block; width: 100%; height: calc(100% - 54px); border: 0; background: white; }
    .resources { margin-top: 46px; padding-top: 26px; border-top: 1px solid var(--line); }
    .resources h2 { margin: 0 0 6px; font: 700 22px Georgia, serif; }
    .resources > p { margin: 0 0 16px; color: var(--muted); font-size: 13px; }
    .res-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px; }
    .res { padding: 13px 15px; border: 1px solid var(--line); background: var(--panel); }
    .res strong { display: block; margin-bottom: 3px; font-size: 14px; }
    .res span { color: var(--muted); font-size: 12px; }
    .res a { color: var(--ink); text-decoration: none; border-bottom: 1px solid var(--line); }
    @media (max-width: 700px) { .shell { padding-top: 28px; } header { display: block; } .intro { margin-top: 18px; } .meta { display: block; } }
  </style>
</head>
<body>
  <main class="shell">
    <header><div><p class="eyebrow">LF / FRONTEND LAB</p><h1>把练习，变成<br>可漫游的实验室。</h1></div><p class="intro">每个练习都标注了知识点与用到的技术。搜索关键词，或按标签筛选，直接预览。</p></header>
    <section class="toolbar" aria-label="筛选练习">
      <input class="search" id="search" type="search" placeholder="搜索知识点、标签或文件名..." aria-label="搜索练习">
      <div class="filters"><button class="filter active" type="button" data-filter="all">全部 ${files.length}</button>${categories.map((folder) => `<button class="filter" type="button" data-filter="${escapeHtml(folder)}">${escapeHtml(categoryNames[folder] || folder)}</button>`).join('')}</div>
      <div class="tagbar" id="tagbar">${allTags.map((tag) => `<button class="tagfilter" type="button" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`).join('')}</div>
    </section>
    <div class="meta"><span id="result-count">显示 ${files.length} 个练习</span><span>${draftCount} 个待标注 · ${renameCount} 个建议改名 · 更新入口：<code>node readname2index.html.js</code></span></div>
    <section class="catalog" id="catalog">${cards}<p class="empty" hidden>没有找到匹配的练习。</p></section>
    <section class="resources">
      <h2>灵感与进阶资源</h2>
      <p>想补充新练习时，先去这些开源项目里找题目（详细清单见 docs/学习资源.md）。</p>
      <div class="res-grid">
        <div class="res"><strong><a href="https://javascript30.com/" target="_blank" rel="noopener">JavaScript30</a></strong><span>30 个纯 JS 交互 demo，和本仓库玩法一致</span></div>
        <div class="res"><strong><a href="https://github.com/chokcoco/CSS-Inspiration" target="_blank" rel="noopener">CSS-Inspiration</a></strong><span>CSS 技巧全集（本仓库 CSS 技巧页的灵感来源）</span></div>
        <div class="res"><strong><a href="https://www.tympanus.net/codrops/" target="_blank" rel="noopener">Codrops</a></strong><span>Canvas / 创意交互动效，附开源代码</span></div>
        <div class="res"><strong><a href="https://cssbattle.dev/" target="_blank" rel="noopener">CSSBattle</a></strong><span>用最少 CSS 还原目标图，练布局功力</span></div>
        <div class="res"><strong><a href="https://zh.javascript.info/" target="_blank" rel="noopener">现代 JavaScript 教程</a></strong><span>系统补 JS 语言基础，中文开源</span></div>
        <div class="res"><strong><a href="https://github.com/leonardomso/33-js-concepts" target="_blank" rel="noopener">33-js-concepts</a></strong><span>33 个 JS 核心概念，每条配文章与 demo</span></div>
        <div class="res"><strong><a href="https://developer.mozilla.org/zh-CN/docs/Web/API" target="_blank" rel="noopener">MDN Web API</a></strong><span>所有浏览器 API 的权威参考</span></div>
        <div class="res"><strong><a href="https://roadmap.sh/frontend" target="_blank" rel="noopener">roadmap.sh</a></strong><span>前端学习路线图，查漏补缺用</span></div>
      </div>
    </section>
  </main>
  <dialog id="preview-dialog"><div class="preview-head"><strong id="preview-title">预览</strong><button class="close" type="button" aria-label="关闭预览">×</button></div><iframe id="preview-frame" title="练习预览"></iframe></dialog>
  <script>
    const cards = [...document.querySelectorAll('.demo-card')];
    const search = document.querySelector('#search');
    const count = document.querySelector('#result-count');
    let activeFilter = 'all';
    let activeTag = '';
    function render() {
      const keyword = search.value.trim().toLowerCase();
      let visible = 0;
      cards.forEach((card) => {
        const tags = card.dataset.tags.split('|').filter(Boolean);
        const categoryOk = activeFilter === 'all' || card.dataset.category === activeFilter;
        const tagOk = !activeTag || tags.includes(activeTag);
        const searchOk = card.dataset.search.includes(keyword);
        const matched = categoryOk && tagOk && searchOk;
        card.hidden = !matched;
        if (matched) visible += 1;
      });
      count.textContent = '显示 ' + visible + ' 个练习';
      document.querySelector('.empty').hidden = visible !== 0;
    }
    document.querySelectorAll('.filter').forEach((button) => button.addEventListener('click', () => {
      activeFilter = button.dataset.filter;
      document.querySelectorAll('.filter').forEach((item) => item.classList.toggle('active', item === button));
      render();
    }));
    document.querySelectorAll('.tagfilter').forEach((button) => button.addEventListener('click', () => {
      activeTag = activeTag === button.dataset.tag ? '' : button.dataset.tag;
      document.querySelectorAll('.tagfilter').forEach((item) => item.classList.toggle('active', item === button && activeTag !== ''));
      render();
    }));
    search.addEventListener('input', render);
    const dialog = document.querySelector('#preview-dialog');
    const frame = document.querySelector('#preview-frame');
    document.querySelectorAll('.preview-button').forEach((button) => button.addEventListener('click', () => {
      document.querySelector('#preview-title').textContent = button.dataset.title;
      frame.src = button.dataset.path;
      dialog.showModal();
    }));
    document.querySelector('.close').addEventListener('click', () => { frame.src = 'about:blank'; dialog.close(); });
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  </script>
</body>
</html>`);

console.log(`index.html 已生成：共 ${files.length} 个练习，${allTags.length} 个标签，${draftCount} 个待标注，${renameCount} 个建议改名`);
