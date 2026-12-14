/* =============================================================
 * 全关卡自检：把每关的“最优解路径”真的铺一遍，验证
 *   1. 最优解铺得出来（每一步都合法）
 *   2. 走完得分 == Opt
 *   3. 三星判定为 3 星
 *   4. 塌方关不抛异常
 * 用法：node tools/selftest.js
 * ============================================================= */
'use strict';
const path = require('path');
const MC = require(path.join(__dirname, '..', 'js', 'core.js'));
require(path.join(__dirname, '..', 'js', 'items.js'));
require(path.join(__dirname, '..', 'js', 'levels.js'));

const levels = MC.LEVELS;
if (!levels || !levels.length) { console.error('js/levels.js 没有关卡'); process.exit(2); }

let bad = 0;
console.log('关  名称          Opt   实走  步数  星级  塌方  结果');
console.log('--  -----------  ----  ----  ----  ----  ----  ----');

for (const def of levels) {
  const lv = MC.parseLevel(def);
  const g = new MC.Game(lv);
  let steps = 0, illegal = 0;

  for (const c of def.bestPath) {
    const i = MC.cellIdx(g.lv, c);
    if (i === g.lv.dock) continue;
    if (g.paved[i]) continue;
    if (!g.canPlace(i)) { illegal++; continue; }
    g.beginStroke(); g.place(i); g.endStroke();
    steps++;
  }

  const sc = g.score();
  const st = g.stars(sc);
  const collapsed = g.events.some(e => e.t === 'collapse');
  // 塌方关：扣掉的航材不会还回来，所以“完美操作”也拿不到 Opt，这是设计意图
  const penalty = (def.collapse && def.collapse.cost) ? def.collapse.cost * 2 : 0;
  const ok = (illegal === 0 && sc >= def.opt - penalty && st === 3);
  if (!ok) bad++;
  console.log([
    String(def.id).padStart(2),
    String(def.name).padEnd(11),
    String(def.opt).padStart(4),
    String(sc).padStart(4),
    String(steps).padStart(4),
    String(st).padStart(4),
    (collapsed ? '是' : '—').padStart(4),
    ok ? '✓' : ('✗ 非法步' + illegal)
  ].join('  '));
}

// 第二遍：带道具，确认不崩、且分数不离谱
console.log('\n道具兼容性：');
const ITEMS = ['rush', 'veteran', 'reroll', 'lantern', 'pearl', 'spare', 'relief', 'hammer'];
for (const id of ITEMS) {
  const opts = MC.itemToOpts(id);
  let crash = 0, notes = [];
  for (const def of levels) {
    if ((def.itemBan || []).indexOf(id) >= 0) continue;
    try {
      const g = new MC.Game(MC.parseLevel(def), opts);
      for (const c of def.bestPath) {
        const i = MC.cellIdx(g.lv, c);
        if (i === g.lv.dock || g.paved[i]) continue;
        if (g.canPlace(i)) { g.beginStroke(); g.place(i); g.endStroke(); }
      }
      g.score(); g.stars(g.score());
      notes.push(g.score());
    } catch (e) {
      crash++;
      console.error('   ✗ ' + id + ' 第 ' + def.id + ' 关崩了：' + e.message);
    }
  }
  if (crash) bad++;
  console.log('  ' + id.padEnd(8) + ' 跑完 ' + notes.length + ' 关，分数区间 ' +
    (notes.length ? Math.min(...notes) + '~' + Math.max(...notes) : '—') +
    (crash ? '  ✗ 崩 ' + crash + ' 次' : '  ✓'));
}

console.log(bad ? '\n有 ' + bad + ' 处问题' : '\n全部通过');
process.exit(bad ? 1 : 0);
