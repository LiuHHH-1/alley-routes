/* =============================================================
 * 清单 4：撤销 undo()
 *   - 以「一笔」为单位（beginStroke ... endStroke；未开笔画时每次 place 自成一笔）
 *   - 有券：退还这一笔仍铺着的格子的航材并扣 1 张；无券：去格但不退
 *   - 空笔画：beginStroke/endStroke 没有任何格子时 undo 返回 false，不扣券、不改余额
 *   - 备用仓按格退还；撤销后 path / pos / tip 正确
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');

function G(rows, o, opts) { return F.newGame(F.makeDef(rows, o), opts); }
const ROW = ['@.....'];

H.suite('6. 撤销 undo', function () {

  H.test('空撤销栈：undo 返回 false，状态不变', function () {
    const g = G(ROW, { budget: 10, tickets: 2 });
    const before = F.snapshot(g);
    H.no(g.undo(), '空栈 undo=false');
    F.expectSameSnapshot(H, before, g, '空栈撤销');
    H.eq(g.tickets, 2, '券不变');
  });

  H.test('常规关（tickets=∞）：撤销退还航材，scoredSpent 回退', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2), x3 = F.at(lv, 0, 0, 3);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2');
    H.ok(g.place(x3), '铺 x3');
    H.eq(g.remaining, 7, '花费 3');
    H.eq(g.scoredSpent, 3, 'scoredSpent=3');
    H.eq(g.history.length, 3, '未开笔画时 3 笔');
    H.eq(g.tickets, Infinity, '无限券');

    H.ok(g.undo(), '撤销 1 次');
    H.eq(g.remaining, 8, '退还 1');
    H.eq(g.scoredSpent, 2, 'scoredSpent=2');
    H.eq(g.paved[x3], 0, 'x3 被撤');
    H.eq(g.paved[x2], 1, 'x2 保留');
    H.eq(g.history.length, 2, '栈少一条');

    H.ok(g.undo(), '撤销 2 次');
    H.ok(g.undo(), '撤销 3 次');
    H.eq(g.remaining, 10, '全部退还');
    H.eq(g.scoredSpent, 0, 'scoredSpent=0');
    H.eq(F.countPaved(g), 1, '只剩码头');
    H.no(g.undo(), '栈空后 undo=false');
  });

  H.test('以「笔画」为单位：一次撤销撤掉一整笔', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2), x3 = F.at(lv, 0, 0, 3);

    g.beginStroke();
    H.ok(g.place(x1), '第 1 笔格 1');
    H.ok(g.place(x2), '第 1 笔格 2');
    g.endStroke();

    g.beginStroke();
    H.ok(g.place(x3), '第 2 笔格 1');
    g.endStroke();

    H.eq(g.history.length, 2, '两笔');
    H.eq(g.history[0].cells.length, 2, '第 1 笔 2 格');
    H.eq(g.history[1].cells.length, 1, '第 2 笔 1 格');
    H.eq(g.remaining, 7, '花费 3');

    H.ok(g.undo(), '撤销第 2 笔');
    H.eq(g.history.length, 1, '只剩第 1 笔');
    H.eq(g.paved[x3], 0, '第 2 笔的格子被撤');
    H.eq(g.paved[x1] + g.paved[x2], 2, '第 1 笔的格子保留');
    H.eq(g.remaining, 8, '只退还第 2 笔的 1');

    H.ok(g.undo(), '撤销第 1 笔');
    H.eq(g.history.length, 0, '栈空');
    H.eq(g.remaining, 10, '第 1 笔的 2 也退还');
    H.eq(F.countPaved(g), 1, '只剩码头');
  });

  H.test('券用完后：撤销仍去格，但不退航材', function () {
    const g = G(ROW, { budget: 10, tickets: 2 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2), x3 = F.at(lv, 0, 0, 3);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2');
    H.ok(g.place(x3), '铺 x3');
    H.eq(g.remaining, 7, '花费 3');

    H.ok(g.undo(), '第 1 次（有券）');
    H.eq(g.remaining, 8, '退 1');
    H.eq(g.scoredSpent, 2, 'scoredSpent 2');
    H.eq(g.tickets, 1, '券剩 1');
    H.eq(g.ticketsUsed, 1, 'ticketsUsed=1');

    H.ok(g.undo(), '第 2 次（有券）');
    H.eq(g.remaining, 9, '退 1');
    H.eq(g.scoredSpent, 1, 'scoredSpent 1');
    H.eq(g.tickets, 0, '券用完');
    H.eq(g.ticketsUsed, 2, 'ticketsUsed=2');

    H.ok(g.undo(), '第 3 次（无券）');
    H.eq(g.paved[x1], 0, '格子仍被撤掉');
    H.eq(g.remaining, 9, '无券不退航材');
    H.eq(g.scoredSpent, 1, '效率分花费不退');
    H.eq(g.tickets, 0, '券仍 0');
    H.eq(g.ticketsUsed, 2, '无券撤销不增加 ticketsUsed');
    H.eq(g.history.length, 0, '栈空');
    H.no(g.undo(), '再撤销 false');
  });

  H.test('一开始就没有券：撤销去格不退航材', function () {
    const g = G(ROW, { budget: 10, tickets: 0 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2');
    H.eq(g.remaining, 8, '花费 2');
    H.ok(g.undo(), '撤销生效');
    H.eq(g.paved[x2], 0, 'x2 去掉了');
    H.eq(g.remaining, 8, '航材不退');
    H.eq(g.scoredSpent, 2, '效率分花费不退');
    H.ok(g.undo(), '再撤销');
    H.eq(g.remaining, 8, '仍不退');
    H.eq(F.countPaved(g), 1, '只剩码头');
  });

  H.test('备用仓航材随撤销按格退还', function () {
    // '@2.'：码头右边是代价 2 的窄巷
    const g = G(['@2.'], { budget: 10 }, { spare: true });
    const lv = g.lv;
    H.eq(g.spareTotal, 3, '备用仓 3');
    H.eq(g.remaining, 13, '总航材 13');
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺代价 2（先用备用仓）');
    H.eq(g.paidSpare[F.at(lv, 0, 0, 1)], 2, '2 点来自备用仓');
    H.eq(g.paid[F.at(lv, 0, 0, 1)], 0, '不计 scoredSpent');
    H.eq(g.spareLeft, 1, '备用仓剩 1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '再铺代价 1');
    H.eq(g.paidSpare[F.at(lv, 0, 0, 2)], 1, '再用 1 点备用仓');
    H.eq(g.spareLeft, 0, '备用仓用完');
    H.eq(g.remaining, 10, 'remaining=10');
    H.eq(g.scoredSpent, 0, 'scoredSpent 仍 0');

    H.ok(g.undo(), '撤销第 2 格');
    H.eq(g.spareLeft, 1, '备用仓退还 1');
    H.eq(g.remaining, 11, '退还 1');
    H.ok(g.undo(), '撤销第 1 格');
    H.eq(g.spareLeft, 3, '备用仓全部退还');
    H.eq(g.remaining, 13, 'remaining 回到 13');
    H.eq(g.scoredSpent, 0, 'scoredSpent 仍 0');
  });

  H.test('混合花费（备用仓 + 预算）撤销后各回各账', function () {
    const g = G(['@222'], { budget: 10 }, { spare: true });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1(2)');
    H.eq(g.spareLeft, 1, '备用仓剩 1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2(2)');
    H.eq(g.spareLeft, 0, '备用仓用完');
    H.eq(g.scoredSpent, 1, 'x2 超出备用仓的 1 计入 scoredSpent');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 x3(2)');
    H.eq(g.scoredSpent, 3, 'x3 再计 2');
    H.eq(g.remaining, 13 - 6, '总花费 6');

    H.ok(g.undo(), '撤销 x3');
    H.eq(g.scoredSpent, 1, '退 2 点 scoredSpent');
    H.eq(g.remaining, 9, '退 2 点航材');
    H.eq(g.spareLeft, 0, 'x3 没用备用仓');

    H.ok(g.undo(), '撤销 x2');
    H.eq(g.scoredSpent, 0, '退 1 点');
    H.eq(g.spareLeft, 1, '退还 1 点备用仓');
    H.ok(g.undo(), '撤销 x1');
    H.eq(g.spareLeft, 3, '备用仓恢复');
    H.eq(g.remaining, 13, '全部航材恢复');
  });

  H.test('空笔画撤销：不扣券、不改余额、不记 ticketsUsed', function () {
    const g = G(ROW, { budget: 10, tickets: 2 });
    g.beginStroke();
    g.endStroke();          // 空笔画：没有任何格子
    H.eq(g.history.length, 0, '空笔画不进入撤销栈');
    const before = F.snapshot(g);
    H.no(g.undo(), '空笔画后 undo 返回 false');
    F.expectSameSnapshot(H, before, g, '空笔画撤销');
    H.eq(g.tickets, 2, '不扣券');
    H.eq(g.ticketsUsed, 0, '不记 ticketsUsed');

    // 之后仍能正常撤销有格子的笔画
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1);
    g.beginStroke();
    H.ok(g.place(x1), '铺一笔');
    g.endStroke();
    H.ok(g.undo(), '正常撤销');
    H.eq(g.tickets, 1, '这次扣 1 张券');
    H.eq(g.paved[x1], 0, '格子被撤');
  });

  H.test('撤销后 path / tip / pos / 可续铺位置正确', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2), x3 = F.at(lv, 0, 0, 3);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2');
    H.ok(g.place(x3), '铺 x3');
    H.ok(g.undo(), '撤销 x3');
    H.eq(g.tip(), x2, 'tip=x2');
    H.eq(g.pathLen(), 3, '路径 3 格');
    H.eq(g.pos[x3], -1, 'pos[x3]=-1');
    H.eq(g.paid[x3], 0, 'paid[x3]=0');
    H.ok(g.canPlace(x3), 'x3 可重铺');
    H.ok(g.place(x3), '重铺 x3');
    H.eq(g.pathLen(), 4, '路径 4 格');
  });

  H.test('重铺账目正确：撤销后重新铺同样格子，余额与原来一致', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const a = F.at(lv, 0, 0, 1);
    H.ok(g.place(a), '铺 a');
    H.eq(g.remaining, 9, 'remaining 9');
    H.ok(g.undo(), '撤销 a');
    H.eq(g.remaining, 10, 'remaining 回 10');
    H.ok(g.place(a), '重铺 a');
    H.eq(g.remaining, 9, 'remaining 再 9');
    H.eq(g.scoredSpent, 1, 'scoredSpent 1');
    H.ok(g.undo(), '再撤销');
    H.eq(g.remaining, 10, '又回 10');
    H.eq(g.history.length, 0, '栈空');
  });

  H.test('截断会清空撤销栈：之后的 undo 返回 false', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const a = F.at(lv, 0, 0, 1), b = F.at(lv, 0, 0, 2);
    H.ok(g.place(a), '铺 a');
    H.ok(g.place(b), '铺 b');
    H.ok(g.truncate(a), '截断到 a');
    H.eq(g.history.length, 0, '撤销栈清空');
    H.no(g.undo(), '截断后 undo=false');
  });

  H.test('按笔画退款：只退这一笔里仍铺着的格子', function () {
    const g = G(ROW, { budget: 10 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2);
    g.beginStroke();
    H.ok(g.place(x1), '笔画内铺 x1');
    H.ok(g.place(x2), '笔画内铺 x2');
    g.endStroke();
    H.eq(g.remaining, 8, '花费 2');
    H.ok(g.undo(), '撤销整笔');
    H.eq(g.remaining, 10, '整笔退还 2');
    H.eq(g.paved[x1] + g.paved[x2], 0, '两格都撤掉');
    H.eq(F.countPaved(g), 1, '只剩码头');
  });
});
