/* =============================================================
 * 清单 2（续）：单向格
 *   - '^' 只能从南、'>' 只能从西、'v' 只能从北、'<' 只能从东进入
 *   - 反方向 / 侧向必须被拒（entryOK + canPlace / place 双重验证）
 *   - 边界上所需入口在地图外时永远不可铺
 *   - 铺好后可作为出口向任意方向续铺
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');
const MC = F.MC;

function G(rows, o, opts) { return F.newGame(F.makeDef(rows, o), opts); }

H.suite('3. 单向格（四方向）', function () {

  H.test('entryOK：四方向各自的合法入口', function () {
    // 3x3 中间放单向格，四周都是地板；码头放左上角只为满足解析
    const cases = [
      { ch: '^', legal: [1, 2], name: '^ 从南进入' }, // (z=0,y=2,x=1)
      { ch: '>', legal: [0, 1], name: '> 从西进入' }, // (z=0,y=1,x=0)
      { ch: 'v', legal: [1, 0], name: 'v 从北进入' }, // (z=0,y=0,x=1)
      { ch: '<', legal: [2, 1], name: '< 从东进入' }  // (z=0,y=1,x=2)
    ];
    cases.forEach(function (cs) {
      const rows = ['@..', '.' + cs.ch + '.', '...'];
      const lv = MC.parseLevel(F.makeDef(rows, {}));
      const target = F.at(lv, 0, 1, 1);
      H.eq(lv.type_[target], MC.T.ONEWAY, cs.name + '：目标确实是单向格');
      const froms = [[0, 1], [1, 0], [2, 1], [1, 2]].map(function (c) { return F.at(lv, 0, c[1], c[0]); });
      froms.forEach(function (from) {
        const x = MC.xOf(lv, from), y = MC.yOf(lv, from);
        const isLegal = (cs.legal[0] === x && cs.legal[1] === y);
        H.eq(MC.entryOK(lv, from, target), isLegal,
          cs.name + '：入口 (' + x + ',' + y + ') 应' + (isLegal ? '合法' : '非法'));
      });
    });
  });

  H.test('canPlace / place：合法入口可以铺', function () {
    // '>'：码头在它西边
    let g = G(['@>.'], { budget: 10 });
    H.ok(g.canPlace(F.at(g.lv, 0, 0, 1)), '> 从西进入：可铺');
    H.ok(g.place(F.at(g.lv, 0, 0, 1)), '> place 成功');

    // '^'：码头在它南边
    g = G(['.^', '.@'], { budget: 10 });
    H.ok(g.canPlace(F.at(g.lv, 0, 0, 1)), '^ 从南进入：可铺');
    H.ok(g.place(F.at(g.lv, 0, 0, 1)), '^ place 成功');

    // 'v'：码头在它北边
    g = G(['.@', '.v'], { budget: 10 });
    H.ok(g.canPlace(F.at(g.lv, 0, 1, 1)), 'v 从北进入：可铺');
    H.ok(g.place(F.at(g.lv, 0, 1, 1)), 'v place 成功');

    // '<'：码头在它东边
    g = G(['<@'], { budget: 10 });
    H.ok(g.canPlace(F.at(g.lv, 0, 0, 0)), '< 从东进入：可铺');
    H.ok(g.place(F.at(g.lv, 0, 0, 0)), '< place 成功');
  });

  H.test('canPlace / place：非法入口方向必须拒绝', function () {
    // '>' 但码头在它南边 → 入口方向错
    let g = G(['.>', '.@'], { budget: 10 });
    const i = F.at(g.lv, 0, 0, 1);
    H.no(g.canPlace(i), '> 从南进入：canPlace=false');
    H.no(g.place(i), '> 从南进入：place=false');

    // '^' 但码头在它西边
    g = G(['@^'], { budget: 10 });   // 入口需要南边，地图外/不对
    H.no(g.canPlace(F.at(g.lv, 0, 0, 1)), '^ 从西进入：拒绝');

    // 'v' 但码头在它东边
    g = G(['.v@'], { budget: 10 });
    H.no(g.canPlace(F.at(g.lv, 0, 0, 1)), 'v 从东进入：拒绝');

    // '<' 但码头在它西边
    g = G(['@<.'], { budget: 10 });
    H.no(g.canPlace(F.at(g.lv, 0, 0, 1)), '< 从西进入：拒绝');
  });

  H.test('边界上所需入口在地图外 → 永远不可铺', function () {
    // '^' 在第一行，需要从南（y=1）进入；地图只有 1 行 → 无南邻格
    const g = G(['@^'], { budget: 10 });
    H.no(g.canPlace(F.at(g.lv, 0, 0, 1)), '^ 所需入口在地图外，不可铺');
    // '>' 在地图最左列，需要从西进入 → 无西邻格
    const g2 = G(['>@'], { budget: 10 });
    H.no(g2.canPlace(F.at(g2.lv, 0, 0, 0)), '> 所需入口在地图外，不可铺');
  });

  H.test('铺好后可作为出口向任意方向续铺（只限制入口不限制出口）', function () {
    const g = G(['@>.'], { budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '先铺 >');
    H.ok(g.canPlace(F.at(lv, 0, 0, 2)), '> 可以继续向东铺（出口不限）');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '续铺成功');
    H.eq(g.pathLen(), 3, '路径长度 3');
  });

  H.test('单向格链：连续的单向格每步入口都要合法', function () {
    // > 后接 v：从 > 位置向下进入 v 是合法的（v 的入口是北）
    const g = G(['@>.', '..v'], { budget: 10 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 >');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '铺 > 东边的 .');
    H.ok(g.canPlace(F.at(lv, 0, 1, 2)), '从 (2,0) 向下进入 v');
    H.ok(g.place(F.at(lv, 0, 1, 2)), '铺 v');
  });
});
