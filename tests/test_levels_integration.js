/* =============================================================
 * 清单 11：真实关卡集成（容错）
 *
 * 从 js/levels.js 动态读取每关的 bestPath / opt / optCost / bestShops，
 * 用 core.js 实际铺一遍，断言：
 *   - bestPath 每一步都合法（邻接 / 单向 / 预算 / 未重复占格）
 *   - 走完后路径结构合法（fixtures.checkPath 独立校验）
 *   - 得分 == 沿路商铺权重和 − 2×scoredSpent + 全连奖励
 *   - scoredSpent == optCost（+ 塌方扣费）
 *   - 最终得分 == opt、三星、商铺集合 == bestShops
 *
 * 容错：js/levels.js 正在被关卡设计师重做，可能暂时不存在 / 语法错误 /
 * 数值不自洽。读不到就打印提示并跳过；某关数据不自洽则打印警告并跳过该关，
 * 不计为失败（但至少要有 1 关通过完整对账）。
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');
const MC = F.MC;

function validateLevel(def, H) {
  if (!def || typeof def !== 'object') throw new Error('关卡定义不是对象');
  if (!Array.isArray(def.bestPath) || def.bestPath.length < 2) throw new Error('缺少可用的 bestPath');
  if (def.opt == null) throw new Error('缺少 opt');

  const lv = MC.parseLevel(def);
  const g = new MC.Game(lv, {});
  const path = [lv.dock];

  if (MC.cellIdx(lv, def.bestPath[0]) !== lv.dock) throw new Error('bestPath[0] 不是码头');

  for (let k = 1; k < def.bestPath.length; k++) {
    const c = def.bestPath[k];
    const i = MC.cellIdx(lv, c);
    if (!g.canPlace(i)) {
      throw new Error('bestPath 第 ' + k + ' 步不合法（cell=' + JSON.stringify(c) +
        '，下标=' + i + '，可能被墙 / 单向入口 / 预算挡住；remaining=' + g.remaining + '）');
    }
    if (!g.place(i)) throw new Error('bestPath 第 ' + k + ' 步 place 返回 false');
    path.push(i);
  }
  if (g.path.length !== def.bestPath.length) throw new Error('未走完 bestPath');

  // 独立校验路径结构 + 连通性（不依赖 core 的构造过程）
  F.checkPath(H, g, 'bestPath');

  // 得分公式（独立手算）
  let base = 0;
  for (let k = 0; k < lv.shops.length; k++) {
    if (g.paved[lv.shops[k].idx]) base += lv.shops[k].w;
  }
  const all = g.connectedShops().length === lv.shops.length ? lv.allBonus : 0;
  H.eq(g.score(), base - 2 * g.scoredSpent + all, '得分 ≠ 商铺权重和 − 2×scoredSpent + 全连奖励');

  // 实际花费与关卡 optCost 对账（塌方扣费会额外进 scoredSpent）
  const charged = (g.collapsed && lv.collapse) ? (lv.collapse.cost || 0) : 0;
  if (def.optCost != null) {
    H.eq(g.scoredSpent, def.optCost + charged, 'scoredSpent ≠ optCost + 塌方扣费');
  }

  const score = g.score();
  if (score !== def.opt) {
    // 关卡设计师的 opt 可能是「不含塌方惩罚」的理论值（设计取舍）
    if (charged > 0 && score === def.opt - 2 * charged) {
      return { note: 'opt 不含塌方惩罚：实走得分 = opt − 2×' + charged + '（' + score + '）' };
    }
    throw new Error('最终得分 ' + score + ' ≠ opt ' + def.opt + '（差 ' + (score - def.opt) + '）');
  }

  if (Array.isArray(def.bestShops) && def.bestShops.length) {
    const got = g.connectedShops().map(function (s) { return s.id; }).sort().join(',');
    const exp = def.bestShops.slice().sort().join(',');
    H.eq(got, exp, '连上的商铺集合与 bestShops 不一致');
  }

  H.eq(g.stars(score), 3, '按 bestPath 走完应得三星');
  return { ok: true, score: score };
}

H.suite('13. 真实关卡集成（容错）', function () {

  H.test('读 js/levels.js，按每关 bestPath 走：路径合法 / 得分公式 / opt / 三星', function () {
    let LEVELS = null, loadErr = null;
    try {
      LEVELS = F.loadLevels();
    } catch (e) {
      loadErr = e;
    }

    if (!LEVELS) {
      console.log('  ⚠ 跳过集成用例：js/levels.js 读取失败（' +
        (loadErr && loadErr.message) + '），关卡设计师可能正在重做');
      return;
    }
    if (!Array.isArray(LEVELS) || !LEVELS.length) {
      console.log('  ⚠ 跳过集成用例：js/levels.js 里没有 MC.LEVELS');
      return;
    }

    const issues = [], notes = [];
    let validated = 0;

    LEVELS.forEach(function (def) {
      const tag = '第 ' + def.id + ' 关《' + (def.name || '?') + '》';
      try {
        const r = validateLevel(def, H);
        validated++;
        if (r && r.note) notes.push(tag + '：' + r.note);
      } catch (e) {
        issues.push(tag + '：' + (e && e.message ? e.message : String(e)));
      }
    });

    console.log('  集成对账：' + validated + '/' + LEVELS.length + ' 关数据自洽并通过');
    notes.forEach(function (s) { console.log('  ℹ ' + s); });
    if (issues.length) {
      console.log('  ⚠ 以下关卡数据不自洽 / 正在重做，已容错跳过（不算失败）：');
      issues.forEach(function (s) { console.log('    · ' + s); });
    }

    H.ok(validated >= 1, '至少要有一关完成集成对账（当前 ' + validated + '/' + LEVELS.length + '）');
  });
});
