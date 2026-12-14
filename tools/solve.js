/* =============================================================
 * 巷陌航线 —— 离线求解器 solve.js（单航线版）
 *
 * 问题：从码头出发，走一条【不重复占格】的路径，让
 *       得分 = Σ商铺权重 − 2×路径代价 + 全连奖励  最大
 * 这是「带收益的最短简单路径」——TSP 路径的变种。
 *
 * 算法：
 *   1. 从每个终端（码头 + 每家商铺）跑一次 Dijkstra（点权），
 *      得到终端两两之间的最短代价与路径。
 *   2. Held-Karp 状压 DP：dp[mask][i] = 从码头出发、
 *      恰好访问 mask 里的商铺、最后停在商铺 i 的最小代价。
 *   3. 对每个 (mask, 终点) 重建完整路线，检查【没有重复占格】，
 *      再按真实走到的商铺重新算分，取最大。
 *
 * 复杂度 O(2^k·k² + k·n log n)，k 是商铺数。
 * ============================================================= */
(function (root) {
'use strict';

var isNode = (typeof module !== 'undefined' && typeof require === 'function');
var pathMod = isNode ? require('path') : null;
var MC = isNode ? require(require('path').join(__dirname, '..', 'js', 'core.js')) : root.MC;

var INF = 1 << 28;

/* ---------------- 二叉堆 ---------------- */

function MinHeap() { this.d = []; this.v = []; }
MinHeap.prototype.size = function () { return this.d.length; };
MinHeap.prototype.push = function (dist, idx) {
  var d = this.d, v = this.v, i = d.length;
  d.push(dist); v.push(idx);
  while (i > 0) {
    var p = (i - 1) >> 1;
    if (d[p] <= d[i]) break;
    var td = d[p]; d[p] = d[i]; d[i] = td;
    var tv = v[p]; v[p] = v[i]; v[i] = tv;
    i = p;
  }
};
MinHeap.prototype.pop = function () {
  var d = this.d, v = this.v;
  var top = { d: d[0], v: v[0] };
  var ld = d.pop(), lv = v.pop();
  if (d.length) {
    d[0] = ld; v[0] = lv;
    var i = 0;
    for (;;) {
      var l = i * 2 + 1, r = l + 1, m = i;
      if (l < d.length && d[l] < d[m]) m = l;
      if (r < d.length && d[r] < d[m]) m = r;
      if (m === i) break;
      var td = d[m]; d[m] = d[i]; d[i] = td;
      var tv = v[m]; v[m] = v[i]; v[i] = tv;
      i = m;
    }
  }
  return top;
};

/* ---------------- 单源 Dijkstra（点权） ---------------- */

function dijkstra(lv, src) {
  var n = lv.n;
  var dist = new Int32Array(n).fill(INF);
  var par = new Int32Array(n).fill(-1);
  var done = new Uint8Array(n);
  var heap = new MinHeap();

  dist[src] = 0;
  heap.push(0, src);
  while (heap.size()) {
    var cur = heap.pop();
    var v = cur.v;
    if (done[v]) continue;
    done[v] = 1;
    var nb = MC.neighbors(lv, v);
    for (var t = 0; t < nb.length; t++) {
      var u = nb[t];
      if (done[u]) continue;
      if (!MC.entryOK(lv, v, u)) continue;
      var nd = dist[v] + lv.cost[u];
      if (nd < dist[u]) {
        dist[u] = nd;
        par[u] = v;
        heap.push(nd, u);
      }
    }
  }
  return { dist: dist, par: par };
}

/** 取 src→dst 的具体路径（含两端） */
function tracePath(par, src, dst) {
  var out = [], cur = dst, guard = 0;
  while (cur !== -1 && guard++ < 4096) {
    out.push(cur);
    if (cur === src) break;
    cur = par[cur];
  }
  if (out[out.length - 1] !== src) return null;
  out.reverse();
  return out;
}

/* ---------------- 求解 ---------------- */

function solve(level) {
  var lv = level;
  var k = lv.shops.length;
  if (k > 14) throw new Error('商铺太多（' + k + ' 家），2^k 顶不住');

  var n = lv.n;
  var dock = lv.dock;
  var shops = lv.shops.map(function (s) { return s.idx; });

  // ---- 1. 每个终端跑一次 Dijkstra ----
  var S = k + 1;                       // 终端总数（0 = 码头）
  var terms = [dock].concat(shops);
  var D = [], P = [];
  for (var i = 0; i < S; i++) {
    var r = dijkstra(lv, terms[i]);
    D.push(r.dist);
    P.push(r.par);
  }

  // ---- 2. Held-Karp ----
  var W = 1 << k;
  var dp = new Float64Array(W * k).fill(INF);
  var prev = new Int32Array(W * k).fill(-1);

  for (i = 0; i < k; i++) dp[(1 << i) * k + i] = D[0][shops[i]];

  for (var mask = 1; mask < W; mask++) {
    for (var end = 0; end < k; end++) {
      if (!(mask & (1 << end))) continue;
      var cur = dp[mask * k + end];
      if (cur >= INF) continue;
      for (var nxt = 0; nxt < k; nxt++) {
        if (mask & (1 << nxt)) continue;
        var add = D[end + 1][shops[nxt]];
        if (add >= INF) continue;
        var nm = mask | (1 << nxt);
        var val = cur + add;
        if (val < dp[nm * k + nxt]) {
          dp[nm * k + nxt] = val;
          prev[nm * k + nxt] = end;
        }
      }
    }
  }

  // ---- 3. 对每个候选重建路线，校验“不重复占格”，按真实分数取最优 ----
  var best = null;
  var bonus = lv.allBonus || 0;
  var full = W - 1;

  var cands = [];
  for (mask = 1; mask < W; mask++) {
    for (end = 0; end < k; end++) {
      if (!(mask & (1 << end))) continue;
      var cost = dp[mask * k + end];
      if (cost >= INF) continue;
      if (cost > lv.budget) continue;
      cands.push({ mask: mask, end: end, cost: cost });
    }
  }
  // 高权重 / 短路径的先试
  cands.sort(function (a, b) {
    return scoreOf(b.mask, b.cost) - scoreOf(a.mask, a.cost);
  });

  for (var c = 0; c < cands.length; c++) {
    var cand = cands[c];
    var route = buildRoute(cand.mask, cand.end);
    if (!route) continue;
    if (!isSimple(route)) continue;
    var act = actualScore(route);
    if (!best || act.score > best.score) {
      best = { score: act.score, cost: act.cost, mask: cand.mask, route: route, shops: act.shops };
    }
  }

  if (!best) throw new Error('关卡 ' + lv.id + ' 无解：预算内不存在合法航线');

  var bestPath = best.route.map(function (idx) { return [MC.zOf(lv, idx), MC.xOf(lv, idx), MC.yOf(lv, idx)]; });

  return {
    opt: best.score,
    optCost: best.cost,
    bestMask: best.mask,
    bestShops: lv.shops.filter(function (s, j) { return best.mask & (1 << j); }).map(function (s) { return s.id; }),
    bestPath: bestPath,
    routeShops: best.shops.map(function (j) { return lv.shops[j].id; })
  };

  /* -------- 内部函数 -------- */

  function wsum(mask) {
    var s = 0;
    for (var j = 0; j < k; j++) if (mask & (1 << j)) s += lv.shops[j].w;
    return s;
  }

  function scoreOf(mask, cost) {
    return wsum(mask) - 2 * cost + (mask === full ? bonus : 0);
  }

  /** 按 mask/end 还原终端顺序，再拼成一条完整格子序列 */
  function buildRoute(mask, end) {
    var order = [], cur = end, m = mask, guard = 0;
    while (cur !== -1 && guard++ < 64) {
      order.push(cur);
      var p = prev[m * k + cur];
      m = m ^ (1 << cur);
      cur = p;
    }
    order.reverse();
    if (order.length !== bitCount(mask)) return null;

    var route = [dock];
    var pt = 0;                       // 当前所在终端在 terms 里的下标（0 = 码头）
    for (var j = 0; j < order.length; j++) {
      var to = shops[order[j]];
      if (terms[pt] === to) { pt = order[j] + 1; continue; }
      var seg = tracePath(P[pt], terms[pt], to);
      if (!seg) return null;
      for (var t = 1; t < seg.length; t++) route.push(seg[t]);
      pt = order[j] + 1;
    }
    return route;
  }

  function isSimple(route) {
    var seen = new Uint8Array(n);
    for (var t = 0; t < route.length; t++) {
      if (seen[route[t]]) return false;
      seen[route[t]] = 1;
    }
    return true;
  }

  /** 按“真实走过的格子”重新算分（可能顺路多接了几家） */
  function actualScore(route) {
    var seen = new Uint8Array(n);
    var cost = 0, shopMask = 0, j;
    for (var t = 0; t < route.length; t++) {
      var idx = route[t];
      if (seen[idx]) continue;
      seen[idx] = 1;
      if (idx !== dock) cost += lv.cost[idx];
      for (j = 0; j < k; j++) if (shops[j] === idx) shopMask |= (1 << j);
    }
    var sc = wsum(shopMask) - 2 * cost + (shopMask === full ? bonus : 0);
    var list = [];
    for (j = 0; j < k; j++) if (shopMask & (1 << j)) list.push(j);
    return { score: sc, cost: cost, shops: list };
  }
}

function bitCount(x) { var c = 0; while (x) { x &= x - 1; c++; } return c; }

/* ---------------- 校验 ---------------- */

function validate(level, res) {
  var issues = [];
  var lv = level;

  // 1. 所有商铺必须从码头可达
  var d0 = dijkstra(lv, lv.dock).dist;
  lv.shops.forEach(function (s) {
    if (d0[s.idx] >= INF) issues.push('商铺 ' + s.id + ' 从码头不可达');
  });

  // 2. 最优解必须铺得出来
  if (res.optCost > lv.budget) issues.push('最优路线要 ' + res.optCost + ' 航材，超过预算 ' + lv.budget);
  if (res.opt <= 0) issues.push('最优解得分为 ' + res.opt + '，关卡没有正收益');

  // 3. 预算不能紧到连最优路线都走不完
  if (lv.budget < res.optCost) issues.push('预算 ' + lv.budget + ' < 最优路线代价 ' + res.optCost);

  // 4. 三星线必须低于 opt（α<1 恒成立，防手误）
  var three = Math.round(lv.alpha * res.opt);
  if (three > res.opt) issues.push('三星线高于 Opt');

  return { issues: issues, t: {
    pass: Math.round((lv.alpha - 0.20) * res.opt),
    two: Math.round((lv.alpha - 0.10) * res.opt),
    three: three
  } };
}

var API = { solve: solve, validate: validate, MinHeap: MinHeap, dijkstra: dijkstra };
if (isNode) module.exports = API;
if (root.MC) { root.MC.solve = solve; root.MC.validate = validate; }

/* ---------------- 命令行 ---------------- */

if (isNode && require.main === module) {
  var levels = require(require('path').join(__dirname, '..', 'js', 'levels.src.js'));
  var only = process.argv[2] ? Number(process.argv[2]) : null;
  console.log('关卡  商铺  Opt   路线代价  预算   三星线  通关线   用时');
  console.log('----  ----  ----  --------  ----   ------  ------   ----');
  levels.forEach(function (def) {
    if (only && def.id !== only) return;
    var lv = MC.parseLevel(def);
    var t0 = Date.now();
    var res = solve(lv);
    var ms = Date.now() - t0;
    var v = validate(lv, res);
    console.log(
      String(def.id).padStart(3) + '   ' +
      String(lv.shops.length).padStart(4) + '  ' +
      String(res.opt).padStart(4) + '  ' +
      String(res.optCost).padStart(8) + '  ' +
      String(lv.budget).padStart(4) + '   ' +
      String(v.t.three).padStart(6) + '  ' +
      String(v.t.pass).padStart(6) + '  ' +
      String(ms).padStart(4) + 'ms'
    );
    v.issues.forEach(function (s) { console.log('      ⚠ ' + s); });
  });
}

})(typeof globalThis !== 'undefined' ? globalThis : this);
