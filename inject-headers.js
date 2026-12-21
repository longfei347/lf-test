/**
 * inject-headers.js — 把 demo-header.js 横幅批量注入所有练习页
 * 用法：node inject-headers.js
 * 幂等：已注入的页面自动跳过；非 UTF-8 文件自动跳过并列出。
 * 回滚：git checkout -- .  即可撤销全部注入。
 */
const fs = require('fs');
const path = require('path');

const root = __dirname;
const manifest = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, 'demo-catalog.json'), 'utf8'));
  } catch (error) {
    console.error('读取 demo-catalog.json 失败:', error.message);
    process.exit(1);
  }
})();
const metaMap = new Map(manifest.demos.map((item) => [item.path.replace(/\\/g, '/'), item]));

/* 不注入横幅的页面：顶部已有自己的导航，注了会打架 */
const skipFiles = new Set(['index.html', 'readmd.html']);

const injected = [];
const skippedExisting = [];
const skippedEncoding = [];
const noMeta = [];

function walk(dir, depth) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.relative(root, abs).replaceAll(path.sep, '/');
    if (entry.isDirectory()) { walk(abs, depth + 1); continue; }
    if (!entry.isFile() || !entry.name.endsWith('.html') || skipFiles.has(rel)) continue;

    let source;
    try { source = fs.readFileSync(abs, 'utf8'); } catch (error) { skippedEncoding.push(rel); continue; }
    if (source.includes('\uFFFD')) { skippedEncoding.push(rel); continue; }
    if (source.includes('data-demo-header')) { skippedExisting.push(rel); continue; }

    const meta = metaMap.get(rel);
    if (!meta) noMeta.push(rel);

    const title = (meta && meta.title) || entry.name.replace(/\.html$/, '');
    const desc = (meta && meta.desc) || '';
    const tags = ((meta && meta.tags) || []).join('|');
    const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const prefix = '../'.repeat(depth);
    const snippet = `<script src="${prefix}assets/demo-header.js" data-demo-header data-title="${esc(title)}"${desc ? ` data-desc="${esc(desc)}"` : ''}${tags ? ` data-tags="${esc(tags)}"` : ''}></script>\n`;

    const bodyMatches = [...source.matchAll(/<\/body>/gi)];
    const htmlMatch = /<\/html>/i.exec(source);
    let next;
    if (bodyMatches.length > 0) {
      /* 正常情况：插到 </body> 前 */
      const at = bodyMatches[bodyMatches.length - 1].index;
      next = source.slice(0, at) + snippet + source.slice(at);
    } else if (htmlMatch) {
      /* 没有 </body> 的老页面：插到 </html> 前，保证标签嵌套合法 */
      next = source.slice(0, htmlMatch.index) + snippet + source.slice(htmlMatch.index);
    } else {
      next = source + snippet;
    }
    fs.writeFileSync(abs, next, 'utf8');
    injected.push(rel);
  }
}

walk(root, 0);

console.log(`注入完成：${injected.length} 个页面`);
if (skippedExisting.length) console.log(`已有横幅跳过 ${skippedExisting.length} 个`);
if (skippedEncoding.length) console.log(`非 UTF-8 编码跳过 ${skippedEncoding.length} 个: ${skippedEncoding.join(', ')}`);
if (noMeta.length) console.log(`缺少元数据(仅显示文件名) ${noMeta.length} 个: ${noMeta.join(', ')}`);
