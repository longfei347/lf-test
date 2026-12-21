/*!
 * demo-header.js — 在每个练习页顶部显示知识点横幅
 * 由 inject-headers.js 自动注入，手动使用示例：
 * <script src="../assets/demo-header.js" data-demo-header
 *         data-title="贪吃蛇" data-desc="方向队列 + 网格移动"
 *         data-tags="game|算法"></script>
 */
(function () {
  'use strict';

  var script = document.currentScript;
  if (!script || !script.hasAttribute('data-demo-header')) return;

  var title = script.getAttribute('data-title') || document.title || '未命名练习';
  var desc = script.getAttribute('data-desc') || '';
  var tags = (script.getAttribute('data-tags') || '').split('|').filter(Boolean);

  /* 根据脚本自身路径推算仓库根，生成“返回实验室”链接 */
  var rootPrefix = '';
  var marker = '/assets/';
  var idx = script.src.lastIndexOf(marker);
  if (idx > -1) rootPrefix = script.src.slice(0, idx + 1).replace(/^file:\/\/\//, 'file:///');

  var host = document.createElement('div');
  host.setAttribute('data-demo-header-host', '');
  host.style.cssText = 'position:fixed;top:10px;left:10px;z-index:2147483000;';

  var shadow = host.attachShadow({ mode: 'open' });

  var css = [
    ':host{all:initial;font:12px/1.5 "Segoe UI","Microsoft YaHei",sans-serif;}',
    '.pill{display:flex;align-items:center;gap:8px;max-width:min(560px,calc(100vw - 24px));padding:8px 12px;background:rgba(255,253,248,.96);border:1px solid rgba(32,37,31,.25);border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,.12);color:#20251f;}',
    '.collapsed .body{display:none;}',
    '.flag{flex:none;width:8px;height:8px;border-radius:50%;background:#d65a3a;}',
    '.t{font-weight:700;font-size:12.5px;white-space:nowrap;}',
    '.d{color:#687068;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '.tag{flex:none;padding:1px 6px;border:1px solid rgba(32,37,31,.22);border-radius:4px;color:#687068;font-size:11px;}',
    '.back{flex:none;color:#8f3325;text-decoration:none;border-bottom:1px dotted #8f3325;white-space:nowrap;}',
    '.btn{flex:none;width:18px;height:18px;line-height:16px;text-align:center;border:1px solid rgba(32,37,31,.25);border-radius:5px;background:transparent;color:#687068;cursor:pointer;padding:0;font-size:12px;}',
    '.btn:hover{background:#20251f;color:#fff;}',
    '@media print{.pill{display:none;}}'
  ].join('');

  shadow.innerHTML =
    '<style>' + css + '</style>' +
    '<div class="pill"><div class="body">' +
      '<span class="flag"></span>' +
      '<span class="t"></span>' +
      (desc ? '<span class="d"></span>' : '') +
      tags.map(function (t) { return '<span class="tag"></span>'; }).join('') +
      (rootPrefix ? '<a class="back" target="_self">实验室</a>' : '') +
      '</div><button class="btn" type="button" title="收起/展开">−</button>' +
    '</div>';

  shadow.querySelector('.t').textContent = title;
  if (desc) shadow.querySelector('.d').textContent = desc;
  var tagEls = shadow.querySelectorAll('.tag');
  tags.forEach(function (t, i) { tagEls[i].textContent = t; });
  var back = shadow.querySelector('.back');
  if (back) back.href = rootPrefix + 'index.html';

  var pill = shadow.querySelector('.pill');
  shadow.querySelector('.btn').addEventListener('click', function (event) {
    var collapsed = pill.classList.toggle('collapsed');
    event.target.textContent = collapsed ? '+' : '−';
  });

  function mount() {
    document.body.appendChild(host);
  }
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
