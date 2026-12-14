/* =============================================================
 * 清单 2（续）：中转站
 *   - 相邻两层同 (x,y) 都是 '%' 才连通；任一侧不是 '%' 不能穿层
 *   - L=3 时隔一层不能穿层（只能逐层）
 *   - 跨层后从码头出发可达
 *   - 中转站也可作为普通同层格子进入 / 出口
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');
const MC = F.MC;

function L(layers, o) { return F.newGame(F.makeLayeredDef(layers, o)); }

H.suite('4. 中转站（成对连通）', function () {

  H.test('相邻两层同 (x,y) 都是 % 才连通：可以穿层', function () {
    // 下层码头 (0,0)、中转站 (1,0)；上层同坐标 (1,0) 也是 %
    const g = L([
      ['@%', '..'],
      ['.%', '..']
    ], { budget: 20 });
    const lv = g.lv;
    const lowerPortal = F.at(lv, 0, 0, 1);
    const upperPortal = F.at(lv, 1, 0, 1);

    H.ok(MC.isPortal(lv, lowerPortal), '下层是中转站');
    H.ok(MC.isPortal(lv, upperPortal), '上层同坐标是中转站');
    H.ok(MC.neighbors(lv, lowerPortal).indexOf(upperPortal) >= 0, '中转站邻接关系包含上层同坐标');

    H.ok(g.place(lowerPortal), '先铺下层中转站');
    H.ok(g.canPlace(upperPortal), '可从下层同一坐标穿到上层');
    H.ok(g.place(upperPortal), '穿层成功');
    H.eq(g.pathLen(), 3, '路径：码头 + 下层 % + 上层 %');
    H.eq(g.path[2], upperPortal, '路径第 3 个是上层 %');
    H.eq(PC(g), 3, '已铺 3 格');

    const reach = F.reachableFromDock(g);
    H.eq(reach[upperPortal], 1, '跨层后从码头可达');
  });

  H.test('任一侧不是 % 就不能穿层', function () {
    const g = L([
      ['@%', '..'],
      ['..', '..']
    ], { budget: 20 });
    const lv = g.lv;
    const lowerPortal = F.at(lv, 0, 0, 1);
    const upperSame = F.at(lv, 1, 0, 1);
    H.ok(g.place(lowerPortal), '铺下层中转站');
    H.no(g.canPlace(upperSame), '上层同坐标不是 %，不能穿层');
    H.no(MC.neighbors(lv, lowerPortal).indexOf(upperSame) >= 0, '邻接关系里不含非 % 的上层格');
  });

  H.test('L=3 隔一层不能穿层', function () {
    const g = L([
      ['@%', '..'],
      ['..', '..'],
      ['.%', '..']
    ], { budget: 20 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺第 1 层中转站');
    H.no(g.canPlace(F.at(lv, 2, 0, 1)), '第 1 层 → 第 3 层（隔一层）不能穿');
    H.no(MC.neighbors(lv, F.at(lv, 0, 0, 1)).indexOf(F.at(lv, 2, 0, 1)) >= 0, '邻接关系不跨两层');
  });

  H.test('L=3 逐层可穿：第 1 层 → 第 2 层', function () {
    const g = L([
      ['@%', '..'],
      ['.%', '..'],
      ['.%', '..']
    ], { budget: 20 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺第 1 层 %');
    H.ok(g.canPlace(F.at(lv, 1, 0, 1)), '可穿到第 2 层 %');
    H.ok(g.place(F.at(lv, 1, 0, 1)), '穿到第 2 层');
    H.ok(g.canPlace(F.at(lv, 2, 0, 1)), '可继续穿到第 3 层 %');
    H.ok(g.place(F.at(lv, 2, 0, 1)), '穿到第 3 层');
    H.eq(g.pathLen(), 4, '路径长度 4');
  });

  H.test('同坐标不同 (x,y) 的中转站不连通', function () {
    const g = L([
      ['@%.', '...'],
      ['%..', '...']
    ], { budget: 20 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺下层 (1,0) 中转站');
    H.no(g.canPlace(F.at(lv, 1, 0, 0)), '上层 (0,0) 的中转站与下层 (1,0) 不同坐标，不连通');
    H.no(MC.neighbors(lv, F.at(lv, 0, 0, 1)).indexOf(F.at(lv, 1, 0, 0)) >= 0, '邻接关系不包含不同坐标的 %');
  });

  H.test('中转站同层可作为普通邻格进入 / 继续出口', function () {
    const g = L([
      ['@%..', '....']
    ], { budget: 20 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺同层 %');
    H.ok(g.canPlace(F.at(lv, 0, 0, 2)), '可从 % 继续同层向东铺');
    H.ok(g.place(F.at(lv, 0, 0, 2)), '续铺成功');
  });

  H.test('中转站不能从「上层」倒穿回已经走过的下层（已铺格不可重复）', function () {
    const g = L([
      ['@%', '..'],
      ['.%', '..']
    ], { budget: 20 });
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺下层 %');
    H.ok(g.place(F.at(lv, 1, 0, 1)), '穿到上层 %');
    H.no(g.canPlace(F.at(lv, 0, 0, 1)), '下层 % 已铺，不可重复占格');
  });
});

function PC(g) { return F.countPaved(g); }
