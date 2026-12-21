// ==UserScript==
// @name         DevTools 工具箱（页面调试 + 整页下载）
// @namespace    lf-devtools-toolkit
// @version      1.0.0
// @description  把常用 DevTools Snippets 做成可视化面板：表单/Cookie/配色/SEO 审计、解除限制、明暗切换，以及一键下载完整页面（内联 CSS/JS/图片）
// @author       lf
// @match        *://*/*
// @match        file:///*
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// @connect      *
// @run-at       document-idle
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  /* ================================================================
   * 0. 通用工具
   * ================================================================ */

  // 复制到剪贴板（优先 GM_setClipboard）
  function copyText(text) {
    if (typeof GM_setClipboard === 'function') { GM_setClipboard(text); return Promise.resolve(); }
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); resolve(); } catch (e) { reject(e); }
      ta.remove();
    });
  }

  // 下载 Blob 为文件
  function saveBlob(blob, filename) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // 同源优先 fetch，失败回退 GM_xmlhttpRequest（绕开 CORS）
  function fetchText(url) {
    return fetch(url, { credentials: 'include' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).catch(function () {
      return new Promise(function (resolve, reject) {
        GM_xmlhttpRequest({
          method: 'GET', url: url,
          onload: function (res) { resolve(res.responseText); },
          onerror: function () { reject(new Error('GM_xhr 失败: ' + url)); }
        });
      });
    });
  }

  function fetchDataURL(url) {
    function blobToDataURL(blob) {
      return new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onload = function () { resolve(fr.result); };
        fr.onerror = reject;
        fr.readAsDataURL(blob);
      });
    }
    return fetch(url, { credentials: 'include' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    }).then(blobToDataURL).catch(function () {
      return new Promise(function (resolve, reject) {
        GM_xmlhttpRequest({
          method: 'GET', url: url, responseType: 'blob',
          onload: function (res) { blobToDataURL(res.response).then(resolve, reject); },
          onerror: function () { reject(new Error('GM_xhr 失败: ' + url)); }
        });
      });
    });
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ================================================================
   * 1. 面板 UI（Shadow DOM 隔离页面样式）
   * ================================================================ */

  var host = document.createElement('div');
  host.id = 'tmk-host';
  document.documentElement.appendChild(host);
  var root = host.attachShadow({ mode: 'open' });

  root.innerHTML = `
<style>
  :host { all: initial; }
  * { box-sizing: border-box; font-family: "Segoe UI", "Microsoft YaHei", sans-serif; }
  .fab {
    position: fixed; right: 18px; bottom: 18px; z-index: 2147483647;
    width: 46px; height: 46px; border-radius: 50%; border: 0; cursor: pointer;
    background: #409eff; color: #fff; font-size: 13px; font-weight: 700;
    box-shadow: 0 4px 16px rgba(0,0,0,.35);
  }
  .fab:hover { background: #66b1ff; }
  .panel {
    position: fixed; right: 18px; bottom: 76px; z-index: 2147483647;
    width: 380px; max-height: 72vh; display: none; flex-direction: column;
    border-radius: 10px; overflow: hidden;
    background: #1e293b; color: #e2e8f0;
    box-shadow: 0 12px 40px rgba(0,0,0,.5);
    font-size: 12.5px;
  }
  .panel.open { display: flex; }
  .head {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 14px; background: #0f172a; font-weight: 600; font-size: 13px;
  }
  .head button { border: 0; background: none; color: #94a3b8; font-size: 16px; cursor: pointer; }
  .body { overflow-y: auto; padding: 10px 12px; }
  .group { margin-bottom: 10px; }
  .group > p { margin: 0 0 6px; color: #7dd3fc; font-size: 12px; font-weight: 600; }
  .btns { display: flex; flex-wrap: wrap; gap: 6px; }
  .btns button {
    border: 1px solid #334155; background: #0f172a; color: #cbd5e1;
    border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer;
  }
  .btns button:hover { border-color: #409eff; color: #fff; }
  .btns button.warn { border-color: #7c4a03; color: #fbbf24; }
  .out {
    margin: 4px 12px 12px; max-height: 40vh; overflow: auto;
    border: 1px solid #334155; border-radius: 8px; background: #0b1220;
    padding: 8px 10px; font-size: 12px; line-height: 1.6;
    white-space: pre-wrap; word-break: break-all;
  }
  .out:empty { display: none; }
  .out table { border-collapse: collapse; width: 100%; }
  .out th, .out td { border: 1px solid #334155; padding: 3px 7px; text-align: left; font-size: 11.5px; }
  .out th { background: #16213a; color: #7dd3fc; position: sticky; top: 0; }
  .out .swatch { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -2px; border: 1px solid #475569; }
  .row { display: flex; gap: 8px; align-items: center; padding: 0 12px 10px; }
  .row label { display: flex; gap: 4px; align-items: center; color: #94a3b8; font-size: 12px; cursor: pointer; }
  .toast {
    position: fixed; left: 50%; bottom: 30px; transform: translateX(-50%);
    z-index: 2147483647; padding: 8px 18px; border-radius: 20px;
    background: rgba(15,23,42,.92); color: #7dd3fc; font-size: 12.5px;
    opacity: 0; pointer-events: none; transition: opacity .25s;
  }
  .toast.show { opacity: 1; }
</style>
<button class="fab" title="DevTools 工具箱">工具</button>
<div class="panel">
  <div class="head"><span>DevTools 工具箱</span><button class="close" title="关闭">×</button></div>
  <div class="row"><label><input type="checkbox" class="opt-img" checked> 下载页面时内联图片</label></div>
  <div class="body"></div>
  <div class="out"></div>
</div>
<div class="toast"></div>`;

  var $ = function (sel) { return root.querySelector(sel); };
  var panel = $('.panel'), out = $('.out'), toastEl = $('.toast');

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }

  // 结果渲染：对象数组 → 表格；普通对象 → 键值表；字符串 → 文本
  function show(data) {
    if (data == null) { out.innerHTML = ''; return; }
    if (typeof data === 'string') { out.textContent = data; return; }
    var rows = Array.isArray(data) ? data : [data];
    if (!rows.length) { out.textContent = '(空结果)'; return; }
    var keys = [];
    rows.forEach(function (r) {
      Object.keys(r).forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); });
    });
    var html = '<table><thead><tr>' + keys.map(function (k) { return '<th>' + esc(k) + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      html += '<tr>' + keys.map(function (k) { return '<td>' + esc(r[k] == null ? '' : r[k]) + '</td>'; }).join('') + '</tr>';
    });
    out.innerHTML = html + '</tbody></table>';
  }

  function run(name, fn) {
    return function () {
      try {
        var ret = fn();
        if (ret && typeof ret.then === 'function') {
          ret.catch(function (e) { toast(name + ' 失败'); out.textContent = String(e); });
        }
      } catch (e) {
        toast(name + ' 出错');
        out.textContent = String(e && e.stack || e);
      }
    };
  }

  /* ================================================================
   * 2. 功能实现（改编自 chrome-snippets 的 24 个片段）
   * ================================================================ */

  var F = {
    /* ---- 表单与数据 ---- */
    formControls: function () {
      var rows = [].map.call(document.querySelectorAll('input, select, textarea'), function (el) {
        return { type: el.type, name: el.name, id: el.id, value: el.value, required: el.required };
      });
      show(rows);
      toast('共 ' + rows.length + ' 个表单控件');
    },
    plainForms: function () {
      var n = 0;
      ['maxlength', 'required', 'min', 'max', 'pattern', 'step'].forEach(function (attr) {
        document.querySelectorAll('[' + attr + ']').forEach(function (el) { el.removeAttribute(attr); n++; });
      });
      ['tel', 'url', 'email', 'datetime', 'date', 'month', 'week', 'time', 'datetime-local', 'number', 'range', 'color'].forEach(function (t) {
        document.querySelectorAll('input[type=' + t + ']').forEach(function (el) { el.type = 'text'; n++; });
      });
      toast('已移除 ' + n + ' 处表单限制');
    },
    showPasswords: function () {
      var n = 0;
      document.querySelectorAll('input[type=password]').forEach(function (el) { el.type = 'text'; n++; });
      toast(n ? '已显示 ' + n + ' 个密码框明文' : '页面没有密码框');
    },
    cookies: function () {
      var rows = document.cookie.split(';').filter(function (c) { return c.trim(); }).map(function (c) {
        var i = c.indexOf('=');
        return { name: c.slice(0, i).trim(), value: c.slice(i + 1).trim() };
      });
      show(rows);
      toast(rows.length + ' 条可读 Cookie（HttpOnly 不可见）');
    },
    queryParams: function () {
      var q = {};
      new URLSearchParams(location.search).forEach(function (v, k) { q[k] = v; });
      show(q);
      toast('已解析查询参数');
    },

    /* ---- 样式与脚本 ---- */
    allColors: function () {
      var props = ['background-color', 'color', 'border-top-color'];
      var map = {};
      var els = document.querySelectorAll('*');
      var limit = Math.min(els.length, 5000); // 大页面截断防卡
      for (var i = 0; i < limit; i++) {
        var cs = getComputedStyle(els[i]);
        props.forEach(function (p) {
          var c = cs[p];
          if (!c || c === 'rgba(0, 0, 0, 0)') return;
          if (!map[c]) map[c] = { color: c, count: 0 };
          map[c].count++;
        });
      }
      var rows = Object.keys(map).map(function (c) {
        return { 色值: c, 次数: map[c].count };
      }).sort(function (a, b) { return b.次数 - a.次数; });
      show(rows.slice(0, 100));
      toast('共 ' + rows.length + ' 种颜色' + (els.length > limit ? '（已截断取样）' : ''));
    },
    cssReload: function () {
      var n = 0;
      document.querySelectorAll('link[rel=stylesheet]').forEach(function (link) {
        var url = link.href.replace(/[?&]t=\d+/, '');
        link.href = url + (url.indexOf('?') > -1 ? '&' : '?') + 't=' + Date.now();
        n++;
      });
      toast('已重载 ' + n + ' 个样式表');
    },
    insertCss: function () {
      var css = prompt('输入要注入的 CSS：', 'body { outline: 2px solid red; }');
      if (!css) return;
      var tag = document.createElement('style');
      tag.textContent = css;
      tag.dataset.tmk = 'injected';
      document.head.appendChild(tag);
      toast('CSS 已注入（刷新页面还原）');
    },
    jquerify: function () {
      if (window.jQuery) { toast('页面已有 jQuery ' + window.jQuery.fn.jquery); return; }
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js';
      s.onload = function () { toast('jQuery ' + window.jQuery.fn.jquery + ' 注入完成'); };
      s.onerror = function () { toast('jQuery 加载失败（需联网）'); };
      document.head.appendChild(s);
    },
    logGlobals: function () {
      var iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      document.body.appendChild(iframe);
      var clean = {};
      Object.getOwnPropertyNames(iframe.contentWindow).forEach(function (k) { clean[k] = 1; });
      var rows = Object.getOwnPropertyNames(window)
        .filter(function (k) { return !clean[k]; })
        .map(function (k) { return { 全局变量: k, 类型: typeof window[k] }; });
      iframe.remove();
      show(rows.slice(0, 200));
      toast('发现 ' + rows.length + ' 个页面自定义全局变量');
    },

    /* ---- 页面与网络 ---- */
    showHeaders: function () {
      toast('请求响应头中…');
      return fetch(location.href, { method: 'HEAD', credentials: 'include' }).then(function (r) {
        var obj = {};
        r.headers.forEach(function (v, k) { obj[k] = v; });
        show(obj);
        toast('响应头已输出');
      });
    },
    cacheBuster: function () {
      var t = Date.now(), n = 0;
      document.querySelectorAll('script[src], link[href]').forEach(function (el) {
        var url = el.src || el.href;
        var next = url + (url.indexOf('?') > -1 ? '&' : '?') + 't=' + t;
        if (el.src) el.src = next; else el.href = next;
        n++;
      });
      toast('已为 ' + n + ' 个资源加时间戳 t=' + t);
    },
    pickImageDataURL: function () {
      toast('请点击页面中的任意图片（Esc 取消）');
      function onKey(e) { if (e.key === 'Escape') cleanup(); }
      function cleanup() {
        document.removeEventListener('click', onClick, true);
        document.removeEventListener('keydown', onKey, true);
      }
      function onClick(e) {
        cleanup();
        e.preventDefault(); e.stopPropagation();
        var img = e.target;
        if (!img || img.tagName !== 'IMG') { toast('点到的不是图片'); return; }
        fetchDataURL(img.currentSrc || img.src).then(function (dataURL) {
          return copyText(dataURL).then(function () {
            toast('dataURL 已复制（' + Math.round(dataURL.length / 1024) + ' KB）');
            out.textContent = dataURL.slice(0, 300) + (dataURL.length > 300 ? '\n…（已截断，完整内容在剪贴板）' : '');
          });
        }).catch(function (err) { out.textContent = String(err); });
      }
      document.addEventListener('click', onClick, true);
      document.addEventListener('keydown', onKey, true);
    },
    unlock: function () {
      ['contextmenu', 'selectstart', 'copy', 'cut', 'dragstart'].forEach(function (ev) {
        document.addEventListener(ev, function (e) { e.stopImmediatePropagation(); }, true);
      });
      document.oncontextmenu = document.onselectstart = document.oncopy = null;
      if (document.body) document.body.style.userSelect = 'auto';
      toast('右键 / 复制 / 选中限制已解除');
    },

    /* ---- DOM 与控制台 ---- */
    domCount: function () {
      var tags = {};
      document.querySelectorAll('*').forEach(function (el) { tags[el.tagName] = (tags[el.tagName] || 0) + 1; });
      var rows = Object.keys(tags).map(function (k) { return { 标签: k, 数量: tags[k] }; })
        .sort(function (a, b) { return b.数量 - a.数量; }).slice(0, 15);
      show(rows);
      toast('总节点数 ' + document.querySelectorAll('*').length);
    },
    installConsoleSave: function () {
      console.save = function (data, filename) {
        if (!filename) filename = 'console.json';
        if (typeof data === 'object') data = JSON.stringify(data, null, 4);
        saveBlob(new Blob([data], { type: 'application/json' }), filename);
      };
      toast('已安装 console.save(data, filename)');
      out.textContent = '用法：在控制台执行 console.save(任意对象, "data.json")';
    },
    cleanUrl: function () {
      var u = new URL(location.href);
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
       'fbclid', 'gclid', 'mc_cid', '_openstat', 'yclid'].forEach(function (p) { u.searchParams.delete(p); });
      copyText(u.toString()).then(function () {
        out.textContent = u.toString();
        toast('干净链接已复制');
      });
    },

    /* ---- SEO / 无障碍 / 效率 ---- */
    seoAudit: function () {
      show({
        title: document.title,
        description: (document.querySelector('meta[name="description"]') || {}).content || '(无)',
        canonical: (document.querySelector('link[rel="canonical"]') || {}).href || '(无)',
        robots: (document.querySelector('meta[name="robots"]') || {}).content || '(无)',
        h1数量: document.querySelectorAll('h1').length,
        h2数量: document.querySelectorAll('h2').length
      });
      toast('SEO 审计完成');
    },
    altAudit: function () {
      var missing = 0;
      var rows = [].map.call(document.querySelectorAll('img'), function (img) {
        var alt = (img.alt || '').trim();
        if (!alt) missing++;
        return { src: (img.src || '').split('/').pop().slice(0, 60), alt: alt || '（缺失）', 宽: img.naturalWidth, 高: img.naturalHeight };
      });
      show(rows);
      toast(missing ? missing + ' 张图片缺少 alt' : '全部图片都有 alt');
    },
    focusOutline: (function () {
      var on = false, marked = [];
      return function () {
        if (on) {
          marked.forEach(function (el) { el.style.outline = ''; el.style.outlineOffset = ''; });
          marked = []; on = false;
          toast('已取消高亮');
        } else {
          document.querySelectorAll('a,button,input,select,textarea,[tabindex]:not([tabindex="-1"])').forEach(function (el) {
            el.style.outline = '3px solid red';
            el.style.outlineOffset = '2px';
            marked.push(el);
          });
          on = true;
          toast('已高亮 ' + marked.length + ' 个可聚焦元素，再点一次取消');
        }
      };
    })(),
    exportLocalStorage: function () {
      var ls = {};
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        ls[k] = localStorage.getItem(k);
      }
      show(ls);
      copyText(JSON.stringify(ls, null, 2)).then(function () { toast('localStorage JSON 已复制'); });
    },
    imageLinks: function () {
      var list = [];
      document.querySelectorAll('img').forEach(function (img) {
        if (img.src && list.indexOf(img.src) === -1) list.push(img.src);
      });
      show(list.map(function (s) { return { src: s }; }));
      copyText(list.join('\n')).then(function () { toast(list.length + ' 个图片链接已复制'); });
    },
    darkToggle: function () {
      var b = document.body;
      if (b.style.backgroundColor === 'rgb(26, 26, 26)') {
        b.style.backgroundColor = ''; b.style.color = '';
        toast('已恢复亮色');
      } else {
        b.style.backgroundColor = '#1a1a1a'; b.style.color = '#fff';
        toast('已切换简易暗色（刷新还原）');
      }
    },

    /* ---- 整页下载 ---- */
    downloadPage: function () {
      var inlineImg = $('.opt-img').checked;
      toast('正在打包页面…');
      out.textContent = '正在抓取资源…';

      var clone = document.documentElement.cloneNode(true);

      // 移除工具箱自身节点与脚本注入标记
      clone.querySelectorAll('#tmk-host, script[data-tmk], style[data-tmk]').forEach(function (n) { n.remove(); });

      // 保证相对路径资源仍能解析
      var base = clone.querySelector('base');
      if (!base) {
        base = document.createElement('base');
        base.href = location.href;
        clone.querySelector('head').insertBefore(base, clone.querySelector('head').firstChild);
      }

      var jobs = [];

      // 1) 外链样式表 → <style>
      clone.querySelectorAll('link[rel=stylesheet]').forEach(function (link) {
        var url = link.href;
        jobs.push(fetchText(url).then(function (css) {
          // 修正 CSS 内相对 url()，使其相对样式表自身路径解析
          css = css.replace(/url\((?!['"]?(?:data:|https?:|\/\/|#))/g, function (m) {
            return 'url("' + new URL('.', url).href;
          });
          var style = document.createElement('style');
          style.textContent = '/* 内联自 ' + url + ' */\n' + css;
          link.replaceWith(style);
        }).catch(function () { /* 失败的 link 保留，配合 <base> 联网时仍可加载 */ }));
      });

      // 2) 外链脚本 → 内联脚本
      clone.querySelectorAll('script[src]').forEach(function (script) {
        var url = script.src;
        jobs.push(fetchText(url).then(function (js) {
          var s = document.createElement('script');
          s.textContent = '/* 内联自 ' + url + ' */\n' + js.replace(/<\/script>/gi, '<\\/script>');
          script.replaceWith(s);
        }).catch(function () {}));
      });

      // 3) 图片 → dataURL（可选）
      if (inlineImg) {
        clone.querySelectorAll('img[src]').forEach(function (img) {
          var url = img.src;
          if (!url || url.indexOf('data:') === 0) return;
          jobs.push(fetchDataURL(url).then(function (dataURL) { img.src = dataURL; }).catch(function () {}));
        });
      }

      return Promise.all(jobs).then(function () {
        var html = '<!DOCTYPE html>\n' + clone.outerHTML;
        var name = (document.title || 'page').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) || 'page';
        saveBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), name + '.html');
        out.textContent = '已保存：' + name + '.html（' + Math.round(html.length / 1024) + ' KB）\n' +
          '说明：CSS/JS 已内联' + (inlineImg ? '，图片已转 dataURL' : '，图片未内联（取消勾选可开启）') +
          '；抓取失败的资源保留了原链接，联网打开仍可加载。';
        toast('页面已保存');
      });
    }
  };

  /* ================================================================
   * 3. 面板分组与按钮
   * ================================================================ */

  var GROUPS = [
    { name: '表单与数据', items: [
      ['表单控件一览', F.formControls],
      ['移除表单限制', F.plainForms],
      ['显示密码明文', F.showPasswords],
      ['查看 Cookie', F.cookies],
      ['解析 URL 参数', F.queryParams]
    ]},
    { name: '样式与脚本', items: [
      ['页面配色统计', F.allColors],
      ['重载样式表', F.cssReload],
      ['注入 CSS', F.insertCss],
      ['注入 jQuery', F.jquerify],
      ['全局变量泄漏', F.logGlobals]
    ]},
    { name: '页面与网络', items: [
      ['查看响应头', F.showHeaders],
      ['资源破缓存', F.cacheBuster],
      ['图片转 dataURL', F.pickImageDataURL],
      ['解除右键/复制限制', F.unlock]
    ]},
    { name: 'SEO / 无障碍 / 效率', items: [
      ['DOM 结构统计', F.domCount],
      ['安装 console.save', F.installConsoleSave],
      ['清理 URL 追踪参数', F.cleanUrl],
      ['SEO 快速审计', F.seoAudit],
      ['图片 Alt 审计', F.altAudit],
      ['高亮可聚焦元素', F.focusOutline],
      ['导出 localStorage', F.exportLocalStorage],
      ['提取图片链接', F.imageLinks],
      ['明暗切换', F.darkToggle]
    ]},
    { name: '整页保存', items: [
      ['下载完整页面（内联 CSS/JS）', F.downloadPage, 'warn']
    ]}
  ];

  var body = $('.body');
  GROUPS.forEach(function (g) {
    var div = document.createElement('div');
    div.className = 'group';
    var p = document.createElement('p');
    p.textContent = g.name;
    var btns = document.createElement('div');
    btns.className = 'btns';
    g.items.forEach(function (item) {
      var b = document.createElement('button');
      b.textContent = item[0];
      if (item[2]) b.className = item[2];
      b.addEventListener('click', run(item[0], item[1]));
      btns.appendChild(b);
    });
    div.appendChild(p);
    div.appendChild(btns);
    body.appendChild(div);
  });

  $('.fab').addEventListener('click', function () { panel.classList.toggle('open'); });
  $('.close').addEventListener('click', function () { panel.classList.remove('open'); });
  document.addEventListener('keydown', function (e) {
    if (e.altKey && (e.key === 't' || e.key === 'T')) panel.classList.toggle('open');
  });
})();
