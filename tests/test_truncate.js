/* =============================================================
 * 清单 3：截断 truncate(i)
 *   - 保留 i，把它后面的格子全部拆掉
 *   - 有返工券：退对应航材 + 扣 1 张；无券：格子拆掉但不退款
 *   - 不能截断码头之前（码头恒为第 0 格，truncate(码头) 保留码头）
 *   - 截断后撤销栈清空（undo 返回 false）
 *   - 截断后可从新末端继续铺；失败操作不改变状态
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');

function G(rows, o, opts) { return F.newGame(F.makeDef(rows, o), opts); }
const ROW = ['@.....'];

H.suite('5. 截断 truncate', function () {

  H.test('保留目标格、拆掉其后所有格', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2);
    const x3 = F.at(lv, 0, 0, 3), x4 = F.at(lv, 0, 0, 4);
    const dock = F.at(lv, 0, 0, 0);

    [x1, x2, x3, x4].forEach(function (i) { H.ok(g.place(i), '铺 ' + i); });
    H.eq(g.remaining, 6, '铺 4 格');
    H.eq(g.scoredSpent, 4, 'scoredSpent=4');

    H.ok(g.truncate(x2), '截断到 x2');
    H.eq(g.pathLen(), 3, '路径剩 码头 + x1 + x2');
    H.deep(g.path, [dock, x1, x2], '路径内容');
    H.eq(g.paved[x2], 1, '目标格 x2 保留');
    H.eq(g.paved[x3], 0, 'x3 被拆');
    H.eq(g.paved[x4], 0, 'x4 被拆');
    H.eq(g.pos[x2], 2, 'pos[x2] 更新');
    H.eq(g.pos[x3], -1, 'pos[x3] 清除');
    H.eq(g.paid[x3], 0, 'paid[x3] 清零');
    H.eq(g.remaining, 8, '退还 x3+x4 的 2 航材');
    H.eq(g.scoredSpent, 2, 'scoredSpent 回到 2（常规关无限券）');
    H.eq(g.history.length, 0, '截断后撤销栈清空');
    H.no(g.undo(), '截断后 undo 不能恢复');
  });

  H.test('canTruncate：路径上任一非末端格都可以，末端 / 未铺 / 越界不行', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    [1, 2, 3].forEach(function (x) { H.ok(g.place(F.at(lv, 0, 0, x)), '铺 x' + x); });
    const dock = F.at(lv, 0, 0, 0);
    H.ok(g.canTruncate(dock), '码头可作为截断目标（保留码头）');
    H.ok(g.canTruncate(F.at(lv, 0, 0, 1)), 'x1 可截断');
    H.ok(g.canTruncate(F.at(lv, 0, 0, 2)), 'x2 可截断');
    H.no(g.canTruncate(F.at(lv, 0, 0, 3)), '末端 x3 不可截断');
    H.no(g.canTruncate(F.at(lv, 0, 0, 4)), '未铺格不可截断');
    H.no(g.canTruncate(g.n), '越界不可截断');
  });

  H.test('不能截断码头之前：truncate(码头) 保留码头、拆掉其后全部', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const dock = F.at(lv, 0, 0, 0);
    [1, 2, 3].forEach(function (x) { H.ok(g.place(F.at(lv, 0, 0, x)), '铺 x' + x); });
    H.ok(g.truncate(dock), '截断到码头');
    H.eq(g.pathLen(), 1, '只剩码头');
    H.eq(g.path[0], dock, '码头仍在第 0 格');
    H.deep(g.path, [dock], '路径只剩码头');
    H.eq(F.countPaved(g), 1, '只剩码头一格');
    H.eq(g.remaining, 10, '全部退还');
    H.eq(g.scoredSpent, 0, 'scoredSpent 归零');
    H.no(g.canTruncate(dock), '只剩码头时不能再截断');

    // 只剩码头后截断码头本身应失败（不会把码头拆掉）
    const before = F.snapshot(g);
    H.no(g.truncate(dock), '路径仅剩码头时 truncate(码头)=false');
    F.expectSameSnapshot(H, before, g, '无效截断');
  });

  H.test('有券：退款并扣 1 张返工券', function () {
    // '@22.'：x1 代价 2，x2 代价 2，x3 代价 1
    const g = G(['@22.'], { budget: 10, tickets: 2 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2), x3 = F.at(lv, 0, 0, 3);
    H.ok(g.place(x1), '铺 x1(2)');
    H.ok(g.place(x2), '铺 x2(2)');
    H.ok(g.place(x3), '铺 x3(1)');
    H.eq(g.remaining, 5, '花费 5');
    H.eq(g.scoredSpent, 5, 'scoredSpent=5');
    H.eq(g.tickets, 2, '券 2 张');

    H.ok(g.truncate(x1), '截断到 x1');
    H.eq(g.pathLen(), 2, '剩码头 + x1');
    H.eq(g.remaining, 8, '退还 x2+x3 共 3 航材');
    H.eq(g.scoredSpent, 2, 'scoredSpent 只剩 x1 的 2');
    H.eq(g.tickets, 1, '扣 1 张券');
    H.eq(g.ticketsUsed, 1, 'ticketsUsed=1');
    H.eq(g.paid[x2] + g.paidSpare[x2], 0, 'x2 账目清零');
  });

  H.test('无券：格子拆掉但不退款，也不记 ticketsUsed', function () {
    const g = G(['@22.'], { budget: 10, tickets: 0 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 x3');
    const before = F.snapshot(g);
    H.eq(g.tickets, 0, '无券');

    H.ok(g.truncate(F.at(lv, 0, 0, 1)), '无券也能截断');
    H.eq(g.pathLen(), 2, '格子确实被拆掉');
    H.eq(g.remaining, before.remaining, '航材不退');
    H.eq(g.scoredSpent, before.scoredSpent, 'scoredSpent 不退（损失仍在计分里）');
    H.eq(g.tickets, 0, '券仍为 0');
    H.eq(g.ticketsUsed, 0, '无券截断不记 ticketsUsed');
  });

  H.test('券用完后：后续截断仍生效但不退款', function () {
    const g = G(['@22.'], { budget: 10, tickets: 1 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2');
    H.ok(g.truncate(F.at(lv, 0, 0, 1)), '第 1 次截断（有券）');
    H.eq(g.tickets, 0, '券用完');
    H.eq(g.remaining, 8, '退款后 remaining=8');

    H.ok(g.place(F.at(lv, 0, 0, 2)), '重铺 x2(2)');
    H.eq(g.remaining, 6, '重铺扣 2');
    H.ok(g.truncate(F.at(lv, 0, 0, 1)), '第 2 次截断（无券）');
    H.eq(g.remaining, 6, '无券不退款');
    H.eq(g.scoredSpent, 4, 'scoredSpent 保持（x1 2 + x2 2 的损失）');
    H.eq(g.tickets, 0, '券仍 0');
    H.eq(g.ticketsUsed, 1, 'ticketsUsed 只记了 1 次');
  });

  H.test('截断后退款与备用仓各回各账', function () {
    // 备用仓 3；'@22.'：x1(2) 全用备用仓；x2(2) 备用仓 1 + 预算 1；x3(1) 预算 1
    const g = G(['@22.'], { budget: 10 }, { spare: true });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2), x3 = F.at(lv, 0, 0, 3);
    H.eq(g.spareTotal, 3, '备用仓 3');
    H.eq(g.remaining, 13, '总航材 13');

    H.ok(g.place(x1), '铺 x1');
    H.eq(g.spareLeft, 1, '备用仓剩 1');
    H.ok(g.place(x2), '铺 x2');
    H.eq(g.spareLeft, 0, '备用仓用完');
    H.eq(g.scoredSpent, 1, 'x2 超出备用仓的 1 计入 scoredSpent');
    H.ok(g.place(x3), '铺 x3');
    H.eq(g.scoredSpent, 2, 'x3 的 1 计入 scoredSpent');
    H.eq(g.remaining, 8, '总花费 5');

    H.ok(g.truncate(x1), '截断到 x1');
    H.eq(g.scoredSpent, 0, 'scoredSpent 归零');
    H.eq(g.spareLeft, 1, '备用仓退回 1');
    H.eq(g.remaining, 11, 'remaining=13-2=11');
    H.eq(g.paidSpare[x2], 0, 'x2 备用仓账目清零');
    H.eq(g.paid[x3], 0, 'x3 账目清零');
  });

  H.test('截断前缀不受影响：前缀的 pos / paid 保持不变', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const seq = [1, 2, 3, 4].map(function (x) { return F.at(lv, 0, 0, x); });
    seq.forEach(function (i) { H.ok(g.place(i), '铺 ' + i); });
    const prefix = seq.slice(0, 2);
    const before = prefix.map(function (i) {
      return { i: i, pos: g.pos[i], paid: g.paid[i], paidSpare: g.paidSpare[i] };
    });
    H.ok(g.truncate(prefix[1]), '截断到第 2 格');
    before.forEach(function (b) {
      H.eq(g.pos[b.i], b.pos, '前缀 pos 不变');
      H.eq(g.paid[b.i], b.paid, '前缀 paid 不变');
      H.eq(g.paidSpare[b.i], b.paidSpare, '前缀 paidSpare 不变');
      H.eq(g.paved[b.i], 1, '前缀仍铺着');
    });
  });

  H.test('截断后可从新末端继续铺', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2), x3 = F.at(lv, 0, 0, 3);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2');
    H.ok(g.place(x3), '铺 x3');
    H.ok(g.truncate(x1), '截断到 x1');
    H.eq(g.tip(), x1, '末端回到 x1');
    H.ok(g.canPlace(x2), 'x2 可重新铺');
    H.ok(g.place(x2), '重铺 x2');
    H.eq(g.tip(), x2, '末端 x2');
    H.eq(g.pathLen(), 3, '路径 3 格');
  });

  H.test('无效截断不改变任何状态', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    const before = F.snapshot(g);
    H.no(g.truncate(F.at(lv, 0, 0, 1)), '截断末端 false');
    F.expectSameSnapshot(H, before, g, '截断末端');
    H.no(g.truncate(F.at(lv, 0, 0, 4)), '截断未铺格 false');
    F.expectSameSnapshot(H, before, g, '截断未铺格');
    H.no(g.truncate(-5), '截断越界 false');
    F.expectSameSnapshot(H, before, g, '截断越界');
  });

  H.test('截断产生的损失在无券时永久留在 scoredSpent 里', function () {
    const g = G(['@...'], { budget: 10, tickets: 0 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2');
    H.eq(g.scoredSpent, 2, 'scoredSpent=2');
    H.ok(g.truncate(x1), '无券截断');
    H.eq(g.scoredSpent, 2, '丢了 1 格的钱：scoredSpent 不降');
    H.eq(g.remaining, 8, 'remaining 不涨');
  });
});
