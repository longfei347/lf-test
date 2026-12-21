// snippet.js —— chrome-snippets.html 的代码片段库
// 所有片段代码都存在 window.SNIPPETS 里：页面负责展示/复制，
// 也可以直接打开本文件复制任意片段到 DevTools 运行。
window.SNIPPETS = {
  /* ============ 一、表单与数据 ============ */

  // 1. 表单控件一览
  c1: `// 表单控件一览：type / name / value / required 输出成表格
var out = [];
document.querySelectorAll('input, select, textarea').forEach(function (el) {
  out.push({
    type: el.type,
    name: el.name,
    id: el.id,
    value: el.value,
    placeholder: el.placeholder,
    required: el.required
  });
});
console.table(out);`,

  // 2. 移除 HTML5 表单限制（bgrins/devtools-snippets: plainforms）
  c2: `// 移除 HTML5 表单验证限制（来自 bgrins/devtools-snippets）
['maxlength', 'required', 'min', 'max', 'pattern', 'step'].forEach(function (attr) {
  document.querySelectorAll('[' + attr + ']').forEach(function (n) {
    n.removeAttribute(attr);
  });
});
['tel', 'url', 'email', 'datetime', 'date', 'month', 'week', 'time',
 'datetime-local', 'number', 'range', 'color'].forEach(function (type) {
  document.querySelectorAll('input[type=' + type + ']').forEach(function (n) {
    n.setAttribute('type', 'text');
  });
});
console.info('所有 HTML5 表单限制已移除');`,

  // 3. 显示密码框明文
  c3: `// 显示所有密码框明文
document.querySelectorAll('input[type=password]').forEach(function (i) {
  i.type = 'text';
});
console.info('密码已显示，刷新页面还原');`,

  // 4. 查看站点 Cookie
  c4: `// 列出当前站点所有可读 cookie
console.table(document.cookie.split(';').filter(function (c) { return c.trim(); }).map(function (c) {
  var i = c.indexOf('=');
  return { name: c.slice(0, i).trim(), value: c.slice(i + 1).trim() };
}));
// HttpOnly 的 cookie 读不到，看全量请去 Application 面板`,

  // 5. 解析 URL 查询参数
  c5: `// 解析 URL 查询参数为对象
var q = {};
location.search.replace(/[?&]+([^=&]+)=([^&]*)/g, function (_, k, v) {
  q[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\\+/g, ' '));
});
console.table(q);
console.log(q);
// 现代写法：Object.fromEntries(new URLSearchParams(location.search))`,

  /* ============ 二、样式与脚本调试 ============ */

  // 6. 页面配色一览（bgrins: allcolors，含边框零宽过滤）
  c6: `// 页面配色一览：统计所有用到的 CSS 颜色（改良自 allcolors.js）
(function () {
  var props = ['background-color', 'color', 'border-top-color', 'border-left-color'];
  var out = {};
  document.querySelectorAll('*').forEach(function (el) {
    var cs = getComputedStyle(el);
    props.forEach(function (p) {
      var c = cs[p];
      if (!c || c === 'rgba(0, 0, 0, 0)') return;
      if (!out[c]) out[c] = { color: c, count: 0, sample: p };
      out[c].count++;
    });
  });
  console.table(out);
})();`,

  // 7. 无刷新重载样式表（bgrins: cssreload）
  c7: `// 无刷新重载所有样式表（改 CSS 后快速预览）
document.querySelectorAll('link[rel=stylesheet]').forEach(function (link) {
  var url = link.href.replace(/[?&]t=\\d+/, '');
  link.href = url + (url.indexOf('?') > -1 ? '&' : '?') + 't=' + Date.now();
});
console.info('样式表已重载');`,

  // 8. 快速注入一段 CSS（bgrins: insert-css）
  c8: `// 快速注入一段 CSS 测试样式
var css = 'body { outline: 2px solid red; }';   // ← 改成你要试的样式
var tag = document.createElement('style');
tag.textContent = css;
document.head.appendChild(tag);
console.info('已注入。撤销执行：tag.remove()');`,

  // 9. 给任意页面装 jQuery（bgrins: jquerify）
  c9: `// 给当前页面注入 jQuery 3.7.1（页面已有则跳过）
(function () {
  if (window.jQuery) return console.info('页面已有 jQuery ' + window.jQuery.fn.jquery);
  var s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js';
  s.onload = function () { console.info('jQuery ' + window.jQuery.fn.jquery + ' 注入完成'); };
  document.head.appendChild(s);
})();`,

  // 10. 揪出泄漏的全局变量（bgrins: log-globals）
  c10: `// 揪出泄漏到 window 的全局变量（对比干净 iframe）
(function () {
  var iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  document.body.appendChild(iframe);
  var clean = new Set(Object.getOwnPropertyNames(iframe.contentWindow));
  var leaked = Object.getOwnPropertyNames(window).filter(function (k) {
    return !clean.has(k);
  });
  console.table(leaked.map(function (k) {
    return { 全局变量: k, 类型: typeof window[k] };
  }));
  iframe.remove();
})();`,

  /* ============ 三、页面与网络 ============ */

  // 11. 查看响应头（bgrins: showheaders）
  c11: `// 打印当前页面的响应头（HEAD 请求）
var req = new XMLHttpRequest();
req.open('HEAD', location.href, true);
req.onload = function () {
  var tab = req.getAllResponseHeaders().trim().split('\\n').map(function (h) {
    var i = h.indexOf(': ');
    return { Key: h.slice(0, i), Value: h.slice(i + 2) };
  });
  console.table(tab);
};
req.send(null);`,

  // 12. 全站破缓存（bgrins: cachebuster）
  c12: `// 给页面所有 script/css 加时间戳，强制重新请求
var t = Date.now();
document.querySelectorAll('script[src], link[href]').forEach(function (el) {
  var url = el.src || el.href;
  var next = url + (url.indexOf('?') > -1 ? '&' : '?') + 't=' + t;
  if (el.src) el.src = next; else el.href = next;
});
console.info('已为静态资源加缓存标记 t=' + t);`,

  // 13. 图片转 data URL（bgrins: dataurl，需先选中 $0）
  c13: `// 图片转 data URL：先在 Elements 面板选中一个 <img>，再运行（用 $0）
(async function (img) {
  img = img || $0;
  if (!img || img.tagName !== 'IMG') return console.warn('请先在 Elements 面板选中一个 <img>');
  var blob = await (await fetch(img.src)).blob();
  var fr = new FileReader();
  fr.onload = function () {
    copy(fr.result);   // copy() 是 DevTools 内置命令
    console.log('已复制到剪贴板，前 80 字符：', fr.result.slice(0, 80) + '…');
  };
  fr.readAsDataURL(blob);
})();`,

  // 14. 解除右键/复制限制
  c14: `// 解除网页的右键 / 复制 / 选中文本限制
['contextmenu', 'selectstart', 'copy', 'cut', 'dragstart'].forEach(function (ev) {
  document.addEventListener(ev, function (e) { e.stopImmediatePropagation(); }, true);
});
document.oncontextmenu = document.onselectstart = document.oncopy = null;
document.body.style.userSelect = 'auto';
console.info('限制已解除');`,

  /* ============ 四、DOM 与控制台工具 ============ */

  // 15. DOM 结构统计
  c15: `// DOM 结构统计：总节点数 + 标签数量 Top 15
var tags = {};
document.querySelectorAll('*').forEach(function (el) {
  tags[el.tagName] = (tags[el.tagName] || 0) + 1;
});
console.log('总节点数:', document.querySelectorAll('*').length);
console.table(
  Object.entries(tags)
    .sort(function (a, b) { return b[1] - a[1]; })
    .slice(0, 15)
    .map(function (e) { return { 标签: e[0], 数量: e[1] }; })
);`,

  // 16. 保存控制台输出到文件（bgrins: console-save）
  c16: `// console.save(数据, 文件名) —— 把任意对象存成本地 JSON 文件
(function (console) {
  console.save = function (data, filename) {
    if (!data) { console.error('console.save: 没有数据'); return; }
    if (!filename) filename = 'console.json';
    if (typeof data === 'object') data = JSON.stringify(data, undefined, 4);
    var blob = new Blob([data], { type: 'text/json' });
    var a = document.createElement('a');
    a.download = filename;
    a.href = window.URL.createObjectURL(blob);
    a.dataset.downloadurl = ['text/json', a.download, a.href].join(':');
    a.click();
  };
})(console);

// 用法：
// console.save({ name: 'lf-test' }, 'me.json')
// console.save(window.__PAGE_DATA__, 'page-data.json')`,

  /* ============ 五、SEO / 无障碍 / 效率（第二批新增） ============ */

  // 17. 清理 URL 追踪参数
  c17: `// 清理 URL 追踪参数（utm/fbclid/gclid…），清理后自动复制
var u = new URL(location.href);
['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
 'fbclid', 'gclid', 'mc_cid', '_openstat', 'yclid'].forEach(function (p) {
  u.searchParams.delete(p);
});
copy(u.toString());
console.log('清理后的链接已复制：', u.toString());`,

  // 18. 页面 SEO 快速审计
  c18: `// 页面 SEO 快速审计：title / description / canonical / robots / 标题数
console.table({
  title: document.title,
  description: (document.querySelector('meta[name="description"]') || {}).content || '无',
  canonical: (document.querySelector('link[rel="canonical"]') || {}).href || '无',
  robots: (document.querySelector('meta[name="robots"]') || {}).content || '无',
  h1Count: $$('h1').length,
  h2Count: $$('h2').length
});
// $$ 是 DevTools 内置：等价于 document.querySelectorAll`,

  // 19. 图片 Alt 审计
  c19: `// 图片 Alt 审计：列出所有图片，标记缺失 alt
var imgs = $$('img').map(function (img) {
  return {
    src: img.src.split('/').pop(),
    alt: (img.alt || '').trim() || '⚠️ 缺失alt',
    width: img.naturalWidth,
    height: img.naturalHeight
  };
});
console.table(imgs);
var missing = imgs.filter(function (i) { return i.alt.indexOf('⚠️') > -1; });
if (missing.length) console.warn('共 ' + missing.length + ' 张图片缺少 alt');`,

  // 20. 高亮可聚焦元素
  c20: `// 高亮所有可聚焦元素（排查键盘 Tab 访问顺序）
$$('a,button,input,select,textarea,[tabindex]:not([tabindex="-1"])').forEach(function (el) {
  el.style.outline = '3px solid red';
  el.style.outlineOffset = '2px';
});
console.log('已高亮所有可聚焦元素，刷新页面还原');`,

  // 21. 导出 localStorage 全部数据
  c21: `// 导出 localStorage 全部数据（备份 / 对比登录态）
var ls = Object.assign({}, localStorage);
console.table(ls);
copy(JSON.stringify(ls, null, 2));
console.log('localStorage 的 JSON 已复制到剪贴板');`,

  // 22. 提取页面所有图片链接
  c22: `// 提取页面所有图片链接：过滤空 src、去重、复制
var list = [];
$$('img').forEach(function (img) {
  if (img.src && list.indexOf(img.src) === -1) list.push(img.src);
});
console.table(list.map(function (s) { return { src: s }; }));
copy(list.join('\\n'));
console.log('共 ' + list.length + ' 张图片链接，已复制');`,

  // 23. 查看元素绑定事件（getEventListeners）
  c23: `// 查看元素绑定的所有事件：先在 Elements 面板选中元素再运行
var el = $0;
if (!el) {
  console.warn('先在 Elements 面板选中一个元素！');
} else {
  console.log(getEventListeners(el));   // DevTools 专属 API，仅控制台可用
  console.info('$0 的事件监听列表已输出');
}`,

  // 24. 任意网站强制明暗切换
  c24: `// 明暗模式切换（简易版：切换 body 底色与文字色，刷新还原）
(function () {
  var b = document.body;
  if (b.style.backgroundColor === 'rgb(26, 26, 26)') {
    b.style.backgroundColor = '';
    b.style.color = '';
  } else {
    b.style.backgroundColor = '#1a1a1a';
    b.style.color = '#fff';
  }
})();`
};
