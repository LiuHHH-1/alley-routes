/* =============================================================
 * 清单 9：塌方
 *   - collapse.after：累计铺格数达到后触发，只触发一次
 *   - 埋到路径上的格子 → 从那里截断（该格被埋，不退款）
 *   - 撤销不能恢复地形；被埋格永久不可铺；扣费永久
 *   - bury:false 时已铺的格子跳过（只埋空地）
 *   - collapse.cells 的坐标是 [z, x, y]
 *   - 塌方发生在笔画中间：丢弃塌方前的笔画，之后仍可撤销
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');
const MC = F.MC;

function G(rows, o, opts) { return F.newGame(F.makeDef(rows, o), opts); }
function L(layers, o, opts) { return F.newGame(F.makeLayeredDef(layers, o), opts); }

H.suite('11. 塌方', function () {

  H.test('after 未达到不触发，达到即触发且只触发一次', function () {
    const g = G(['@....'], { budget: 10, collapse: { after: 3, cells: [] } });
    const lv = g.lv;
    H.no(g.collapsed, '初始未塌方');
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 1');
    H.no(g.collapsed, '铺 1 格未触发');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 2');
    H.no(g.collapsed, '铺 2 格未触发');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 3');
    H.ok(g.collapsed, '铺 3 格触发塌方');
    H.eq(g.lastEvent, 'collapse', 'lastEvent=collapse');

    H.ok(g.place(F.at(lv, 0, 0, 4)), '塌方后还能继续铺没被埋的格');
    H.eq(g.events.filter(function (e) { return e.t === 'collapse'; }).length, 1, '塌方事件只记录 1 次');
  });

  H.test('埋到路径上的格子：从那里截断，该格及之后全部拆掉', function () {
    const g = G(['@.....'], { budget: 10, collapse: { after: 3, cells: [[0, 2, 0]] } });
    const lv = g.lv;
    const dock = F.at(lv, 0, 0, 0);
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2), x3 = F.at(lv, 0, 0, 3);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2');
    H.ok(g.place(x3), '铺 x3 触发塌方（x2 在路上）');

    H.deep(g.path, [dock, x1], '从 x2 截断：只剩码头 + x1');
    H.eq(g.paved[x2], 0, 'x2 被拆');
    H.eq(g.paved[x3], 0, 'x3 被拆');
    H.eq(g.buried[x2], 1, 'x2 被埋');
    H.eq(g.buried[x3], 0, 'x3 只是被截断，未埋');
    H.eq(g.tip(), x1, '末端回到 x1');
    H.eq(g.remaining, 7, '塌方不退款：10 − 3');
    H.eq(g.scoredSpent, 3, 'scoredSpent 仍 3（钱已花掉）');
    H.eq(g.history.length, 0, '塌方清空撤销栈');
    H.no(g.canPlace(x2), '被埋的格子不能再铺');
  });

  H.test('撤销不能恢复地形；被埋格永久不可铺', function () {
    const g = G(['@.....'], { budget: 10, collapse: { after: 2, cells: [[0, 2, 0]] } });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2（路上）触发塌方');
    H.eq(g.buried[x2], 1, 'x2 被埋');
    H.no(g.undo(), '塌方后撤销栈已清空，undo=false');
    H.eq(g.buried[x2], 1, 'undo 没有恢复地形：x2 仍被埋');
    H.eq(g.paved[x2], 0, 'x2 仍不可铺');
    H.eq(g.lv.type_[x2], MC.T.FLOOR, '地形类型没被改成别的（只是 buried 标记）');
    H.no(g.canPlace(x2), '被埋格永久不可铺');
    H.no(g.place(x2), 'place 也不起作用');
  });

  H.test('扣费永久：撤销 / 截断都无法退回塌方扣费', function () {
    const g = G(['@.....'], { budget: 20, collapse: { after: 2, cost: 4, cells: [] } });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2 触发塌方扣 4');
    H.eq(g.remaining, 14, '20 − 2 − 4 = 14');
    H.eq(g.scoredSpent, 6, 'scoredSpent = 2 + 4');
    H.no(g.undo(), '历史被清空');

    H.ok(g.truncate(F.at(lv, 0, 0, 0)), '截断到码头（退还铺路费）');
    H.eq(g.remaining, 16, '只退还铺路的 2，塌方扣费不退：14+2');
    H.eq(g.scoredSpent, 4, '塌方扣费 4 仍留在 scoredSpent 里');
    H.eq(g.events.filter(function (e) { return e.t === 'collapse'; })[0].cost, 4, '事件记录扣费 4');
  });

  H.test('塌方扣费可以把 remaining 打到负数：之后不能再铺', function () {
    const g = G(['@...'], { budget: 2, collapse: { after: 2, cost: 5, cells: [] } });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2 触发塌方');
    H.eq(g.remaining, -5, '2 − 2 − 5 = −5');
    H.eq(g.scoredSpent, 7, 'scoredSpent = 2 + 5');
    H.no(g.canPlace(F.at(lv, 0, 0, 3)), 'remaining<0 不能再铺');
  });

  H.test('bury:false：已铺的格子跳过不埋，只塌空地', function () {
    const g = G(['@.....'], {
      budget: 10,
      collapse: { after: 3, bury: false, cells: [[0, 2, 0]] }
    });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2);
    const x3 = F.at(lv, 0, 0, 3), x4 = F.at(lv, 0, 0, 4);
    H.ok(g.place(x1), '铺 x1');
    H.ok(g.place(x2), '铺 x2');
    H.ok(g.place(x3), '铺 x3 触发塌方');
    H.ok(g.collapsed, '塌方已触发');
    H.eq(g.paved[x2], 1, 'x2 已铺 → 跳过，仍在路上');
    H.eq(g.buried[x2], 0, 'x2 没有被埋');
    H.eq(g.pathLen(), 4, '路径没有被截断');
    H.ok(g.canPlace(x4), '还能继续铺');
    H.ok(g.place(x4), '继续铺 x4');
  });

  H.test('bury:true / 缺省：埋已铺格（对照 bury:false）', function () {
    const g = G(['@.....'], {
      budget: 10,
      collapse: { after: 3, bury: true, cells: [[0, 2, 0]] }
    });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 x3 触发塌方');
    H.eq(g.buried[F.at(lv, 0, 0, 2)], 1, 'x2 被埋');
    H.eq(g.pathLen(), 2, '从 x2 截断');
  });

  H.test('collapse.cells 坐标是 [z, x, y]', function () {
    // 2 层：第 2 层 (x=3, y=0) 被埋，而不是第 1 层同坐标
    const g = L([
      ['@....', '.....'],
      ['.....', '.....']
    ], { budget: 20, collapse: { after: 2, cells: [[1, 3, 0]] } });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2 触发塌方');
    H.eq(g.buried[MC.idxOf(lv, 1, 0, 3)], 1, '第 2 层 (x=3,y=0) 被埋');
    H.eq(g.buried[MC.idxOf(lv, 0, 0, 3)], 0, '第 1 层同坐标没被埋');
  });

  H.test('collapse.cells 的 x / y 不会写反', function () {
    // [0,3,1] = 第 1 层 x=3, y=1（不是 x=1,y=3）
    const rows = ['@....', '.....', '.....', '.....', '.....'];
    const g = G(rows, { budget: 20, collapse: { after: 2, cells: [[0, 3, 1]] } });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2 触发塌方');
    H.eq(g.buried[MC.idxOf(lv, 0, 1, 3)], 1, '(x=3, y=1) 被埋');
    H.eq(g.buried[MC.idxOf(lv, 0, 3, 1)], 0, '(x=1, y=3) 没被埋');
  });

  H.test('多个塌方格：路上的截断，其余只埋', function () {
    const g = G(['@.....'], {
      budget: 10, collapse: { after: 3, cells: [[0, 2, 0], [0, 4, 0]] }
    });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 x3 触发塌方');
    H.eq(g.buried[F.at(lv, 0, 0, 2)], 1, 'x2 在路上被埋');
    H.eq(g.buried[F.at(lv, 0, 0, 4)], 1, 'x4 不在路上也被埋');
    H.eq(g.paved[F.at(lv, 0, 0, 3)], 0, 'x3 被截断拆掉');
    H.eq(g.pathLen(), 2, '只剩码头 + x1');
  });

  H.test('塌方恰好埋到末端：末端被埋、路径截到前一格', function () {
    const g = G(['@....'], { budget: 10, collapse: { after: 3, cells: [[0, 3, 0]] } });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 x3 触发塌方（x3 是末端）');
    H.eq(g.buried[F.at(lv, 0, 0, 3)], 1, '末端 x3 被埋');
    H.deep(g.path, [F.at(lv, 0, 0, 0), F.at(lv, 0, 0, 1), F.at(lv, 0, 0, 2)], '路径截到 x2');
    H.eq(g.tip(), F.at(lv, 0, 0, 2), '末端 x2');
  });

  H.test('塌方发生在笔画中间：丢弃塌方前的笔画，之后仍可撤销', function () {
    const g = G(['@.....'], { budget: 10, collapse: { after: 2, cells: [] } });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1), x2 = F.at(lv, 0, 0, 2), x3 = F.at(lv, 0, 0, 3);
    g.beginStroke();
    H.ok(g.place(x1), '笔画内铺 x1');
    H.ok(g.place(x2), '笔画内铺 x2 触发塌方（塌方前 2 格不可撤销）');
    H.ok(g.place(x3), '塌方后同一笔画继续铺 x3');
    g.endStroke();

    H.eq(g.history.length, 1, '撤销栈里只有塌方后新的一笔');
    H.deep(g.history[0], { cells: [x3] }, '笔画记录只含塌方后铺的 x3');
    H.eq(g.remaining, 7, '花费 3');
    H.ok(g.undo(), '撤销塌方后的一笔');
    H.eq(g.paved[x3], 0, 'x3 被撤掉');
    H.eq(g.remaining, 8, '退还 x3 的 1');
    H.ok(g.paved[x1] && g.paved[x2], '塌方前的 2 格仍铺着（已不可撤销）');
    H.no(g.undo(), '塌方前的笔画不可撤销');
  });

  H.test('塌方 cost=0 且 cells 为空：只标记 collapsed，不影响账目', function () {
    const g = G(['@...'], { budget: 10, collapse: { after: 2, cost: 0, cells: [] } });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2 触发塌方');
    H.ok(g.collapsed, '已塌方');
    H.eq(g.remaining, 8, 'remaining 只减了铺路费');
    H.eq(g.scoredSpent, 2, 'scoredSpent 只含铺路费');
    H.eq(g.events.filter(function (e) { return e.t === 'collapse'; })[0].cost, 0, '事件记录扣费 0');
  });
});
