/* =============================================================
 * 清单 1：关卡解析
 *   - 字符映射：' ' / '~' / '.' / '#' / '@' / '%' / '2' / '3'
 *     / '^>v<' / 'A-Z' 的地块类型、代价、单向方向、商铺权重
 *   - 行宽不一致按最长行补齐 VOID
 *   - 缺码头 / 多码头 / 商铺缺权重 / 多层行数不一致 / 未知字符 / 迷雾商铺不存在
 *   - 缺省字段（tickets=∞、allBonus=0、hintUses=2、type/subtitle/tip）
 *   - 多层坐标 / 编号换算
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');
const MC = F.MC;
const T = MC.T;

H.suite('1. 关卡解析', function () {

  H.test('字符映射：地块类型 / 代价 / 单向方向 / 商铺权重 / 坐标', function () {
    //             0    1    2    3    4    5    6    7    8    9   10   11   12   13
    const rows = [' .#@%23^>v<AB~'];
    const lv = MC.parseLevel(F.makeDef(rows, { shops: { A: 7, B: 9 } }));

    H.eq(lv.L, 1, '层数');
    H.eq(lv.H, 1, '行数');
    H.eq(lv.W, 14, '列数（最长行）');
    H.eq(lv.n, 14, '格子总数 n = L*W*H');

    const ix = function (x) { return F.at(lv, 0, 0, x); };
    const ty = function (x) { return lv.type_[ix(x)]; };

    H.eq(ty(0), T.VOID, '空格 → VOID');
    H.eq(ty(1), T.FLOOR, '. → FLOOR');
    H.eq(ty(2), T.WALL, '# → WALL');
    H.eq(ty(3), T.DOCK, '@ → DOCK');
    H.eq(ty(4), T.TRANSFER, '% → TRANSFER');
    H.eq(ty(5), T.NARROW, '2 → NARROW');
    H.eq(ty(6), T.NARROW, '3 → NARROW');
    H.eq(ty(7), T.ONEWAY, '^ → ONEWAY');
    H.eq(ty(8), T.ONEWAY, '> → ONEWAY');
    H.eq(ty(9), T.ONEWAY, 'v → ONEWAY');
    H.eq(ty(10), T.ONEWAY, '< → ONEWAY');
    H.eq(ty(11), T.SHOP, 'A → SHOP');
    H.eq(ty(12), T.SHOP, 'B → SHOP');
    H.eq(ty(13), T.VOID, '~ → VOID');

    H.eq(lv.cost[ix(0)], 9999, 'VOID 代价');
    H.eq(lv.cost[ix(1)], 1, '. 代价 1');
    H.eq(lv.cost[ix(2)], 9999, '# 代价');
    H.eq(lv.cost[ix(5)], 2, '2 代价 2');
    H.eq(lv.cost[ix(6)], 3, '3 代价 3');
    H.eq(lv.cost[ix(11)], 1, '商铺代价 1');

    H.eq(lv.dir[ix(7)], 1, '^ 方向 北');
    H.eq(lv.dir[ix(8)], 2, '> 方向 东');
    H.eq(lv.dir[ix(9)], 3, 'v 方向 南');
    H.eq(lv.dir[ix(10)], 4, '< 方向 西');

    H.eq(lv.weight[ix(11)], 7, '商铺 A 权重');
    H.eq(lv.weight[ix(12)], 9, '商铺 B 权重');
    H.eq(lv.weight[ix(1)], 0, '非商铺权重 0');

    H.eq(lv.dock, ix(3), '码头编号');
    H.eq(lv.shopOf.A, ix(11), 'shopOf.A');
    H.eq(lv.shopOf.B, ix(12), 'shopOf.B');
    H.eq(lv.shops.length, 2, '商铺数量');
    H.deep(lv.shops[0], { id: 'A', idx: ix(11), w: 7, z: 0, x: 11, y: 0 }, '商铺 A 坐标');
    H.deep(lv.shops[1], { id: 'B', idx: ix(12), w: 9, z: 0, x: 12, y: 0 }, '商铺 B 坐标');

    H.no(MC.passable(lv, ix(2)), '# 不可通行');
    H.no(MC.passable(lv, ix(13)), '~ 不可通行');
    H.ok(MC.passable(lv, ix(1)), '. 可通行');
    H.ok(MC.isPortal(lv, ix(4)), '% 是码头中转站');
    H.no(MC.isPortal(lv, ix(3)), '@ 不是中转站');
  });

  H.test('行宽不一致：按最长行补齐 VOID', function () {
    // 第 1 行只有 2 列，第 2 行 4 列 → W=4，短行后面补 VOID
    const lv = MC.parseLevel(F.makeDef(['@.', '....'], {}));
    H.eq(lv.W, 4, 'W 取最长行');
    H.eq(lv.H, 2, 'H');
    H.eq(lv.type_[F.at(lv, 0, 0, 0)], T.DOCK, '码头');
    H.eq(lv.type_[F.at(lv, 0, 0, 1)], T.FLOOR, '第 1 行第 2 列是 .');
    H.eq(lv.type_[F.at(lv, 0, 0, 2)], T.VOID, '第 1 行第 3 列补 VOID');
    H.eq(lv.type_[F.at(lv, 0, 0, 3)], T.VOID, '第 1 行第 4 列补 VOID');
    H.eq(lv.cost[F.at(lv, 0, 0, 2)], 9999, '补出来的 VOID 代价 9999');
  });

  H.test('缺码头：抛错', function () {
    H.throws(function () { MC.parseLevel(F.makeDef(['....'], {})); }, /没有码头/, '无 @ 时必须抛错');
  });

  H.test('多码头：抛错', function () {
    H.throws(function () { MC.parseLevel(F.makeDef(['@.@'], {})); }, /码头只能有一个/, '两个 @ 必须抛错');
  });

  H.test('商铺缺权重：抛错', function () {
    H.throws(function () {
      MC.parseLevel(F.makeDef(['@A'], { shops: {} }));
    }, /没有配权重/, 'A 没配权重必须抛错');
    H.throws(function () {
      MC.parseLevel(F.makeDef(['@AB'], { shops: { A: 10 } }));
    }, /没有配权重/, 'B 没配权重必须抛错');
  });

  H.test('两层行数不一致：抛错', function () {
    H.throws(function () {
      MC.parseLevel(F.makeLayeredDef([['@.'], ['..', '..']], {}));
    }, /行数与第 1 层不一致/, '层间行数不一致必须抛错');
  });

  H.test('未知地图字符：抛错', function () {
    H.throws(function () {
      MC.parseLevel(F.makeDef(['@?'], {}));
    }, /未知地图字符/, '未知字符必须抛错');
  });

  H.test('迷雾里的商铺不存在：抛错', function () {
    H.throws(function () {
      MC.parseLevel(F.makeDef(['@A'], { shops: { A: 10 }, fog: ['B'] }));
    }, /迷雾里的商铺/, '迷雾引用不存在的商铺必须抛错');
  });

  H.test('缺省字段：tickets=∞ / allBonus=0 / hintUses=2 / type=normal', function () {
    const def = F.makeDef(['@.'], {});
    def.tickets = null;       // 关卡数据里 tickets:null 表示无限
    const lv = MC.parseLevel(def);
    H.eq(lv.tickets, Infinity, 'tickets=null → Infinity');
    H.eq(lv.allBonus, 0, '缺省 allBonus=0');
    H.eq(lv.hintUses, 2, '缺省 hintUses=2');
    H.eq(lv.type, 'normal', '缺省 type=normal');
    H.eq(lv.subtitle, '', '缺省 subtitle 空串');
    H.eq(lv.tip, '', '缺省 tip 空串');
    H.eq(lv.opt, 0, '缺省 opt=0');
    H.eq(lv.collapse, null, '缺省 collapse=null');
    H.deep(lv.fogCount, 0, '缺省无迷雾');
  });

  H.test('字段透传：alpha / budget / tickets / allBonus / opt / itemBan', function () {
    const lv = MC.parseLevel(F.makeDef(['@.'], {
      alpha: 0.74, budget: 23, tickets: 3, allBonus: 25, opt: 68, itemBan: ['spare']
    }));
    H.eq(lv.alpha, 0.74, 'alpha');
    H.eq(lv.budget, 23, 'budget');
    H.eq(lv.tickets, 3, 'tickets');
    H.eq(lv.allBonus, 25, 'allBonus');
    H.eq(lv.opt, 68, 'opt');
    H.deep(lv.itemBan, ['spare'], 'itemBan');
  });

  H.test('多层坐标与编号换算（idx / zOf / yOf / xOf / cellIdx）', function () {
    const lv = MC.parseLevel(F.makeLayeredDef([
      ['@...'],
      ['....']
    ], {}));
    H.eq(lv.L, 2, 'L');
    H.eq(lv.W, 4, 'W');
    H.eq(lv.H, 1, 'H');
    H.eq(lv.n, 8, 'n');

    const i = F.at(lv, 1, 0, 2);
    H.eq(i, 6, 'idxOf(z=1,y=0,x=2)=6');
    H.eq(MC.zOf(lv, i), 1, 'zOf');
    H.eq(MC.yOf(lv, i), 0, 'yOf');
    H.eq(MC.xOf(lv, i), 2, 'xOf');
    H.deep(F.xyzOf(lv, i), { z: 1, x: 2, y: 0 }, 'xyzOf');
    // 关卡数据里的坐标写法是 [z, x, y]
    H.eq(MC.cellIdx(lv, [1, 2, 0]), i, 'cellIdx([z,x,y])');
    H.eq(MC.cellIdx(lv, [0, 3, 0]), 3, '第 0 层 (x=3,y=0)');
  });

  H.test('多层商铺坐标正确（层号 / x / y）', function () {
    const lv = MC.parseLevel(F.makeLayeredDef([
      ['@...'],
      ['..A.']
    ], { shops: { A: 12 } }));
    H.eq(lv.shops.length, 1, '1 家商铺');
    H.deep(lv.shops[0], { id: 'A', idx: F.at(lv, 1, 0, 2), w: 12, z: 1, x: 2, y: 0 }, '第 2 层商铺坐标');
    H.eq(lv.shopOf.A, F.at(lv, 1, 0, 2), 'shopOf 用编号');
  });

  H.test('解析不污染关卡定义（Game 深拷贝可变地形）', function () {
    const def = F.makeDef(['@#.'], {});
    const lv = MC.parseLevel(def);
    const g = new MC.Game(lv, { hammer: true });
    const wall = F.at(lv, 0, 0, 1);
    H.eq(g.lv.type_[wall], T.WALL, '初始是墙');
    H.ok(g.useHammer(wall), '拆障锤砸墙');
    H.eq(lv.type_[wall], T.WALL, '原始关卡数据里仍是墙（未被污染）');
    H.eq(lv.n, 3, '原始 n 不变');
  });
});
