/* =============================================================
 * 清单 6：计分（单航线新公式）
 *   score = 沿路商铺权重和 − 2 × scoredSpent + allBonus（全连奖励）
 *   - 逐格手算对账（含负数、含窄巷 2/3 代价、含全连奖励）
 *   - 全连奖励要求所有商铺都连上
 *   - 截断 / 撤销 后退款与得分回退
 *   - scoreParts 分项与 score 一致
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');

function G(rows, o, opts) { return F.newGame(F.makeDef(rows, o), opts); }

H.suite('8. 计分', function () {

  H.test('手算 1：两家商铺，代价 2 → 12 − 2×2 = 8', function () {
    // '@AB'：A=5、B=7；码头→A(1)→B(1)，共花 2
    const g = G(['@AB'], { shops: { A: 5, B: 7 }, budget: 10 });
    const lv = g.lv;
    H.eq(g.score(), 0, '初始空路得分 0');
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 B');
    H.eq(g.scoredSpent, 2, 'scoredSpent=2');
    H.eq(g.score(), 12 - 2 * 2, '得分 = 5+7 − 2×2 = 8');
  });

  H.test('手算 2：窄巷 2/3 的代价（可为负数）', function () {
    // '@2A3B'：x1 代价 2，x3 代价 3；A=5、B=7 → 花费 2+1+3+1=7
    const g = G(['@2A3B'], { shops: { A: 5, B: 7 }, budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 2（代价 2）');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 A');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 3（代价 3）');
    H.ok(g.place(F.at(lv, 0, 0, 4)), '铺 B');
    H.eq(g.scoredSpent, 7, '总花费 7');
    H.eq(g.score(), 12 - 2 * 7, '得分 = 12 − 14 = −2（负分合法）');
    H.eq(g.scoreParts().eff, -14, 'eff = −2×7');
  });

  H.test('手算 3：无商铺，纯负数', function () {
    const g = G(['@....'], { shops: {}, budget: 10 });
    const lv = g.lv;
    [1, 2, 3, 4].forEach(function (x) { H.ok(g.place(F.at(lv, 0, 0, x)), '铺 x' + x); });
    H.eq(g.scoredSpent, 4, 'scoredSpent=4');
    H.eq(g.score(), -8, '得分 = 0 − 2×4 = −8');
    H.eq(g.scoreParts().base, 0, 'base 0');
    H.eq(g.scoreParts().all, 0, '无全连奖励');
  });

  H.test('手算 4：全连奖励（所有商铺连通）', function () {
    const g = G(['@AB'], { shops: { A: 5, B: 7 }, allBonus: 25, budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 B');
    const p = g.scoreParts();
    H.eq(p.shops, 2, '连了 2 家');
    H.eq(p.totalShops, 2, '共 2 家');
    H.eq(p.all, 25, '全连奖励 25');
    H.eq(g.score(), 12 - 4 + 25, '得分 = 12 − 4 + 25 = 33');
  });

  H.test('全连奖励：差一家不给', function () {
    // '@A' + 右边被墙隔断：B 在另一侧不可达
    const g = G(['@A', 'B.'], { shops: { A: 5, B: 7 }, allBonus: 25, budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.no(g.canPlace(F.at(lv, 0, 1, 0)), 'B 不可达（只能从末端续接）');
    const p = g.scoreParts();
    H.eq(p.shops, 1, '只连了 1 家');
    H.eq(p.all, 0, '不全连 → 无奖励');
    H.eq(g.score(), 5 - 2, '得分 = 5 − 2×1 = 3');
  });

  H.test('全连奖励：三家商铺全部连通才给', function () {
    const g = G(['@ABC'], { shops: { A: 1, B: 2, C: 3 }, allBonus: 10, budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.eq(g.scoreParts().all, 0, '只连 1 家 → 无奖励');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 B');
    H.eq(g.scoreParts().all, 0, '连 2 家 → 无奖励');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 C');
    H.eq(g.scoreParts().all, 10, '3 家全连 → 奖励 10');
    H.eq(g.score(), 6 - 6 + 10, '得分 = 6 − 2×3 + 10 = 10');
  });

  H.test('eff 是 −2×scoredSpent（不存在「预算余量奖励」）', function () {
    // 只铺 1 格：旧公式会给 +2×预算余量，新公式只扣 2
    const g = G(['@.'], { shops: {}, budget: 100 });
    H.ok(g.place(F.at(g.lv, 0, 0, 1)), '铺 1 格');
    H.eq(g.scoredSpent, 1, 'scoredSpent=1');
    H.eq(g.scoreParts().eff, -2, 'eff 只等于 −2，而非 2×(100−1)');
    H.eq(g.score(), -2, '得分 = −2');
  });

  H.test('塌方扣费推高 scoredSpent（得分可为大负数）', function () {
    const def = F.makeDef(['@A.'], {
      shops: { A: 5 }, budget: 3, collapse: { after: 2, cost: 5, cells: [] }
    });
    const g = new F.MC.Game(F.MC.parseLevel(def), {});
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺第 2 格触发塌方');
    H.eq(g.scoredSpent, 2 + 5, 'scoredSpent = 2 + 塌方 5');
    H.eq(g.score(), 5 - 2 * 7, '得分 = 5 − 14 = −9');
  });

  H.test('有券截断：退款使分数回退', function () {
    // '@AB.'：A=5 B=7；铺 A,B,floor 花 3 → 12−6=6；截断到 B 退 1 → 12−4=8
    const g = G(['@AB.'], { shops: { A: 5, B: 7 }, budget: 10, tickets: Infinity });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 B');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 floor');
    H.eq(g.score(), 12 - 6, '截断前 6');
    H.ok(g.truncate(F.at(lv, 0, 0, 2)), '截断到 B（拆 floor）');
    H.eq(g.scoredSpent, 2, '退款后 scoredSpent=2');
    H.eq(g.score(), 12 - 4, '截断后 8');
  });

  H.test('无券截断：拆掉商铺会扣 base，但已花的钱不退（分数可下降）', function () {
    const g = G(['@AB.'], { shops: { A: 5, B: 7 }, budget: 10, tickets: 0 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 B');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 floor');
    H.eq(g.score(), 12 - 6, '截断前 6');
    H.ok(g.truncate(F.at(lv, 0, 0, 1)), '无券截断到 A（拆 B/floor）');
    H.eq(g.scoredSpent, 3, 'scoredSpent 不退');
    H.eq(g.score(), 5 - 6, '得分 = 5 − 6 = −1');
  });

  H.test('撤销使分数回退', function () {
    const g = G(['@AB'], { shops: { A: 5, B: 7 }, budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 B');
    H.eq(g.score(), 8, '得分 8');
    H.ok(g.undo(), '撤销 B');
    H.eq(g.score(), 5 - 2, '得分回退到 3');
    H.ok(g.undo(), '撤销 A');
    H.eq(g.score(), 0, '得分回 0');
  });

  H.test('scoreParts 分项与 score 一致（独立手算）', function () {
    const g = G(['@A2B'], { shops: { A: 9, B: 4 }, allBonus: 11, budget: 20 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 2（代价 2）');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 B');
    const p = g.scoreParts();
    let base = 0;
    const cs = g.connectedShops();
    for (let k = 0; k < cs.length; k++) base += cs[k].w;
    H.eq(p.base, base, 'base = 已连商铺权重和');
    H.eq(p.base, 13, 'base = 9 + 4');
    H.eq(p.eff, -2 * g.scoredSpent, 'eff = −2×scoredSpent');
    H.eq(p.eff, -8, '花费 4 → eff = −8');
    H.eq(p.all, 11, '全连奖励');
    H.eq(p.shops, 2, '商铺数');
    H.eq(p.totalShops, 2, '总商铺数');
    H.eq(g.score(), p.base + p.eff + p.all, 'score = base + eff + all');
    H.eq(g.score(), 16, '13 − 8 + 11 = 16');
  });
});
