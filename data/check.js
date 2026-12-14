/* 关卡设计草稿诊断：读 data/candidates.js，逐关求解 + 体检 + 画路线
 * 用法：node data/check.js [关号]
 */
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
const MC = require(path.join(ROOT, 'js', 'core.js'));
const { solve, validate } = require(path.join(ROOT, 'tools', 'solve.js'));
const defs = require(path.join(__dirname, 'candidates.js'));

const SPEC = {
  1: { alpha: 0.70, tickets: Infinity, type: 'normal' },
  2: { alpha: 0.72, tickets: Infinity, type: 'normal' },
  3: { alpha: 0.74, tickets: Infinity, type: 'normal' },
  4: { alpha: 0.74, tickets: 3, type: 'obstacle' },
  5: { alpha: 0.76, tickets: Infinity, type: 'normal' },
  6: { alpha: 0.78, tickets: Infinity, type: 'normal' },
  7: { alpha: 0.78, tickets: 3, type: 'obstacle' },
  8: { alpha: 0.82, tickets: Infinity, type: 'normal' },
  9: { alpha: 0.84, tickets: Infinity, type: 'normal' },
  10: { alpha: 0.84, tickets: 2, type: 'obstacle' },
  11: { alpha: 0.88, tickets: Infinity, type: 'normal' },
  12: { alpha: 0.90, tickets: 0, type: 'obstacle' }
};

const pad = (v, n) => String(v).padStart(n);
const only = process.argv[2] ? Number(process.argv[2]) : null;

function portalPairs(lv, def) {
  const H = lv.H; let pairs = 0;
  for (let z = 0; z + 1 < lv.L; z++)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < lv.W; x++) {
        const a = (def.layers[z].rows[y] || '')[x] || ' ';
        const b = (def.layers[z + 1].rows[y] || '')[x] || ' ';
        if (a === '%' && b === '%') pairs++;
      }
  return pairs;
}

function directedReach(lv) {
  const seen = new Uint8Array(lv.n); const q = [lv.dock]; seen[lv.dock] = 1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    for (const j of MC.neighbors(lv, i)) {
      if (seen[j] || !MC.entryOK(lv, i, j)) continue;
      seen[j] = 1; q.push(j);
    }
  }
  return seen;
}

function sameLayerReach(lv, z) {
  const seen = new Uint8Array(lv.n);
  if (MC.zOf(lv, lv.dock) !== z) return seen;
  const start = MC.idxOf(lv, z, MC.yOf(lv, lv.dock), MC.xOf(lv, lv.dock));
  seen[start] = 1; const q = [start];
  for (let h = 0; h < q.length; h++) {
    const i = q[h], y = MC.yOf(lv, i), x = MC.xOf(lv, i);
    for (const d of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + d[0], ny = y + d[1];
      if (nx < 0 || nx >= lv.W || ny < 0 || ny >= lv.H) continue;
      const j = MC.idxOf(lv, z, ny, nx);
      if (seen[j] || !MC.passable(lv, j) || !MC.entryOK(lv, i, j)) continue;
      seen[j] = 1; q.push(j);
    }
  }
  return seen;
}

function render(def, lv, bestPath) {
  const route = new Set((bestPath || []).map(c => c.join(',')));
  const finalCell = bestPath && bestPath.length ? bestPath[bestPath.length - 1].join(',') : null;
  const out = [];
  for (let z = 0; z < lv.L; z++) {
    out.push('  层 ' + z + (z === MC.zOf(lv, lv.dock) ? '（码头层）' : '') + ':');
    for (let y = 0; y < lv.H; y++) {
      let line = '';
      for (let x = 0; x < lv.W; x++) {
        const ch = (def.layers[z].rows[y] || '')[x] || ' ';
        const key = [z, x, y].join(',');
        if (route.has(key)) {
          if (ch === '@') line += '@';
          else if (ch >= 'A' && ch <= 'Z') line += ch.toLowerCase();
          else if (ch === '%') line += 'P';
          else line += (key === finalCell ? 'X' : 'o');
        } else {
          line += ch;
        }
      }
      out.push('   ' + y + ' |' + line + '|');
    }
  }
  return out.join('\n');
}

for (const def of defs) {
  if (only && def.id !== only) continue;
  const lv = MC.parseLevel(def);
  const spec = SPEC[def.id] || {};
  const warn = [];
  const totalW = lv.shops.reduce((a, s) => a + s.w, 0);

  if (def.alpha !== spec.alpha) warn.push('alpha 应为 ' + spec.alpha);
  if (def.tickets !== spec.tickets) warn.push('tickets 应为 ' + spec.tickets);
  if ((def.type || 'normal') !== spec.type) warn.push('type 应为 ' + spec.type);
  if (lv.W > 15) warn.push('宽 ' + lv.W + ' > 15');
  if (lv.H > 10) warn.push('高 ' + lv.H + ' > 10');
  if (lv.shops.length < 3 || lv.shops.length > 9) warn.push('商铺数 ' + lv.shops.length);
  def.layers.forEach((ly, zi) => {
    const lens = new Set(ly.rows.map(r => r.length));
    if (lens.size > 1) warn.push('第 ' + zi + ' 层行宽不一致: ' + [...lens].join('/') + '（parse 会补空格）');
  });

  let res = null, v = null, err = null;
  try {
    res = solve(lv);
    v = validate(lv, res);
    if (v.issues.length) warn.push('validate: ' + v.issues.join('；'));
  } catch (e) { err = e.message; warn.push('求解失败: ' + e.message); }

  // 超大预算下的“全图最优”，用来反推合理预算
  let hi = null;
  try {
    hi = solve(MC.parseLevel(Object.assign({}, def, { budget: 100000 })));
  } catch (e) { hi = null; }

  const opt = res ? res.opt : 0, c = res ? res.optCost : 0;
  const budget = lv.budget, ratio = c ? (budget / c) : 0;
  const three = Math.round(lv.alpha * opt), two = Math.round((lv.alpha - 0.1) * opt), pass = Math.round((lv.alpha - 0.2) * opt);

  // 死胡同商铺：度数 1
  const leafShops = lv.shops.filter(s => MC.neighbors(lv, s.idx).length <= 1).map(s => s.id);

  // 两层关：底层同层可达性
  let needLayer = [];
  if (lv.L > 1) {
    const r0 = sameLayerReach(lv, 0);
    needLayer = lv.shops.filter(s => MC.zOf(lv, s.idx) === 0 && !r0[s.idx]).map(s => s.id);
  }
  // 有向可达（单向）
  const dr = directedReach(lv);
  const notReach = lv.shops.filter(s => !dr[s.idx]).map(s => s.id);
  if (notReach.length) warn.push('单向规则下不可达: ' + notReach.join(','));

  // 塌方
  let collapseHit = [];
  if (def.collapse) {
    const hit = new Set((def.collapse.cells || []).map(a => a.join(',')));
    if (res) for (const cc of res.bestPath) {
      const key = cc[0] + ',' + cc[1] + ',' + cc[2];
      if (hit.has(key)) collapseHit.push(key);
    }
    if (collapseHit.length) warn.push('塌方格压在最优路径: ' + collapseHit.join(' '));
    if (c && lv.budget < c + (def.collapse.cost || 0)) warn.push('预算 < optCost+塌方扣费(' + ((def.collapse.cost || 0)) + ')');
  }

  // 机制检查
  const onewayCnt = lv.type_.filter(t => t === MC.T.ONEWAY).length;
  const narrowCnt = lv.type_.filter(t => t === MC.T.NARROW).length;
  const fogCnt = (def.fog || []).length;
  if (def.id === 5 || def.id === 7) {
    if (lv.L < 2) warn.push('需要两层');
    const pp = portalPairs(lv, def);
    if (pp < 2) warn.push('中转站对数 ' + pp + ' < 2');
    if (lv.L > 1 && !needLayer.length) warn.push('两层没有意义：底层同层全可达');
  }
  if (def.id === 6 && narrowCnt < 3) warn.push('窄巷太少 ' + narrowCnt);
  if (def.id === 7 && onewayCnt < 2) warn.push('单向格太少 ' + onewayCnt);
  if (def.id === 9 || def.id === 10) { if (fogCnt !== 2) warn.push('fog 应藏 2 家，现在 ' + fogCnt); }
  if (def.id === 11 && (!def.collapse || def.collapse.cost !== 0 || def.collapse.bury !== false)) warn.push('11 关塌方应 cost0 bury:false');
  if (def.id === 12 && (!def.collapse || def.collapse.cost !== 4 || def.collapse.bury !== true)) warn.push('12 关塌方应 cost4 bury:true');

  // 真机模拟铺 bestPath
  let sim = null, simMsg = '';
  if (res) {
    const g = new MC.Game(lv);
    let okAll = true;
    for (const cc of res.bestPath) {
      const i = MC.cellIdx(g.lv, cc);
      if (g.paved[i]) continue;
      if (!g.canPlace(i)) { okAll = false; break; }
      if (!g.place(i)) { okAll = false; break; }
    }
    if (!okAll) simMsg = '铺不出来（第 ' + g.totalPlaced + ' 格）';
    else {
      sim = g.score();
      const collapsePen = def.collapse && def.collapse.cost ? 2 * def.collapse.cost : 0;
      if (sim !== opt - collapsePen) simMsg = '模拟分 ' + sim + ' != opt-' + collapsePen;
    }
  }

  // ===== 打印 =====
  console.log('\n================ L' + def.id + ' ' + def.name + ' ================');
  console.log(`  ${lv.W}x${lv.H} 层${lv.L}  商铺${lv.shops.length}  总重${totalW}  奖励${lv.allBonus}  ` +
    `opt=${opt}  cost=${c}  budget=${budget} (${ratio.toFixed(2)}x)  三星${three}/二星${two}/通关${pass}` +
    (res ? `  路线[${res.bestShops.join('')}] ${res.bestPath.length}格` : ''));
  console.log('  死胡同商铺: ' + (leafShops.length ? leafShops.join(',') : '无') +
    '  单向' + onewayCnt + '格 窄巷' + narrowCnt + '格 fog' + fogCnt +
    (lv.L > 1 ? '  需换层商铺: ' + (needLayer.join(',') || '无(!)') : '') +
    (def.collapse ? '  塌方after' + def.collapse.after + ' cost' + def.collapse.cost + ' bury' + def.collapse.bury : ''));
  if (hi) console.log('  自由预算: opt=' + hi.opt + ' cost=' + hi.optCost + ' 全铺[' + hi.bestShops.join('') + ']' +
    (res ? '   | 收紧后损失=' + (hi.opt - res.opt) : ''));
  console.log('  模拟: ' + (sim == null ? '失败' : sim) + (simMsg ? ' ⚠ ' + simMsg : ''));
  if (warn.length) console.log('  ⚠ ' + warn.join('\n  ⚠ '));
  else console.log('  ✅ 无告警');
  if (res) console.log(render(def, lv, res.bestPath));
  if (res) console.log('  路线: ' + res.bestPath.map(c => 'L' + c[0] + '(' + c[1] + ',' + c[2] + ')').join(' '));
}
