/* =============================================================
 * 巷陌航线 —— 无尽模式 arena.js
 *
 * 无尽模式 = 生成器 + 单池经济：
 *   D_i = D_{i-1} + s_i − t_i − P_i      D < 0 即本轮结束
 *   t_i = β_i · Opt_i （关卡税）
 *   P_i = 商店花费
 *
 * 生成器保证：每张图都连通、可解、Opt 落在合理区间。
 * ============================================================= */
(function (root) {
  'use strict';
  var MC = root.MC || (root.MC = {});

  /* ---------- 可复现随机数 ---------- */

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }
  function ri(rnd, a, b) { return a + Math.floor(rnd() * (b - a + 1)); }

  /* ---------- 难度参数 ---------- */

  function sizeFor(n) {
    if (n <= 4) return { W: 10, H: 7, shops: ri2(n, 4, 5) };
    if (n <= 9) return { W: 12, H: 8, shops: ri2(n, 5, 7) };
    if (n <= 16) return { W: 14, H: 9, shops: ri2(n, 6, 8) };
    return { W: 15, H: 9, shops: 8 };
  }
  function ri2(n, a, b) { return a + (n * 37 % (b - a + 1)); }

  /** 关卡税占 Opt 的比例：越往后越贴着玩家水平 */
  function beta(n) {
    if (n <= 4) return 0.50;
    if (n <= 9) return 0.56;
    if (n <= 16) return 0.62;
    return Math.min(0.72, 0.62 + (n - 16) * 0.008);
  }

  /** 预算松紧：越往后越紧 */
  function budgetFactor(n) {
    if (n <= 4) return 1.35;
    if (n <= 9) return 1.25;
    if (n <= 16) return 1.15;
    return 1.08;
  }

  /* ---------- 生成地图 ---------- */

  function blank(W, H) {
    var g = [], y, x;
    for (y = 0; y < H; y++) {
      var row = [];
      for (x = 0; x < W; x++) row.push('.');
      g.push(row);
    }
    return g;
  }

  function carve(rnd, g, W, H) {
    var x, y;
    // 1. 啃边：外围一圈随机变成地图外
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        var border = (x === 0 || y === 0 || x === W - 1 || y === H - 1);
        if (!border) continue;
        if (rnd() < 0.55) g[y][x] = ' ';
      }
    }
    // 2. 几个凹口，制造不规则轮廓
    var bites = 2 + Math.floor(rnd() * 3);
    for (var b = 0; b < bites; b++) {
      var bx = ri(rnd, 1, W - 3), by = ri(rnd, 1, H - 3);
      var bw = ri(rnd, 1, 2), bh = ri(rnd, 1, 2);
      for (y = by; y < by + bh && y < H - 1; y++)
        for (x = bx; x < bx + bw && x < W - 1; x++) g[y][x] = ' ';
    }
  }

  function floors(g, W, H) {
    var out = [];
    for (var y = 0; y < H; y++)
      for (var x = 0; x < W; x++)
        if (g[y][x] === '.' || g[y][x] === '@') out.push([x, y]);
    return out;
  }

  function dist(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]); }

  function buildOnce(rnd, cfg, n) {
    var W = cfg.W, H = cfg.H;
    var g = blank(W, H);
    carve(rnd, g, W, H);

    // 连通性修正：保留最大连通块，其余变成地图外
    keepLargest(g, W, H);

    var fl = floors(g, W, H);
    if (fl.length < 40) return null;

    // 码头：靠左边的地面
    var left = fl.filter(function (c) { return c[0] <= Math.floor(W / 3); });
    if (!left.length) return null;
    var dock = pick(rnd, left);
    g[dock[1]][dock[0]] = '@';

    // 商铺：离码头够远、彼此不相邻
    var cand = fl.filter(function (c) {
      return dist(c, dock) >= Math.max(4, Math.floor(W * 0.45));
    });
    if (cand.length < cfg.shops) return null;
    shuffle(rnd, cand);
    var shops = [];
    for (var i = 0; i < cand.length && shops.length < cfg.shops; i++) {
      var c = cand[i];
      var ok = true;
      for (var j = 0; j < shops.length; j++) if (dist(c, shops[j]) < 2) { ok = false; break; }
      if (ok) shops.push(c);
    }
    if (shops.length < 3) return null;

    var ids = 'ABCDEFGH';
    var weights = {};
    for (i = 0; i < shops.length; i++) {
      g[shops[i][1]][shops[i][0]] = ids[i];
      weights[ids[i]] = ri(rnd, 14, 26);
    }

    // 障碍
    var wallCount = Math.floor(n * 0.9) + 2;
    for (var w = 0; w < wallCount; w++) {
      var p = pick(rnd, fl);
      if (g[p[1]][p[0]] !== '.') continue;
      g[p[1]][p[0]] = '#';
    }

    // 窄巷
    var narrowCount = n >= 6 ? Math.min(8, 2 + Math.floor((n - 5) * 0.6)) : 0;
    for (var k = 0; k < narrowCount; k++) {
      var q = pick(rnd, fl);
      if (g[q[1]][q[0]] !== '.') continue;
      g[q[1]][q[0]] = rnd() < 0.65 ? '2' : '3';
    }

    // 单向格（后期）
    if (n >= 8) {
      var ow = Math.min(4, 1 + Math.floor((n - 8) / 3));
      for (var o = 0; o < ow; o++) {
        var r2 = pick(rnd, fl);
        if (g[r2[1]][r2[0]] !== '.') continue;
        g[r2[1]][r2[0]] = pick(rnd, ['>', '<', '^', 'v']);
      }
    }

    // 撒完墙之后复检：每家商铺都必须能从码头走到，否则这张图作废
    var seen = reachMap(g, W, H, dock[0], dock[1]);
    for (var s2 = 0; s2 < shops.length; s2++) {
      if (!seen[shops[s2][1]][shops[s2][0]]) return null;
    }

    return { g: g, W: W, H: H, shopIds: ids.slice(0, shops.length).split(''), weights: weights };
  }

  /** 从 (sx,sy) 出发，沿可走格（非 void、非墙）做 BFS */
  function reachMap(g, W, H, sx, sy) {
    var seen = [];
    for (var y = 0; y < H; y++) { var row = []; for (var x = 0; x < W; x++) row.push(false); seen.push(row); }
    var q = [[sx, sy]];
    seen[sy][sx] = true;
    while (q.length) {
      var c = q.shift();
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var i = 0; i < 4; i++) {
        var nx = c[0] + dirs[i][0], ny = c[1] + dirs[i][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        if (seen[ny][nx]) continue;
        var ch = g[ny][nx];
        if (ch === ' ' || ch === '#') continue;
        seen[ny][nx] = true;
        q.push([nx, ny]);
      }
    }
    return seen;
  }

  function keepLargest(g, W, H) {
    var seen = [], y, x, i, best = [], bestLen = 0;
    for (y = 0; y < H; y++) { seen.push([]); for (x = 0; x < W; x++) seen[y].push(false); }
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        if (seen[y][x] || g[y][x] === ' ') continue;
        var q = [[x, y]], comp = [];
        seen[y][x] = true;
        while (q.length) {
          var c = q.pop(); comp.push(c);
          var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (i = 0; i < 4; i++) {
            var nx = c[0] + dirs[i][0], ny = c[1] + dirs[i][1];
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            if (seen[ny][nx] || g[ny][nx] === ' ') continue;
            seen[ny][nx] = true;
            q.push([nx, ny]);
          }
        }
        if (comp.length > bestLen) { bestLen = comp.length; best = comp; }
      }
    }
    for (y = 0; y < H; y++)
      for (x = 0; x < W; x++)
        if (!seen[y][x] && g[y][x] !== ' ') g[y][x] = ' ';
  }

  function shuffle(rnd, a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- 对外：生成一关 ---------- */

  /**
   * @param {number} seed 本轮种子
   * @param {number} n    第几关（从 1 开始）
   */
  function generate(seed, n) {
    var cfg = sizeFor(n);
    for (var attempt = 0; attempt < 60; attempt++) {
      var rnd = mulberry32(seed * 7919 + n * 104729 + attempt * 15485863);
      var raw = buildOnce(rnd, cfg, n);
      if (!raw) continue;

      var rows = raw.g.map(function (r) { return r.join(''); });
      var def = {
        id: 900 + n,
        name: '第 ' + n + ' 街',
        subtitle: '无尽模式',
        type: 'normal',
        alpha: 0.82,
        tickets: n <= 6 ? Infinity : 3,
        budget: 60,
        allBonus: 0,
        layers: [{ name: '底层', rows: rows }],
        shops: raw.weights,
        hintUses: 1
      };

      var lv;
      try { lv = MC.parseLevel(def); } catch (e) { continue; }

      // 先放开预算求一次，拿到“最优解要几格”
      var probe = MC.parseLevel(Object.assign({}, def, { budget: 1000, allBonus: 0 }));
      var res;
      try { res = MC.solve(probe); } catch (e) { continue; }

      var c = res.optCost;
      var B = Math.max(c + 1, Math.ceil(c * budgetFactor(n)));
      var wsum = 0;
      res.bestShops.forEach(function (id) { wsum += raw.weights[id]; });
      var bonus = Math.round(wsum * 0.10);
      var opt = wsum - 2 * c + (res.bestShops.length === raw.shopIds.length ? bonus : 0);

      // 硬约束：最优解必须有正收益，而且不能太容易（路线得真的绕）
      if (opt < 12) continue;

      def.budget = B;
      def.allBonus = bonus;
      var finalLv = MC.parseLevel(def);
      // 重新求解一次，把 opt 与最优路径写死
      var finalRes = MC.solve(finalLv);
      def.opt = finalRes.opt;
      def.optCost = finalRes.optCost;
      def.bestPath = finalRes.bestPath;
      def.bestShops = finalRes.bestShops;
      def.fog = [];
      if (n >= 6 && finalLv.shops.length >= 4) {
        // 后期藏 1~2 家权重
        var hide = n >= 10 ? 2 : 1;
        var ids2 = finalLv.shops.map(function (s) { return s.id; });
        def.fog = ids2.slice(-hide);
      }
      return MC.parseLevel(def);
    }
    return null;
  }

  /* ---------- 经济 ---------- */

  function quota(lv, n) { return Math.round(lv.opt * beta(n)); }

  /** 商店定价：占 Opt 的百分比 */
  var PRICE = {
    reroll: 0.06, lantern: 0.06, rush: 0.08,
    veteran: 0.10, spare: 0.10, relief: 0.10,
    pearl: 0.14, hammer: 0.16
  };

  function priceOf(itemId, lv) {
    var p = PRICE[itemId] || 0.04;
    return Math.max(4, Math.round(lv.opt * p));
  }

  /** 随机上架 3 件 */
  function shopStock(rnd, lv) {
    var pool = MC.ITEMS.map(function (i) { return i.id; });
    var out = [];
    var used = {};
    var guard = 0;
    while (out.length < 3 && guard++ < 50) {
      var id = pool[Math.floor(rnd() * pool.length)];
      if (used[id]) continue;
      used[id] = 1;
      out.push({ id: id, price: priceOf(id, lv) });
    }
    return out;
  }

  MC.Arena = {
    generate: generate,
    quota: quota,
    beta: beta,
    priceOf: priceOf,
    shopStock: shopStock,
    mulberry32: mulberry32
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
