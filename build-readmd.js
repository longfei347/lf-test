/**
 * build-readmd.js — 为 readmd.html 准备数据
 * 扫描 docs/ 下所有 .md，生成：
 *   docs/md-index.json  —— 文件清单（供本地服务器模式实时读取）
 *   docs/md-bundle.js   —— 内嵌全文（供 file:// 双击直接打开）
 * 用法：node build-readmd.js
 */
const fs = require('fs');
const path = require('path');

const root = __dirname;
const docsDir = path.join(root, 'docs');

function collect(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) { result.push(...collect(abs)); continue; }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
    const stat = fs.statSync(abs);
    const rel = path.relative(root, abs).replaceAll(path.sep, '/');
    result.push({
      path: rel,
      name: rel.replace(/^docs\//, ''),
      size: stat.size,
      mtime: stat.mtime.toISOString().slice(0, 10),
      content: fs.readFileSync(abs, 'utf8'),
    });
  }
  return result;
}

const files = collect(docsDir)
  .sort((a, b) => b.mtime.localeCompare(a.mtime) || a.name.localeCompare(b.name, 'zh-CN'));

/* 用本地时间，避免显示成 UTC */
const now = new Date();
const pad = (value) => String(value).padStart(2, '0');
const generatedAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

fs.writeFileSync(
  path.join(docsDir, 'md-index.json'),
  JSON.stringify({ generatedAt, files: files.map(({ content, ...rest }) => rest) }, null, 2),
  'utf8'
);

fs.writeFileSync(
  path.join(docsDir, 'md-bundle.js'),
  `/* 由 build-readmd.js 生成，勿手改。重新生成：node build-readmd.js */\nwindow.__MD_BUNDLE__ = ${JSON.stringify({ generatedAt, files }, null, 0)};\n`,
  'utf8'
);

console.log(`readmd 数据已生成：${files.length} 个 md 文件`);
files.forEach((file) => console.log(`  ${file.path}  (${(file.size / 1024).toFixed(1)} KB, ${file.mtime})`));
