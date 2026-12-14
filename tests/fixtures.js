/* =============================================================
 * 测试公共工具（新规则：单条航线）
 *   - 造关卡 / 造 Game
 *   - 路径合法性独立校验（邻接 + 单向入口）
 *   - 预算影子账本（tracker）：每步对账 remaining / scoredSpent /
 *     spareLeft / 返工券 / 每格 paid / 已铺代价台账 / 得分公式
 * 只依赖 js/core.js，零第三方依赖。
 * ============================================================= */
'use strict';

const path = require('path');
const MC = require(path.join(__dirname, '..', 'js', 'core.js'));

/* ---------- 关卡定义 ---------- */

/** 单层关卡定义 */
function makeDef(rows, o) {
  o = o || {};
  return {
    id: o.id == null ? 1 : o.id,
    name: o.name || '测试关',
    type: o.type || 'normal',
    subtitle: o.subtitle || '',
    tip: o.tip || '',
    alpha: o.alpha == null ? 1 : o.alpha,
    tickets: o.tickets === undefined ? Infinity : o.tickets,
    budget: o.budget == null ? 20 : o.budget,
    allBonus: o.allBonus || 0,
    layers: [{ name: o.layerName || '地面', rows: rows.slice() }],
    shops: o.shops || {},
    fog: o.fog || [],
    collapse: o.collapse || null,
    hintUses: o.hintUses,
    opt: o.opt == null ? 0 : o.opt,
    optCost: o.optCost || 0,
    bestPath: o.bestPath || null,
    bestShops: o.bestShops || null,
    itemBan: o.itemBan || []
  };
}

/** 多层关卡定义。layers = [[rows...], [rows...]] */
function makeLayeredDef(layers, o) {
  o = o || {};
  return {
    id: o.id == null ? 1 : o.id,
    name: o.name || '测试关',
    type: o.type || 'normal',
    subtitle: o.subtitle || '',
    tip: o.tip || '',
    alpha: o.alpha == null ? 1 : o.alpha,
    tickets: o.tickets === undefined ? Infinity : o.tickets,
    budget: o.budget == null ? 20 : o.budget,
    allBonus: o.allBonus || 0,
    layers: layers.map(function (rows, k) {
      return {
        name: (o.layerNames && o.layerNames[k]) || ('第' + (k + 1) + '层'),
        rows: rows.slice()
      };
    }),
    shops: o.shops || {},
    fog: o.fog || [],
    collapse: o.collapse || null,
    hintUses: o.hintUses,
    opt: o.opt == null ? 0 : o.opt,
    optCost: o.optCost || 0,
    bestPath: o.bestPath || null,
    bestShops: o.bestShops || null,
    itemBan: o.itemBan || []
  };
}

/** 由关卡定义造一个 Game */
function newGame(def, opts) {
  return new MC.Game(MC.parseLevel(def), opts || {});
}

/** 坐标 -> 格子编号，参数顺序 (z, y, x) */
function at(lv, z, y, x) {
  return MC.idxOf(lv, z, y, x);
}

/** 格子编号 -> {z, x, y} */
function xyzOf(lv, i) {
  return { z: MC.zOf(lv, i), x: MC.xOf(lv, i), y: MC.yOf(lv, i) };
}

/* ---------- 路径 / 连通性独立校验 ---------- */

function countPaved(game) {
  let c = 0;
  for (let i = 0; i < game.n; i++) if (game.paved[i]) c++;
  return c;
}

/** 已铺格代价和（不含码头：码头从未被 charge） */
function currentCost(game) {
  let s = 0;
  for (let i = 0; i < game.n; i++) if (game.paved[i]) s += game.paid[i] + game.paidSpare[i];
  return s;
}

/**
 * 独立实现「从码头出发、沿已铺格可达」的 BFS：
 * 只看已铺格，并按单向格入口规则过滤。
 */
function reachableFromDock(game) {
  const lv = game.lv, n = game.n;
  const seen = new Uint8Array(n);
  const q = [lv.dock];
  seen[lv.dock] = 1;
  let head = 0;
  while (head < q.length) {
    const i = q[head++];
    const nb = MC.neighbors(lv, i);
    for (let k = 0; k < nb.length; k++) {
      const j = nb[k];
      if (seen[j] || !game.paved[j]) continue;
      if (!MC.entryOK(lv, i, j)) continue;
      seen[j] = 1;
      q.push(j);
    }
  }
  return seen;
}

/**
 * 断言「当前航线」的结构合法性：
 *   path[0] 是码头；path 无重复；相邻格邻接且入口方向合法；
 *   path 与已铺集合一一对应；pos 反查表一致；buried 与 paved 不共存。
 * 这些断言与 core 内部实现无关，是独立校验。
 */
function checkPath(H, game, ctx) {
  const lv = game.lv, n = game.n, d = ctx ? ctx + '：' : '';
  const seen = new Uint8Array(n);
  let pavedCount = 0;

  H.eq(game.path[0], lv.dock, d + 'path[0] 必须是码头');
  H.eq(game.tip(), game.path[game.path.length - 1], d + 'tip 必须是路径末端');
  for (let k = 0; k < game.path.length; k++) {
    const i = game.path[k];
    H.no(seen[i], d + 'path 出现重复格 ' + i);
    seen[i] = 1;
    H.eq(game.paved[i], 1, d + 'path 上的格 ' + i + ' 未铺');
    H.eq(game.pos[i], k, d + 'pos[' + i + '] 与 path 下标不一致');
    if (k > 0) {
      const a = game.path[k - 1];
      H.ok(MC.neighbors(lv, a).indexOf(i) >= 0, d + 'path 第 ' + k + ' 步不邻接');
      H.ok(MC.entryOK(lv, a, i), d + 'path 第 ' + k + ' 步单向入口方向非法');
    }
  }
  for (let i = 0; i < n; i++) {
    if (game.paved[i]) {
      pavedCount++;
      H.ok(seen[i], d + '已铺格 ' + i + ' 不在 path 上');
      H.no(game.buried[i], d + '格 ' + i + ' 同时 buried 与 paved');
    } else {
      H.eq(game.pos[i], -1, d + '未铺格 ' + i + ' 的 pos 应为 -1');
    }
  }
  H.eq(pavedCount, game.path.length, d + 'path 长度 ≠ 已铺格数');

  const reach = reachableFromDock(game);
  let reached = 0;
  for (let i = 0; i < n; i++) if (reach[i]) reached++;
  H.eq(reached, pavedCount, d + '已铺格未全部从码头出发连通（含单向入口规则）');
}

/** 状态快照（用于「非法操作不应改变状态」断言） */
function snapshot(game) {
  return {
    remaining: game.remaining,
    scoredSpent: game.scoredSpent,
    spareLeft: game.spareLeft,
    tickets: game.tickets,
    ticketsUsed: game.ticketsUsed,
    pavedCount: countPaved(game),
    pathLen: game.path.length,
    historyLen: game.history.length,
    totalPlaced: game.totalPlaced,
    collapsed: game.collapsed
  };
}

function expectSameSnapshot(H, before, game, descPrefix) {
  const after = snapshot(game);
  const d = descPrefix ? descPrefix + '：' : '';
  H.eq(after.remaining, before.remaining, d + 'remaining 不应变化');
  H.eq(after.scoredSpent, before.scoredSpent, d + 'scoredSpent 不应变化');
  H.eq(after.spareLeft, before.spareLeft, d + 'spareLeft 不应变化');
  H.eq(after.tickets, before.tickets, d + 'tickets 不应变化');
  H.eq(after.ticketsUsed, before.ticketsUsed, d + 'ticketsUsed 不应变化');
  H.eq(after.pavedCount, before.pavedCount, d + '已铺格数不应变化');
  H.eq(after.pathLen, before.pathLen, d + '路径长度不应变化');
  H.eq(after.historyLen, before.historyLen, d + '撤销栈长度不应变化');
  H.eq(after.totalPlaced, before.totalPlaced, d + 'totalPlaced 不应变化');
  H.eq(after.collapsed, before.collapsed, d + 'collapsed 不应变化');
}

/* =============================================================
 * 影子账本 tracker
 *
 * 独立记录（不读 core 的内部推导，只按规则记账）：
 *   placeCost      累计铺格代价（含后来被截断/撤销/埋掉、没有退款的格子）
 *   placeScored / placeSpare  累计铺格时计入 scoredSpent / spareLeft 的部分
 *   collapseCost   塌方扣费（直接计 scoredSpent 与 remaining，不走备用仓）
 *   scoutCost / scoutScored / scoutSpare  侦察花费
 *   refundScored / refundSpare  累计退款
 *   lossCost       被拆掉/埋掉但没有退款的格子的代价（损失台账）
 *   currentCost    当前仍铺在路上的格子代价和
 *
 * 守恒等式（与任务清单 5 一致）：
 *   remaining == budget + spareTotal
 *                − 累计铺格代价 − 塌方扣费 − 侦察花费 + 已退款
 *   scoredSpent + spareLeft
 *     == spareTotal + 累计铺格代价 − 已退款 + 塌方扣费 + 侦察花费
 *   累计铺格代价 == 当前已铺代价和 + 损失台账 + 已退款
 * ============================================================= */
function makeTracker(game) {
  const lv = game.lv, n = game.n;
  const T = {
    game: game,
    lv: lv,
    n: n,
    cap: lv.budget + game.spareTotal,
    cellPaid: new Int32Array(n),
    cellSpare: new Int32Array(n),
    placeCost: 0,
    placeScored: 0,
    placeSpare: 0,
    collapseCost: 0,
    collapseTriggered: game.collapsed,
    scoutCost: 0,
    scoutScored: 0,
    scoutSpare: 0,
    refundScored: 0,
    refundSpare: 0,
    lossCost: 0,
    currentCost: 0,
    spareLeft: game.spareTotal,
    tickets: game.tickets,
    ticketsUsed: 0,
    stats: { place: 0, truncate: 0, undo: 0, scout: 0, collapse: 0, collapseRemoved: 0 }
  };

  function snap() {
    return {
      paved: Uint8Array.from(game.paved),
      paid: Int16Array.from(game.paid),
      paidSpare: Int16Array.from(game.paidSpare)
    };
  }

  function removedSince(before) {
    const out = [];
    for (let i = 0; i < n; i++) {
      if (before.paved[i] && !game.paved[i]) {
        out.push({ i: i, sc: before.paid[i], sp: before.paidSpare[i] });
      }
    }
    return out;
  }

  function canRefund() { return T.tickets === Infinity || T.tickets > 0; }

  function applyRemoval(removed, refundable) {
    let sc = 0, sp = 0;
    for (let k = 0; k < removed.length; k++) {
      sc += removed[k].sc;
      sp += removed[k].sp;
      T.cellPaid[removed[k].i] = 0;
      T.cellSpare[removed[k].i] = 0;
    }
    T.currentCost -= sc + sp;
    if (refundable) {
      T.refundScored += sc;
      T.refundSpare += sp;
      T.spareLeft += sp;
      if (T.tickets !== Infinity) T.tickets--;
      T.ticketsUsed++;
    } else {
      T.lossCost += sc + sp;
    }
    return { sc: sc, sp: sp };
  }

  /* ---------- 操作（调用前须自行确认返回 true）---------- */

  T.place = function (i) {
    const c = game.costOf(i);
    const before = snap();
    if (!game.place(i)) throw new Error('tracker.place：place 返回 false，i=' + i);
    T.stats.place++;

    const sp = Math.min(T.spareLeft, c);
    const sc = c - sp;
    if (game.paved[i]) {
      if (game.paid[i] !== sc || game.paidSpare[i] !== sp) {
        throw new Error('tracker.place：charge 分配错误，i=' + i +
          ' 期望 paid=' + sc + ' paidSpare=' + sp +
          ' 实际 paid=' + game.paid[i] + ' paidSpare=' + game.paidSpare[i]);
      }
      T.cellPaid[i] = sc;
      T.cellSpare[i] = sp;
    } else {
      // 这一格被同一个 place 触发的塌方埋掉了：doCollapse / cutTo 已把账目清零
      if (game.paid[i] !== 0 || game.paidSpare[i] !== 0) {
        throw new Error('tracker.place：格 ' + i + ' 已被塌方拆除但账目没有清零');
      }
      T.cellPaid[i] = 0;
      T.cellSpare[i] = 0;
    }
    T.spareLeft -= sp;
    T.placeCost += c;
    T.placeScored += sc;
    T.placeSpare += sp;
    T.currentCost += c;

    if (!T.collapseTriggered && game.collapsed) {
      T.collapseTriggered = true;
      if (game.lastEvent !== 'collapse') {
        throw new Error('tracker：触发了未知的塌方分支（lastEvent=' + game.lastEvent + '）');
      }
      const cost = (lv.collapse && lv.collapse.cost) || 0;
      T.collapseCost += cost;
      T.stats.collapse++;
      const removed = removedSince(before);
      // 正在铺的这一格也可能被塌方埋掉（它不在 before 里）
      if (!game.paved[i]) {
        let dup = false;
        for (let k = 0; k < removed.length; k++) if (removed[k].i === i) dup = true;
        if (!dup) removed.push({ i: i, sc: sc, sp: sp });
      }
      for (let k = 0; k < removed.length; k++) {
        T.lossCost += removed[k].sc + removed[k].sp;
        T.currentCost -= removed[k].sc + removed[k].sp;
        T.cellPaid[removed[k].i] = 0;
        T.cellSpare[removed[k].i] = 0;
        T.stats.collapseRemoved++;
      }
      if (game.history.length !== 0) throw new Error('tracker：塌方后 history 没有清空');
    }
    return true;
  };

  T.truncate = function (i) {
    const before = snap();
    if (!game.truncate(i)) throw new Error('tracker.truncate：truncate 返回 false，i=' + i);
    T.stats.truncate++;
    const removed = removedSince(before);
    if (!removed.length) throw new Error('tracker.truncate：成功截断但没有拆掉任何格子');
    applyRemoval(removed, canRefund());
    if (game.history.length !== 0) throw new Error('tracker：截断后 history 没有清空');
    return true;
  };

  T.undo = function () {
    const before = snap();
    const had = game.history.length > 0;
    const ok = game.undo();
    if (!had) {
      if (ok) throw new Error('tracker.undo：撤销栈为空时 undo 返回 true');
      return false;
    }
    if (!ok) throw new Error('tracker.undo：撤销栈非空时 undo 返回 false');
    T.stats.undo++;
    const removed = removedSince(before);
    if (!removed.length) return true; // 空笔画的撤销：只弹栈，不扣券
    applyRemoval(removed, canRefund());
    return true;
  };

  T.scout = function (i) {
    const sp = Math.min(T.spareLeft, 1);
    const ok = game.scout(i);
    if (!ok) return false;
    T.stats.scout++;
    T.spareLeft -= sp;
    T.scoutCost += 1;
    T.scoutScored += 1 - sp;
    T.scoutSpare += sp;
    return true;
  };

  /* ---------- 每步全量对账 ---------- */

  T.check = function (H, ctx) {
    const g = game, d = ctx ? ctx + '：' : '';
    const refundTotal = T.refundScored + T.refundSpare;

    /* --- 五个核心余额 --- */
    H.eq(g.remaining, T.cap - T.placeCost - T.collapseCost - T.scoutCost + refundTotal,
      d + '预算守恒：remaining ≠ budget+spareTotal−累计铺格代价−塌方扣费−侦察花费+已退款');
    H.eq(g.scoredSpent, T.placeScored - T.refundScored + T.collapseCost + T.scoutScored,
      d + 'scoredSpent 与影子账本不一致');
    H.eq(g.spareLeft, g.spareTotal - T.placeSpare + T.refundSpare - T.scoutSpare,
      d + 'spareLeft 与影子账本不一致');
    H.eq(g.tickets, T.tickets, d + '返工券数量与影子账本不一致');
    H.eq(g.ticketsUsed, T.ticketsUsed, d + 'ticketsUsed 与影子账本不一致');
    H.ok(g.spareLeft >= 0 && g.spareLeft <= g.spareTotal, d + 'spareLeft 越界');

    /* --- 台账闭环 --- */
    H.eq(T.placeCost, T.currentCost + T.lossCost + refundTotal,
      d + '累计铺格代价 ≠ 当前已铺代价和 + 损失台账 + 已退款');
    // 计分池恒等式：remaining = budget − scoredSpent + spareLeft
    // （把 scoredSpent 与 spareLeft 两个影子账本绑在一起交叉校验）
    H.eq(g.remaining, T.lv.budget - g.scoredSpent + g.spareLeft,
      d + '计分池守恒：remaining ≠ budget − scoredSpent + spareLeft');
    H.eq(T.cap - g.remaining, T.placeCost + T.collapseCost + T.scoutCost - refundTotal,
      d + '消耗总额与台账不一致');

    /* --- 每格账目 + 已铺代价和 --- */
    let cur = 0, pavedCount = 0;
    for (let i = 0; i < T.n; i++) {
      H.eq(g.paid[i], T.cellPaid[i], d + 'paid[' + i + '] 与影子账本不一致');
      H.eq(g.paidSpare[i], T.cellSpare[i], d + 'paidSpare[' + i + '] 与影子账本不一致');
      H.eq(!!g.paved[i], !!(i === T.lv.dock || (T.cellPaid[i] + T.cellSpare[i]) > 0),
        d + 'paved[' + i + '] 与影子账本不一致');
      if (g.paved[i]) {
        pavedCount++;
        cur += g.paid[i] + g.paidSpare[i];
        if (i !== T.lv.dock) {
          H.eq(g.paid[i] + g.paidSpare[i], g.costOf(i), d + '格 ' + i + ' 的花费 ≠ 该格代价');
        }
        H.no(g.buried[i], d + '格 ' + i + ' 同时 buried 与 paved');
      }
    }
    H.eq(cur, T.currentCost, d + '当前已铺格代价和与影子账本不一致');

    /* --- 路径结构 + 连通性 --- */
    checkPath(H, g, d + '路径');

    /* --- 得分公式 --- */
    let base = 0, shopCount = 0;
    for (let k = 0; k < T.lv.shops.length; k++) {
      const sh = T.lv.shops[k];
      if (g.paved[sh.idx]) { base += sh.w; shopCount++; }
    }
    const expAll = shopCount === T.lv.shops.length ? T.lv.allBonus : 0;
    const expScore = base - 2 * g.scoredSpent + expAll;
    H.eq(g.score(), expScore, d + 'score ≠ 商铺权重和 − 2×scoredSpent + 全连奖励');
    const parts = g.scoreParts();
    H.eq(parts.base, base, d + 'scoreParts.base');
    H.eq(parts.eff, -2 * g.scoredSpent, d + 'scoreParts.eff 必须等于 −2×scoredSpent');
    H.eq(parts.all, expAll, d + 'scoreParts.all');
    H.eq(parts.shops, shopCount, d + 'scoreParts.shops');
    H.eq(parts.totalShops, T.lv.shops.length, d + 'scoreParts.totalShops');

    /* --- 余额为负时不能再铺 --- */
    if (g.remaining < 0) {
      for (let i = 0; i < T.n; i++) {
        H.no(g.canPlace(i), d + 'remaining<0 却还能铺路，i=' + i);
      }
    }
  };

  return T;
}

/* ---------- 读真实关卡数据（可能不存在 / 正在重做）---------- */

function loadLevels() {
  require(path.join(__dirname, '..', 'js', 'levels.js'));
  return MC.LEVELS;
}

module.exports = {
  MC: MC,
  makeDef: makeDef,
  makeLayeredDef: makeLayeredDef,
  newGame: newGame,
  at: at,
  xyzOf: xyzOf,
  countPaved: countPaved,
  currentCost: currentCost,
  reachableFromDock: reachableFromDock,
  checkPath: checkPath,
  snapshot: snapshot,
  expectSameSnapshot: expectSameSnapshot,
  makeTracker: makeTracker,
  loadLevels: loadLevels
};
