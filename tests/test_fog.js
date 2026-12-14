/* =============================================================
 * 清单 8：迷雾与侦察
 *   - 未揭示的迷雾商铺 weightOf 返回 -1；普通格返回 0
 *   - scout 扣 1 航材（先 spareLeft 后 scoredSpent）并揭示
 *   - 重复侦察 / 非迷雾格 / 航材不足：返回 false 且状态不变
 *   - autoReveal 按商铺顺序揭示指定数量
 *   - 迷雾只遮「显示权重」，不遮计分、不阻止铺路
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');

function G(rows, o, opts) { return F.newGame(F.makeDef(rows, o), opts); }

H.suite('10. 迷雾与侦察', function () {

  H.test('未揭示的迷雾商铺 weightOf = -1；普通格 = 0', function () {
    const g = G(['@AB'], { shops: { A: 10, B: 20 }, fog: ['A', 'B'], budget: 5 });
    const lv = g.lv;
    H.eq(g.weightOf(F.at(lv, 0, 0, 1)), -1, '未揭示的 A → -1');
    H.eq(g.weightOf(F.at(lv, 0, 0, 2)), -1, '未揭示的 B → -1');
    H.eq(g.weightOf(F.at(lv, 0, 0, 0)), 0, '码头不是迷雾商铺 → 0');
    H.eq(g.lv.hidden[F.at(lv, 0, 0, 1)], 1, 'hidden 标记');
    H.eq(g.lv.fogCount, 2, '迷雾商铺数量');
  });

  H.test('scout：扣 1 航材并揭示', function () {
    const g = G(['@AB'], { shops: { A: 10, B: 20 }, fog: ['A'], budget: 5 });
    const lv = g.lv;
    const a = F.at(lv, 0, 0, 1);
    H.eq(g.remaining, 5, '初始 remaining 5');
    H.ok(g.scout(a), '侦察成功');
    H.eq(g.remaining, 4, '扣 1 航材');
    H.eq(g.scoredSpent, 1, 'scoredSpent=1');
    H.eq(g.revealed[a], 1, '已揭示');
    H.eq(g.weightOf(a), 10, '揭示后显示真实权重');
    H.eq(g.events.filter(function (e) { return e.t === 'scout'; }).length, 1, '记录了 scout 事件');
  });

  H.test('重复侦察返回 false 且不改变状态', function () {
    const g = G(['@AB'], { shops: { A: 10, B: 20 }, fog: ['A'], budget: 5 });
    const lv = g.lv;
    const a = F.at(lv, 0, 0, 1);
    H.ok(g.scout(a), '第一次侦察成功');
    const before = F.snapshot(g);
    H.no(g.scout(a), '重复侦察 false');
    F.expectSameSnapshot(H, before, g, '重复侦察');
  });

  H.test('非迷雾格 / 非商铺格：scout 返回 false', function () {
    const g = G(['@AB'], { shops: { A: 10, B: 20 }, fog: ['A'], budget: 5 });
    const lv = g.lv;
    const before = F.snapshot(g);
    H.no(g.scout(F.at(lv, 0, 0, 2)), 'B 不是迷雾 → false');
    H.no(g.scout(F.at(lv, 0, 0, 0)), '码头不是迷雾 → false');
    F.expectSameSnapshot(H, before, g, '非法侦察');
  });

  H.test('航材不足（remaining < 1）时不能侦察', function () {
    const g = G(['@A'], { shops: { A: 10 }, fog: ['A'], budget: 0 });
    const lv = g.lv;
    H.eq(g.remaining, 0, 'remaining=0');
    const before = F.snapshot(g);
    H.no(g.scout(F.at(lv, 0, 0, 1)), '航材不足 scout=false');
    F.expectSameSnapshot(H, before, g, '航材不足侦察');
  });

  H.test('带备用仓时侦察先扣 spareLeft、不计 scoredSpent', function () {
    const g = G(['@AB'], { shops: { A: 10, B: 20 }, fog: ['A'], budget: 5 }, { spare: true });
    const lv = g.lv;
    H.eq(g.spareLeft, 3, '备用仓 3');
    H.eq(g.remaining, 8, '总 8');
    H.ok(g.scout(F.at(lv, 0, 0, 1)), '侦察');
    H.eq(g.spareLeft, 2, '备用仓 -1');
    H.eq(g.scoredSpent, 0, 'scoredSpent 不动');
    H.eq(g.remaining, 7, 'remaining -1');
  });

  H.test('autoReveal：按商铺顺序揭示指定数量', function () {
    const def = F.makeDef(['@ABCD'], {
      shops: { A: 1, B: 2, C: 3, D: 4 }, fog: ['A', 'B', 'C', 'D'], budget: 10
    });
    def.bestPath = null;
    const lv = F.MC.parseLevel(def);
    const g = new F.MC.Game(lv, {});
    H.eq(g.revealed[F.at(lv, 0, 0, 1)] + g.revealed[F.at(lv, 0, 0, 2)] +
      g.revealed[F.at(lv, 0, 0, 3)] + g.revealed[F.at(lv, 0, 0, 4)], 0, '默认不揭示');

    const n = g.autoReveal(3);
    H.eq(n, 3, '揭示 3 家');
    H.eq(g.revealed[F.at(lv, 0, 0, 1)], 1, 'A 已揭示');
    H.eq(g.revealed[F.at(lv, 0, 0, 2)], 1, 'B 已揭示');
    H.eq(g.revealed[F.at(lv, 0, 0, 3)], 1, 'C 已揭示');
    H.eq(g.revealed[F.at(lv, 0, 0, 4)], 0, 'D 未揭示');
    H.eq(g.autoReveal(5), 1, '只剩 1 家可揭示');
  });

  H.test('opts.revealAll：开局自动揭示 3 家迷雾商铺', function () {
    const def = F.makeDef(['@ABCD'], {
      shops: { A: 1, B: 2, C: 3, D: 4 }, fog: ['A', 'B', 'C', 'D'], budget: 10
    });
    const g = F.newGame(def, { revealAll: true });
    let revealed = 0;
    for (let k = 0; k < g.lv.shops.length; k++) revealed += g.revealed[g.lv.shops[k].idx];
    H.eq(revealed, 3, '开局揭示 3 家');
  });

  H.test('迷雾只遮权重显示：铺到未揭示商铺仍然正常计分', function () {
    const g = G(['@A'], { shops: { A: 10 }, fog: ['A'], budget: 5 });
    const lv = g.lv;
    const a = F.at(lv, 0, 0, 1);
    H.ok(g.canPlace(a), '未揭示的迷雾商铺可以铺（迷雾不阻止铺路）');
    H.ok(g.place(a), '铺 A');
    H.eq(g.weightOf(a), -1, '未揭示：显示权重 -1');
    H.eq(g.scoreParts().base, 10, '但计分用真实权重 10');
    H.eq(g.score(), 10 - 2, '得分 = 10 − 2×1 = 8');

    H.ok(g.scout(a), '铺上之后再侦察');
    H.eq(g.weightOf(a), 10, '揭示后显示 10');
    H.eq(g.scoreParts().base, 10, 'base 不变');
    H.eq(g.score(), 10 - 2 * 2, '侦察花的 1 让得分再 −2 → 6');
  });

  H.test('迷雾商铺在 scoreParts 中按真实权重计入 base', function () {
    const g = G(['@AB'], { shops: { A: 10, B: 20 }, fog: ['A', 'B'], budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 B');
    H.eq(g.scoreParts().base, 30, 'base = 10 + 20');
    H.eq(g.weightOf(F.at(lv, 0, 0, 1)), -1, '显示仍是 -1');
  });
});
