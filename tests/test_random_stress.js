/* =============================================================
 * 清单 10：随机压测（20 个种子 × 2000 步）
 *
 * 随机玩家在 2 层 × 6×5 地图（含墙 / 窄巷 / 单向 / 中转站 / 商铺 / 迷雾）
 * 上随机「铺路 / 截断 / 撤销 / 侦察 / 非法操作探测」，每一步之后断言：
 *   1. 航线无重复、首格是码头、相邻步邻接且单向入口合法、全部从码头连通；
 *   2. remaining == budget + spareTotal − 累计铺格代价 − 塌方扣费
 *                  − 侦察花费 + 已退款；
 *   3. scoredSpent / spareLeft / 每格 paid / paidSpare / 返工券 /
 *      ticketsUsed 与影子账本（fixtures.makeTracker）一致；
 *   4. score 与独立手算的公式一致；
 *   5. remaining<0 时任何格都不能铺；buried 与 paved 不共存；
 *   6. 全程不抛异常（走到这里由测试框架兜底）。
 *
 * 另外校验覆盖度：铺 ≥100、截断 ≥10、撤销 ≥10；配了塌方的种子真的触发过；
 * 配了迷雾的种子真的侦察过。避免随机退化成空转。
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');
const MC = F.MC;

const STEPS = 2000;
const SEEDS = 20;

/* 2 层 6×5 地图：墙 / 窄巷 / 单向 / 中转站 / 商铺 */
const ROWS0 = [
  '@..A..',
  '.##.>.',
  '..2..B',
  '...%..',
  '....3.'
];
const ROWS1 = [
  '..C...',
  '...#.v',
  '.D...2',
  '...%..',
  '..E...'
];
const SHOPS = { A: 15, B: 20, C: 10, D: 25, E: 30 };
const ALL_BONUS = 12;
const FOG = ['B', 'D'];

/** 可复现的伪随机数（固定种子） */
function rngFactory(seed) {
  let a = (seed * 2654435761 + 0x9E3779B9) >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildDef(seed) {
  const hasCollapse = seed % 4 === 0;
  return {
    id: 1000 + seed,
    name: '随机压测 ' + seed,
    type: 'normal',
    alpha: 1,
    tickets: seed % 2 === 0 ? Infinity : 6,
    budget: hasCollapse ? 120 : 40 + (seed % 4) * 20,
    allBonus: ALL_BONUS,
    layers: [
      { name: '地面', rows: ROWS0.slice() },
      { name: '上层', rows: ROWS1.slice() }
    ],
    shops: Object.assign({}, SHOPS),
    fog: FOG.slice(),
    collapse: hasCollapse
      ? { after: 12, cost: 6, cells: [[0, 0, 1], [1, 3, 3], [0, 2, 2]] }
      : null
  };
}

function runSeed(seed) {
  const def = buildDef(seed);
  const rnd = rngFactory(seed + 101);
  const withSpare = seed % 5 === 0;
  const N = MC.parseLevel(def).n;

  let game = null;
  let T = null;
  let strokeLeft = 0;
  let step = 0;
  let opName = '';
  let collapseSeen = false;
  const stats = { place: 0, truncate: 0, undo: 0, scout: 0, probe: 0, reset: 0, collapse: 0 };

  function ctx(msg) {
    return '[seed ' + seed + ' 第 ' + step + ' 步 ' + opName + '] ' + msg;
  }

  function reset() {
    game = new MC.Game(MC.parseLevel(def), withSpare ? { spare: true } : {});
    T = F.makeTracker(game);
    strokeLeft = 0;
    collapseSeen = false;
    stats.reset++;
  }
  reset();

  /* ---------- 原子操作 ---------- */

  function legalPlaces() {
    const out = [];
    for (let i = 0; i < N; i++) if (game.canPlace(i)) out.push(i);
    return out;
  }

  function tryPlace() {
    const cand = legalPlaces();
    if (!cand.length) return false;
    const i = cand[Math.floor(rnd() * cand.length)];
    opName = 'place(' + i + ')';
    T.place(i);
    stats.place++;
    return true;
  }

  function tryTruncate() {
    const cand = [];
    for (let i = 0; i < N; i++) if (game.canTruncate(i)) cand.push(i);
    if (!cand.length) return false;
    const i = cand[Math.floor(rnd() * cand.length)];
    opName = 'truncate(' + i + ')';
    T.truncate(i);
    stats.truncate++;
    return true;
  }

  function tryUndo() {
    if (!game.history.length) return false;
    opName = 'undo';
    T.undo();
    stats.undo++;
    return true;
  }

  function tryScout() {
    const cand = [];
    for (let i = 0; i < N; i++) if (game.lv.hidden[i] && !game.revealed[i]) cand.push(i);
    if (!cand.length || game.remaining < 1) return false;
    const i = cand[Math.floor(rnd() * cand.length)];
    opName = 'scout(' + i + ')';
    if (!T.scout(i)) return false;
    stats.scout++;
    return true;
  }

  function tryProbe() {
    const i = Math.floor(rnd() * N);
    opName = 'probe(' + i + ')';
    stats.probe++;
    if (game.canPlace(i)) { T.place(i); stats.place++; return true; }
    if (game.canTruncate(i)) { T.truncate(i); stats.truncate++; return true; }

    const before = F.snapshot(game);
    const paved0 = Uint8Array.from(game.paved);
    const paid0 = Int16Array.from(game.paid);
    const spare0 = Int16Array.from(game.paidSpare);
    const buried0 = Uint8Array.from(game.buried);

    H.no(game.place(i), ctx('canPlace=false 却 place 成功'));
    H.no(game.truncate(i), ctx('canTruncate=false 却 truncate 成功'));
    F.expectSameSnapshot(H, before, game, ctx('非法操作后状态'));
    for (let k = 0; k < N; k++) {
      H.eq(game.paved[k], paved0[k], ctx('非法操作改变了 paved[' + k + ']'));
      H.eq(game.paid[k], paid0[k], ctx('非法操作改变了 paid[' + k + ']'));
      H.eq(game.paidSpare[k], spare0[k], ctx('非法操作改变了 paidSpare[' + k + ']'));
      H.eq(game.buried[k], buried0[k], ctx('非法操作改变了 buried[' + k + ']'));
    }
    return true;
  }

  /* ---------- 主循环 ---------- */

  for (step = 1; step <= STEPS; step++) {
    let did = false;

    if (strokeLeft > 0) {
      strokeLeft--;
      const ok = tryPlace();
      did = true;
      if (!ok || strokeLeft === 0) {
        game.endStroke();
        strokeLeft = 0;
      }
    } else {
      const r = rnd();
      if (r < 0.08) {
        game.beginStroke();
        strokeLeft = 1 + Math.floor(rnd() * 3);
        opName = 'beginStroke(' + strokeLeft + '格)';
        did = true;
      } else if (r < 0.52) {
        did = tryPlace();
      } else if (r < 0.70) {
        did = tryTruncate();
      } else if (r < 0.88) {
        did = tryUndo();
      } else if (r < 0.94) {
        did = tryScout();
      } else {
        did = tryProbe();
      }
      if (!did) {
        did = tryUndo() || tryTruncate() || tryPlace() || tryScout();
      }
    }

    if (!did) {
      opName = 'reset';
      reset();
    }

    if (game.collapsed && !collapseSeen) { stats.collapse++; collapseSeen = true; }
    T.check(H, ctx('全量对账'));
  }

  if (strokeLeft > 0) game.endStroke();

  /* ---------- 覆盖度断言：防止随机退化成空转 ---------- */

  H.ok(stats.place >= 100, ctx('铺路次数太少，覆盖不足：' + stats.place));
  H.ok(stats.truncate >= 10, ctx('截断次数太少，覆盖不足：' + stats.truncate));
  H.ok(stats.undo >= 10, ctx('撤销次数太少，覆盖不足：' + stats.undo));
  if (def.collapse) {
    H.ok(stats.collapse >= 1, ctx('配了塌方却没有触发过'));
  } else {
    H.eq(stats.collapse, 0, ctx('没有塌方配置却触发了塌方'));
  }
  H.ok(stats.scout >= 2, ctx('迷雾关侦察次数太少：' + stats.scout));
}

H.suite('12. 随机压测（' + SEEDS + ' 个种子 × ' + STEPS + ' 步）', function () {
  for (let seed = 0; seed < SEEDS; seed++) {
    (function (s) {
      H.test('seed ' + s + '：随机 铺/截断/撤销/侦察/非法探测 ' + STEPS + ' 步', function () {
        try {
          runSeed(s);
        } catch (e) {
          e.message = '[seed ' + s + '] ' + (e && e.message ? e.message : String(e));
          throw e;
        }
      });
    })(seed);
  }
});
