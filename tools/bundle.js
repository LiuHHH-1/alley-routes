/* =============================================================
 * 把 index.html + css + js 打成一个单文件 dist/巷陌航线.html
 * 方便直接发到手机 / 微信里打开，不依赖任何服务器。
 *
 * 用法：node tools/bundle.js
 * ============================================================= */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist', '巷陌航线.html');

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// CSS
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, function (_, href) {
  const css = fs.readFileSync(path.join(ROOT, href), 'utf8');
  return '<style>\n' + css + '\n</style>';
});

// JS（按出现顺序内联）
html = html.replace(/<script src="([^"]+)"><\/script>/g, function (_, src) {
  const js = fs.readFileSync(path.join(ROOT, src), 'utf8');
  return '<script>\n/* ===== ' + src + ' ===== */\n' + js + '\n</script>';
});

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html, 'utf8');

const kb = (fs.statSync(OUT).size / 1024).toFixed(1);
console.log('✓ ' + path.relative(ROOT, OUT) + '  ' + kb + ' KB');
