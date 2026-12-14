/* =============================================================
 * 关卡评审：单航线模型下的难度体检
 * 用法：node tools/review_levels.js
 * ============================================================= */
'use strict';
const path = require('path');
const MC = require(path.join(__dirname, '..', 'js', 'core.js'));
require(path.join(__dirname, '..', 'js', 'levels.js'));

const levels = MC.LEVELS || [];
if (!levels.length) { console.error('没有关卡'); process.exit(2); }

console.log('关 名称        商铺  接了  Opt  代价  预算 预算/代价 三星 通关 诊断');
console.log('-- ---------- ----  ----  ---  ----  ---- --------- ---- ---- ----');

levels.forEach(d => {
  const lv = MC.parseLevel(d);
  const visited = (d.bestShops || []).length;
  const ratio = (lv.budget / (d.optCost || 1)).toFixed(2);
  const notes = [];
  if (visited >= lv.shops.length) notes.push('最优解接了全部商铺（没有取舍）');
  if (lv.budget / (d.optCost || 1) > 1.7) notes.push('预算过松');
  if (d.opt <= 0) notes.push('收益不健康');
  if (lv.shops.length < 3) notes.push('商铺太少');
  const three = Math.round(lv.alpha * d.opt);
  const pass = Math.round((lv.alpha - 0.20) * d.opt);

  console.log([
    String(d.id).padStart(2),
    String(d.name).padEnd(10),
    String(lv.shops.length).padStart(4),
    String(visited).padStart(5),
    String(d.opt).padStart(4),
    String(d.optCost).padStart(5),
    String(lv.budget).padStart(5),
    String(ratio).padStart(9),
    String(three).padStart(4),
    String(pass).padStart(4),
    notes.join('；') || '✓'
  ].join(' '));
});

// 塌方关：检查塌方格是否压在最优路线上
console.log('\n塌方检查：');
levels.filter(d => d.collapse).forEach(d => {
  const lv = MC.parseLevel(d);
  const pathCells = new Set((d.bestPath || []).map(c => MC.cellIdx(lv, c)));
  const hit = (d.collapse.cells || []).filter(c => pathCells.has(MC.cellIdx(lv, c)));
  console.log('  第 ' + d.id + ' 关：塌方 ' + (d.collapse.cells || []).length +
    ' 格，其中 ' + hit.length + ' 格压在最优路线上' +
    (hit.length ? '  ⚠ 会把路线截断' : '  ✓'));
});
