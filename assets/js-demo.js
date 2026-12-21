/*!
 * js-demo.js — JS / Web API 系列教学页的公共脚本
 * 1. 执行页面里 type="text/js-demo" 的示例脚本（data-for 指向卡片 id）
 * 2. 把示例的 HTML + CSS + JS 填进代码块
 * 3. 点击代码块复制一份完整可独立运行的 HTML
 *
 * 约定：
 * <section class="demo" id="fa1">
 *   <div class="demo-body">…</div>
 *   <pre class="codebox"><code></code></pre>
 * </section>
 * <style data-for="fa1">…</style>
 * <script type="text/js-demo" data-for="fa1">…</script>
 */
(function () {
	'use strict';

	var toastTimer;
	function showToast(msg) {
		var t = document.getElementById('toast');
		if (!t) return;
		t.textContent = msg;
		t.style.opacity = 1;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(function () { t.style.opacity = 0; }, 1800);
	}
	function legacyCopy(text) {
		var ta = document.createElement('textarea');
		ta.value = text;
		ta.setAttribute('readonly', '');
		ta.style.position = 'fixed';
		ta.style.left = '-9999px';
		document.body.appendChild(ta);
		ta.select();
		try { document.execCommand('copy'); } catch (e) {}
		document.body.removeChild(ta);
	}
	function copyText(text, done) {
		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text); done(); });
		} else {
			legacyCopy(text);
			done();
		}
	}

	/* 0. 有 <template class="demo-src"> 的卡片：用它作为唯一源码，渲染到 .demo-body
	   框架示例（Vue/React）挂载后 innerHTML 会被改写，源码必须另外保存一份 */
	document.querySelectorAll('.demo').forEach(function (card) {
		var tpl = card.querySelector('template.demo-src');
		var body = card.querySelector('.demo-body');
		if (tpl && body) body.innerHTML = tpl.innerHTML;
	});

	/* 1. 逐个执行示例脚本 */
	document.querySelectorAll('script[type="text/js-demo"]').forEach(function (el) {
		try {
			(new Function(el.textContent))();
		} catch (err) {
			console.error('[js-demo] 示例 ' + (el.dataset.for || '(未命名)') + ' 运行出错：', err);
		}
	});

	/* 2. 填充代码并绑定复制 */
	document.querySelectorAll('.demo').forEach(function (card) {
		var id = card.id;
		var body = card.querySelector('.demo-body');
		var code = card.querySelector('.codebox code');
		var box = card.querySelector('.codebox');
		if (!body || !code || !box || !id) return;

		var styleEl = document.querySelector('style[data-for="' + id + '"]');
		var scriptEl = document.querySelector('script[data-for="' + id + '"]');
		var srcTpl = card.querySelector('template.demo-src');
		var html = (srcTpl ? srcTpl.innerHTML : body.innerHTML).trim();
		var css = styleEl ? styleEl.textContent.trim() : '';
		var js = scriptEl ? scriptEl.textContent.trim() : '';
		var title = (card.querySelector('h4') || {}).textContent || '示例';
		var libs = (scriptEl && scriptEl.dataset.libs ? scriptEl.dataset.libs : '')
			.split(',').map(function (s) { return s.trim(); }).filter(Boolean);

		var shown = libs.length ? '<!-- 依赖：' + libs.join('、') + ' -->\n' : '';
		shown += '<!-- HTML -->\n' + html;
		if (css) shown += '\n\n/* CSS */\n' + css;
		if (js) shown += '\n\n// JS\n' + js;
		code.textContent = shown;

		box.addEventListener('click', function () {
			var doc = '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
				'<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
				'<title>' + title.replace(/<[^>]+>/g, '').trim() + '</title>\n<style>\n' +
				'*{box-sizing:border-box}\n' +
				'body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f3f5f7;font-family:"Segoe UI","Microsoft YaHei",sans-serif;color:#1e293b;}\n' +
				'.demo-body{width:100%;}\n' + BASE_CSS + '\n' +
				css + '\n</style>\n</head>\n<body>\n' +
				'<div class="demo-body">\n' + html + '\n</div>\n' +
				(libs.length ? libs.map(function (l) { return '<script src="' + l + '"><\/script>\n'; }).join('') : '') +
				(js ? '<script>\n' + js + '\n<\/script>\n' : '') +
				'</body>\n</html>';
			copyText(doc, function () { showToast('已复制完整代码，保存为 .html 即可运行'); });
		});
	});

	/* 复制出去时补齐页面公共控件的样式，保证独立可运行 */
	var BASE_CSS = [
		':root{--accent:#4f6ef7}',
		'.jd-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px;width:100%}',
		'.jd-btn{padding:6px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#334155;font:13px/1.5 "Segoe UI","Microsoft YaHei",sans-serif;cursor:pointer}',
		'.jd-btn:hover{border-color:#4f6ef7;color:#4f6ef7}.jd-btn:disabled{opacity:.5;cursor:not-allowed}',
		'.jd-btn.primary{border-color:#4f6ef7;background:#4f6ef7;color:#fff}.jd-btn.primary:hover{filter:brightness(1.08);color:#fff}',
		'.jd-input,.jd-select{padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#1e293b;font:13px/1.5 "Segoe UI","Microsoft YaHei",sans-serif;outline:none}',
		'.jd-input:focus,.jd-select:focus{border-color:#4f6ef7;box-shadow:0 0 0 3px rgba(79,110,247,.12)}',
		'.jd-note{margin:10px 0 0;padding:8px 12px;border-left:3px solid #4f6ef7;border-radius:0 6px 6px 0;background:#eef4ff;color:#35518b;font-size:12.5px;line-height:1.7}',
		'.jd-note.warn{border-left-color:#ef4444;background:#fef2f2;color:#991b1b}',
		'.jd-canvas{display:block;max-width:100%;border-radius:10px;background:#0f172a}',
		'.jd-tag{padding:1px 8px;border:1px solid #c7d2fe;border-radius:20px;background:#eef2ff;color:#4338ca;font:11px/1.8 "Segoe UI","Microsoft YaHei",sans-serif;font-weight:400;white-space:nowrap}',
		'.jd-output{width:100%;min-height:40px;padding:10px 12px;border:1px solid #e4e9f1;border-radius:8px;background:#fff;color:#334155;font:12.5px/1.7 Consolas,"Courier New",monospace;white-space:pre-wrap;word-break:break-word}'
	].join('\n');
})();
