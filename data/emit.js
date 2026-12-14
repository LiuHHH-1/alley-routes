/* 从 data/candidates.js 生成 js/levels.src.js（带汇总表表头）
 * 用法：node data/emit.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const MC = require(path.join(ROOT, 'js', 'core.js'));
const { solve, validate } = require(path.join(ROOT, 'tools', 'solve.js'));
const defs = require(path.join(__dirname, 'candidates.js'));

const NOTES = {
  1: '一条走廊 + 两处死胡同小凹（教「点格子退回」）。预算极松：沿走廊走到 C 即三星，绕进小凹 1~2 格仍是三星。',
  2: '第一个「Y 形」岔路：两条弧一样长，上弧 A=26 / 下弧 B=12，权重差 14；选错弧只到二星。',
  3: '两张菱形岔路：+2 格的上弧换 A/B 两家铺；最后的菱形贴着地图边缘，可从另一侧绕回把 D/E 一起收下——每多一格扣 2 分。',
  4: '预算 = 最优代价 + 2：三张菱形各藏一家铺（A/B/C），加主街 D/E 共 5 家；全接要 21 材，只留 2 格容错，走错一条远弧就接不完。',
  5: '两层 + 中转站：底层左右两区断开，只能从上层的两条天桥之一过去（近桥 B=16 / 远桥多 4 格却拿 E=26）。',
  6: '窄巷按 2/3 格计价：后街 3 家铺藏在窄巷后面（1 格 \'3\' 门 + 2 格 \'2\' 巷，共多花 7 材），主街 2 家铺只按 1 材/格算。',
  7: '单向天桥：东桥只能东行、西桥只能西行；必须先过东桥、逛完右区，再从西桥折回拿最高价的 F。',
  8: '旺铺与冷铺 + 全连奖励 25：三张菱形各藏一两家铺（25/22/18/12/6/15/5），全连才有 25 奖励。',
  9: '迷雾藏 A/B 两家（就在同一个岔路的两条弧上）：不花 1 材侦察，就只能凭感觉赌方向。',
  10: '断墙 + 迷雾：中间整堵墙把主街截断，上下两条绕墙路各藏一家迷雾铺，选完还得把东侧 4 家收干净。',
  11: '塌方（cost 0，bury:false，第 9 格触发）：塌方格全在两张菱形的「近路」上，最优解走远弧、永远碰不到。',
  12: '塌方（cost 4，bury:true，第 8 格触发）：埋铺会当场截断航路；预算 27 = 最优 22 + 4 塌方扣费 + 1 容错。'
};

function q(s) { return "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'"; }
function val(v) {
  if (v === Infinity) return 'Infinity';
  if (typeof v === 'string') return q(v);
  if (Array.isArray(v)) return '[' + v.map(val).join(', ') + ']';
  if (v && typeof v === 'object') return '{ ' + Object.keys(v).map(k => k + ': ' + val(v[k])).join(', ') + ' }';
  return String(v);
}

function rowsBlock(rows, indent) {
  return rows.map(r => indent + q(r)).join(',\n');
}

function defBlock(def) {
  const L = [];
  L.push('  {');
  L.push('    id: ' + def.id + ', name: ' + q(def.name) + ', subtitle: ' + q(def.subtitle) + ', type: ' + q(def.type) + ',');
  L.push('    alpha: ' + def.alpha + ', tickets: ' + val(def.tickets) + ', budget: ' + def.budget + ', allBonus: ' + def.allBonus + ',');
  L.push('    layers: [');
  def.layers.forEach((ly, i) => {
    L.push('      { name: ' + q(ly.name) + ', rows: [');
    L.push(rowsBlock(ly.rows, '        '));
    L.push('      ] }' + (i < def.layers.length - 1 ? ',' : ''));
  });
  L.push('    ],');
  L.push('    shops: ' + val(def.shops) + ',');
  if (def.fog) L.push('    fog: ' + val(def.fog) + ',');
  if (def.collapse) L.push('    collapse: ' + val(def.collapse) + ',');
  L.push('    hintUses: ' + (def.hintUses == null ? 4 : def.hintUses) + (def.itemBan ? ',' : ''));
  if (def.itemBan) L.push('    itemBan: ' + val(def.itemBan));
  L.push('  }');
  return L.join('\n');
}

const rows = [];
const total = defs.length;
for (const def of defs) {
  const lv = MC.parseLevel(def);
  const res = solve(lv);
  const v = validate(lv, res);
  if (v.issues.length) { console.error('L' + def.id + ' 校验失败: ' + v.issues.join('；')); process.exit(1); }
  rows.push({
    def, lv, res, v,
    type: def.type === 'obstacle' ? '障碍' : '常规',
    ratio: (lv.budget / res.optCost).toFixed(2)
  });
}

const mech = {
  1: '走廊/凹槽',
  2: 'Y 形岔路',
  3: '双岔路·绕路',
  4: '预算压缩',
  5: '两层+中转站',
  6: '窄巷 2/3',
  7: '两层+单向桥',
  8: '权重差+全连 25',
  9: '迷雾×2',
  10: '迷雾×2+断墙',
  11: '塌方 cost0',
  12: '塌方 cost4'
};

// 中文按 2 列宽对齐
function wid(s) {
  let n = 0;
  for (const ch of String(s)) n += (ch.codePointAt(0) > 0x2e7f ? 2 : 1);
  return n;
}
function padR(s, w) { s = String(s); return s + ' '.repeat(Math.max(0, w - wid(s))); }
function padL(s, w) { s = String(s); return ' '.repeat(Math.max(0, w - wid(s))) + s; }
function cols(a) {
  const W = [3, 12, 4, 4, 4, 8, 5, 6, 6, 9, 16];
  return a.map((v, i) => ((i <= 2 || i === 10) ? padR(v, W[i]) : padL(v, W[i]))).join('  ');
}

const table = [
  '  ' + cols(['关', '名称', '类型', '商铺', 'Opt', '路线代价', '预算', '三星线', '通关线', '预算/代价', '机制']),
  '  ' + cols(['--', '------------', '----', '----', '---', '--------', '----', '------', '------', '---------', '----------------'])
].concat(rows.map(r => '  ' + cols([
  r.def.id,
  r.def.name,
  r.type,
  r.lv.shops.length,
  r.res.opt,
  r.res.optCost,
  r.lv.budget,
  r.v.t.three,
  r.v.t.pass,
  r.ratio,
  mech[r.def.id] || ''
]))).map(x => x.replace(/\s+$/, '')).join('\n');

const header = `/* =============================================================
 * 巷陌航线 —— 关卡数据 levels.src.js（人工设计；js/levels.js 由 tools/build_levels.js 自动生成）
 *
 * 规则版本：单航线（从码头出发一条不断开、不重复占格的路径，只能从末端续接）。
 *   得分 = 沿路接到的商铺权重和 − 2 × 路径代价 + 全连奖励；路径代价不含码头格。
 *   Opt / 路线代价 / bestPath 均由 tools/solve.js 现算（Held-Karp 状压 DP + Dijkstra）。
 *
 * 12 关汇总表（数值由 tools/solve.js 求出；alpha / tickets 严格按课程表）：
 *
${table}
 *
 * 难度曲线：
 *   - 第 1 关：一条走廊 + 两处死胡同小凹，预算 26 / 最优代价 19（≈1.37 倍），
 *     随便走都是三星，只教「拖拽铺路 / 点格子退回」。
 *   - 第 2 关起出现「两条岔路只能选一条」的菱形结构，预算收紧到只够一条合理路线
 *     （第 2 关 1.23 → 第 3 关 1.17 → 第 4 关 1.10 → 第 5 关 1.08 → 第 6 关 1.05）。
 *   - 第 7 关虽是障碍关（返工券 3 张），但地图大、要折返一次，留 2 格容错（1.07）。
 *   - 第 8 关起预算压到 optCost + 1：第 8 ~ 11 关只留 1 格容错；
 *     第 12 关因塌方要扣 4 材（且埋铺会截断航路），预算 = optCost + 4 + 1 = 27。
 *   - alpha 0.70 → 0.90 逐关上升，三星线越来越贴近 Opt。
 *
 * 机制分布（按课程要求）：
 *   第 5 / 7 关：两层 + 中转站（'%' 在两层同一 (x,y)，各 4 对）；
 *   第 6 关：窄巷 '2'/'3' 共 4 格；第 7 关：单向格 '^>v<' 共 7 格；
 *   第 9 / 10 关：迷雾各藏 2 家（fog 里各 2 个商铺 id）；
 *   第 11 关：塌方 cost 0 / bury:false / after 9；第 12 关：塌方 cost 4 / bury:true / after 8。
 *   两关的塌方格全部避开最优路线（tools/solve.js 的 bestPath 不经过任何塌方格）：
 *   塌方点都压在菱形结构两侧的「近路」上，喜欢抄近路的玩家会被截断，最优解走远弧不受影响。
 *
 * 死胡同约定：所有商铺格度数 ≥ 2（没有「进得去出不来」的商铺）；
 *   第 1 关 C、第 7 关 F 位于地图尽头的终点走廊，是刻意安排的终点 + 该关最高价商铺。
 *
 * 道具黑名单（itemBan，id 见 js/items.js）：
 *   第 4 关禁「备用仓」（预算只够最优解）；第 10 关禁「探路灯」（2 家迷雾会被一次揭完）；
 *   第 12 关禁「老马识途 / 定风珠 / 备用仓」（返工券 0 张是设计的一部分）。
 * ============================================================= */
'use strict';

module.exports = [
`;

const body = rows.map(r => '  /* --------------------------------------------------------- ' + r.def.id + '\n' +
  '   * ' + (NOTES[r.def.id] || '') + '\n' +
  '   */\n' + defBlock(r.def)).join(',\n\n') + '\n];\n';

const out = header + body;
fs.writeFileSync(path.join(ROOT, 'js', 'levels.src.js'), out, 'utf8');
console.log('已写入 js/levels.src.js（' + total + ' 关，' + (Buffer.byteLength(out) / 1024).toFixed(1) + ' KB）');
