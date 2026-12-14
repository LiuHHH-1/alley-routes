/* =============================================================
 * 清单 2：铺路合法性（单航线）
 *   - 只能从路径末端（tip）续接；非邻格 / 斜角拒绝
 *   - 重复格、墙、VOID、越界拒绝
 *   - 预算不足拒绝；失败操作不改变任何状态
 *   - 铺路扣费、pos / path / paid 落账正确
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');

function G(rows, o, opts) { return F.newGame(F.makeDef(rows, o), opts); }

H.suite('2. 铺路（单航线）', function () {

  H.test('只能从末端续接：非末端邻格一律拒绝', function () {
    const g = G(['@....'], { budget: 10 });
    const lv = g.lv;
    const dock = F.at(lv, 0, 0, 0);
    const x1 = F.at(lv, 0, 0, 1);
    const x2 = F.at(lv, 0, 0, 2);
    const x3 = F.at(lv, 0, 0, 3);
    const x4 = F.at(lv, 0, 0, 4);

    H.eq(g.path.length, 1, '初始航线只有码头');
    H.eq(g.path[0], dock, 'path[0] = 码头');
    H.eq(g.tip(), dock, '末端是码头');
    H.eq(g.paved[dock], 1, '码头已铺');

    H.ok(g.canPlace(x1), '码头邻格可铺');
    H.no(g.canPlace(x2), '非末端邻格 x2 不可铺');
    H.no(g.canPlace(x3), '非末端邻格 x3 不可铺');
    H.no(g.canPlace(x4), '非末端邻格 x4 不可铺');

    H.ok(g.place(x1), '铺 x1');
    H.ok(g.canPlace(x2), '铺完 x1 后 x2 成为末端邻格');
    H.no(g.canPlace(x3), 'x3 仍不可铺');
    H.ok(g.place(x2), '铺 x2');
    H.ok(g.canPlace(x3), '铺完 x2 后 x3 可铺');
    H.eq(g.pathLen(), 3, '路径长度 3');
    H.eq(g.tip(), x2, '末端是 x2');
  });

  H.test('非邻格 / 斜角拒绝', function () {
    const g = G(['@..', '...'], { budget: 10 });
    const lv = g.lv;
    const dock = F.at(lv, 0, 0, 0);
    const x1y0 = F.at(lv, 0, 0, 1);
    const x2y0 = F.at(lv, 0, 0, 2);
    const x1y1 = F.at(lv, 0, 1, 1);
    const x2y1 = F.at(lv, 0, 1, 2);

    H.ok(g.canPlace(x1y0), '正东邻格可铺');
    H.no(g.canPlace(x2y0), '隔一格的 x2y0 不可铺');
    H.no(g.canPlace(x1y1), '斜角 x1y1 不可铺');
    H.no(g.canPlace(x2y1), '斜角 x2y1 不可铺');
    H.no(g.place(x1y1), '斜角 place 返回 false');

    H.ok(g.place(x1y0), '铺 x1y0');
    H.ok(g.canPlace(x2y0), '铺后正东 x2y0 可铺');
    H.no(g.canPlace(F.at(lv, 0, 1, 0)), '从新末端看 x0y1 是斜角');
  });

  H.test('重复格拒绝：同一格不能铺两次', function () {
    const g = G(['@...'], { budget: 10 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1);
    H.ok(g.place(x1), '第一次铺 x1');
    H.no(g.canPlace(x1), '已铺格 canPlace=false');
    const before = F.snapshot(g);
    H.no(g.place(x1), '重复 place 返回 false');
    F.expectSameSnapshot(H, before, g, '重复铺');
  });

  H.test('墙 / VOID / 越界拒绝', function () {
    // 墙紧邻码头
    const gw = G(['@#'], { budget: 10 });
    H.no(gw.canPlace(F.at(gw.lv, 0, 0, 1)), '墙不可铺');
    H.no(gw.place(F.at(gw.lv, 0, 0, 1)), '墙 place=false');

    // VOID 紧邻码头
    const gv = G(['@ '], { budget: 10 });
    H.no(gv.canPlace(F.at(gv.lv, 0, 0, 1)), '空格（VOID）不可铺');

    const g = G(['@...'], { budget: 10 });
    H.no(g.canPlace(-1), '越界 -1');
    H.no(g.canPlace(g.n), '越界 n');
    H.no(g.canPlace(1e9), '越界巨大值');
    H.no(g.place(-1), '越界 place=false');
    H.no(g.place(g.n), '越界 place=false');
  });

  H.test('预算不足拒绝：remaining < 代价时不能铺', function () {
    const g = G(['@...'], { budget: 2 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 x1（剩 1）');
    H.eq(g.remaining, 1, 'remaining=1');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 x2（剩 0）');
    H.eq(g.remaining, 0, 'remaining=0');
    H.no(g.canPlace(F.at(lv, 0, 0, 3)), 'remaining=0 不能铺');
    const before = F.snapshot(g);
    H.no(g.place(F.at(lv, 0, 0, 3)), '预算不足 place=false');
    F.expectSameSnapshot(H, before, g, '预算不足');

    const g0 = G(['@.'], { budget: 0 });
    H.no(g0.canPlace(F.at(g0.lv, 0, 0, 1)), 'budget=0 不能铺代价 1 的格');
  });

  H.test('窄巷代价 2/3 正确扣费', function () {
    const g = G(['@23.'], { budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺代价 2 的 2');
    H.eq(g.remaining, 8, '扣 2');
    H.eq(g.scoredSpent, 2, 'scoredSpent=2');
    H.eq(g.paid[F.at(lv, 0, 0, 1)], 2, 'paid=2');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺代价 3 的 3');
    H.eq(g.remaining, 5, '再扣 3');
    H.eq(g.scoredSpent, 5, 'scoredSpent=5');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺代价 1 的 .');
    H.eq(g.remaining, 4, '再扣 1');
    H.eq(g.scoredSpent, 6, 'scoredSpent=6');
  });

  H.test('铺路落账：pos / paid / totalPlaced / history / 事件', function () {
    const g = G(['@...'], { budget: 10 });
    const lv = g.lv;
    const x1 = F.at(lv, 0, 0, 1);
    H.ok(g.place(x1), '铺 x1');
    H.eq(g.remaining, 9, 'remaining');
    H.eq(g.scoredSpent, 1, 'scoredSpent');
    H.eq(g.paid[x1], 1, 'paid');
    H.eq(g.paidSpare[x1], 0, 'paidSpare');
    H.eq(g.pos[x1], 1, 'pos');
    H.eq(g.totalPlaced, 1, 'totalPlaced');
    H.eq(g.history.length, 1, '未 beginStroke 时每次 place 是一笔');
    H.deep(g.history[0], { cells: [x1] }, 'history 内容');
    H.eq(g.pathLen(), 2, '路径长度');
  });

  H.test('失败操作不改变任何状态（墙 / 非末端 / 预算不足）', function () {
    const g = G(['@.#.'], { budget: 1 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '先铺 x1，此时 remaining=0');
    const before = F.snapshot(g);
    H.no(g.place(F.at(lv, 0, 0, 3)), '预算不足 + 非末端');
    F.expectSameSnapshot(H, before, g, '非法 place');
    H.no(g.place(F.at(lv, 0, 0, 2)), '墙');
    F.expectSameSnapshot(H, before, g, '非法 place（墙）');
  });

  H.test('一维地图两端边界：末端在边界时只能往内续接', function () {
    const g = G(['....@'], { budget: 10 });
    const lv = g.lv;
    const dock = F.at(lv, 0, 0, 4);
    H.eq(g.tip(), dock, '码头在最右端');
    H.ok(g.canPlace(F.at(lv, 0, 0, 3)), '可向西铺');
    H.no(g.canPlace(F.at(lv, 0, 0, 5)), '东边越界不可铺');
    H.ok(g.place(F.at(lv, 0, 0, 3)), '铺 x3');
    H.ok(g.canPlace(F.at(lv, 0, 0, 2)), '继续向西');
  });
});
