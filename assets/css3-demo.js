/*!
 * css3-demo.js — CSS3 系列教学页的公共脚本
 * 1. 把每个示例的真实源码填进代码块
 * 2. 点击代码块复制一份完整可运行的 HTML
 */
(function () {
	'use strict';

	document.querySelectorAll('.demo').forEach(function (card) {
		var body = card.querySelector('.demo-body');
		var code = card.querySelector('code');
		var box = card.querySelector('.codebox');
		var h4 = card.querySelector('h4');
		if (!body || !code || !box || !h4) return;

		var title = h4.textContent.trim();
		code.textContent = body.innerHTML.trim();

		box.addEventListener('click', function () {
			var doc = '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
				'<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
				'<title>' + title + '</title>\n<style>\n' +
				'*{box-sizing:border-box}\n' +
				'body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f3f5f7;font-family:"Segoe UI","Microsoft YaHei",sans-serif;}\n' +
				'</style>\n</head>\n<body>\n' + body.innerHTML.trim() + '\n</body>\n</html>';
			copyText(doc, function () { showToast('已复制完整代码，保存为 .html 即可运行'); });
		});
	});

	var toastTimer;
	function showToast(msg) {
		var t = document.getElementById('toast');
		if (!t) return;
		t.textContent = msg;
		t.style.opacity = 1;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(function () { t.style.opacity = 0; }, 1600);
	}
	function legacyCopy(text) {
		var ta = document.createElement('textarea');
		ta.value = text;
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
})();
