/* =============================================================
 * 清单 5：预算守恒 / 备用仓 / charge
 *   - charge(c)：先扣 spareLeft（备用仓），再扣 scoredSpent
 *   - remaining == budget + spareTotal − 累计铺格代价 − 塌方扣费
 *                  − 侦察花费 + 已退款
 *   - scoredSpent / spareLeft / 每格 paid / paidSpare / 返工券 与影子账本一致
 *   - 航材耗尽不能铺；塌方扣费不走备用仓
 * 使用 fixtures.makeTracker 逐步对账（随机压测也会复用同一套不变量）。
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');

function G(rows, o, opts) { return F.newGame(F.makeDef(rows, o), opts); }

H.suite('7. 预算守恒 / 备用仓 / charge', function () {

  H.test('初始账目：remaining = budget + spareTotal，spareLeft 满仓，scoredSpent=0', function () {
    const g0 = G(['@..'], { budget: 7 });
    H.eq(g0.spareTotal, 0, '无备用仓时 spareTotal=0');
    H.eq(g0.remaining, 7, 'remaining = budget');
    H.eq(g0.scoredSpent, 0, 'scoredSpent=0');

    const g = G(['@..'], { budget: 7 }, { spare: true });
    H.eq(g.spareTotal, 3, '备用仓 3');
    H.eq(g.spareLeft, 3, '满仓');
    H.eq(g.remaining, 10, '总航材 10');
    H.eq(g.scoredSpent, 0, 'scoredSpent=0');
  });

  H.test('ticketsBonus：在关卡券数上追加', function () {
    const g = G(['@..'], { budget: 7, tickets: 3 }, { ticketsBonus: 2 });
    H.eq(g.tickets, 5, '3 + 2 = 5');
    H.eq(g.ticketsUsed, 0, 'ticketsUsed=0');
    // 无限券关加 bonus 仍是无限
    const gi = G(['@..'], { budget: 7, tickets: Infinity }, { ticketsBonus: 2 });
    H.eq(gi.tickets, Infinity, '无限券 + bonus 仍无限');
  });

  H.test('charge(c)：先扣备用仓，再扣 scoredSpent', function () {
    const g = G(['@....'], { budget: 10 }, { spare: true });
    H.eq(g.spareLeft, 3, '备用仓 3');
    H.eq(g.remaining, 13, '总航材 13');

    H.eq(g.charge(2), 2, 'charge(2)：备用仓出 2');
    H.eq(g.spareLeft, 1, '备用仓剩 1');
    H.eq(g.scoredSpent, 0, 'scoredSpent 仍 0');
    H.eq(g.remaining, 11, 'remaining=11');

    H.eq(g.charge(2), 1, 'charge(2)：备用仓出 1，预算出 1');
    H.eq(g.spareLeft, 0, '备用仓用完');
    H.eq(g.scoredSpent, 1, 'scoredSpent=1');
    H.eq(g.remaining, 9, 'remaining=9');

    H.eq(g.charge(5), 0, 'charge(5)：全走预算');
    H.eq(g.scoredSpent, 6, 'scoredSpent=6');
    H.eq(g.remaining, 4, 'remaining=4');

    H.eq(g.charge(0), 0, 'charge(0)=0');
    H.eq(g.remaining, 4, 'charge(0) 不扣');
  });

  H.test('place 与 scout 共用 charge：侦察也先花备用仓', function () {
    const g = G(['@AB'], { shops: { A: 10, B: 20 }, fog: ['A'], budget: 5 }, { spare: true });
    const lv = g.lv;
    H.eq(g.remaining, 8, 'budget5 + 备用仓3');
    H.ok(g.scout(F.at(lv, 0, 0, 1)), '侦察 A');
    H.eq(g.spareLeft, 2, '侦察先扣备用仓');
    H.eq(g.scoredSpent, 0, '侦察不动 scoredSpent');
    H.eq(g.remaining, 7, 'remaining-1');
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 A');
    H.eq(g.spareLeft, 1, '铺路继续用备用仓');
    H.eq(g.remaining, 6, 'remaining-1');
  });

  H.test('航材耗尽不能铺', function () {
    const g = G(['@..'], { budget: 1 });
    H.ok(g.place(F.at(g.lv, 0, 0, 1)), '铺代价 1');
    H.eq(g.remaining, 0, 'remaining=0');
    H.no(g.canPlace(F.at(g.lv, 0, 0, 2)), '不能再铺');
    const before = F.snapshot(g);
    H.no(g.place(F.at(g.lv, 0, 0, 2)), 'place=false');
    F.expectSameSnapshot(H, before, g, '航材耗尽');
  });

  H.test('预算守恒手算序列（铺 / 截断 / 侦察 / 撤销，含备用仓与券）', function () {
    const def = F.makeDef(['@2.3A.'], { budget: 10, tickets: 2, shops: { A: 5 }, fog: ['A'] });
    const g = new F.MC.Game(F.MC.parseLevel(def), { spare: true });
    const lv = g.lv;
    const T = F.makeTracker(g);
    const x1 = F.at(lv, 0, 0, 1);   // 2
    const x2 = F.at(lv, 0, 0, 2);   // .
    const x3 = F.at(lv, 0, 0, 3);   // 3
    const xA = F.at(lv, 0, 0, 4);   // A(5)
    const dock = F.at(lv, 0, 0, 0);

    T.check(H, '初始');
    H.eq(g.remaining, 13, '总航材 13');

    T.place(x1); T.check(H, '铺 x1(代价2，全备用仓)');
    H.eq(g.remaining, 11, 'remaining 11');
    H.eq(g.spareLeft, 1, '备用仓 1');
    H.eq(g.scoredSpent, 0, 'scoredSpent 0');

    T.place(x2); T.check(H, '铺 x2(代价1，用备用仓)');
    H.eq(g.remaining, 10, 'remaining 10');
    H.eq(g.spareLeft, 0, '备用仓 0');

    T.place(x3); T.check(H, '铺 x3(代价3，走预算)');
    H.eq(g.remaining, 7, 'remaining 7');
    H.eq(g.scoredSpent, 3, 'scoredSpent 3');

    T.scout(xA); T.check(H, '侦察 A（扣 1 预算）');
    H.eq(g.remaining, 6, 'remaining 6');
    H.eq(g.scoredSpent, 4, 'scoredSpent 4（铺 3 + 侦察 1）');

    T.place(xA); T.check(H, '铺 A');
    H.eq(g.remaining, 5, 'remaining 5');
    H.eq(g.scoredSpent, 5, 'scoredSpent 5');

    T.truncate(x2); T.check(H, '截断到 x2（退 x3+xA 的 4）');
    H.eq(g.remaining, 9, 'remaining 9');
    H.eq(g.scoredSpent, 1, 'scoredSpent 1（只剩侦察的 1）');
    H.eq(g.tickets, 1, '券剩 1');

    T.place(x3); T.check(H, '重铺 x3(3)');
    H.eq(g.remaining, 6, 'remaining 6');
    H.eq(g.scoredSpent, 4, 'scoredSpent 4');

    T.undo(); T.check(H, '撤销 x3（退 3，券用完）');
    H.eq(g.remaining, 9, 'remaining 9');
    H.eq(g.scoredSpent, 1, 'scoredSpent 1');
    H.eq(g.tickets, 0, '券 0');
    H.eq(g.ticketsUsed, 2, 'ticketsUsed 2');

    T.truncate(dock); T.check(H, '无券截断到码头（拆掉 x1/x2，不退款）');
    H.eq(g.pathLen(), 1, '只剩码头');
    H.eq(g.remaining, 9, '无券不退款');
    H.eq(T.currentCost, 0, '当前已铺代价和 0');
    H.eq(T.lossCost, 3, '损失台账 = 无券截断拆掉的 x1+x2 的 3');
    H.eq(T.refundScored + T.refundSpare, 7, '累计退款 = 截断 4 + 撤销 3');
    H.eq(T.placeCost, 10, '累计铺格代价 = 2+1+3+1+3 = 10');
    H.eq(g.remaining, g.lv.budget - g.scoredSpent + g.spareLeft,
      '计分池恒等式：remaining = budget − scoredSpent + spareLeft');
  });

  H.test('无券截断：预算守恒（累计铺格代价口径）', function () {
    const g = G(['@...'], { budget: 10, tickets: 0 });
    const lv = g.lv;
    const T = F.makeTracker(g);
    T.place(F.at(lv, 0, 0, 1)); T.check(H, '铺 x1');
    T.place(F.at(lv, 0, 0, 2)); T.check(H, '铺 x2');
    H.eq(g.remaining, 8, 'remaining 8');
    T.truncate(F.at(lv, 0, 0, 0)); T.check(H, '无券截断到码头');
    H.eq(g.remaining, 8, 'remaining 不变（钱已花掉，没有退款）');
    H.eq(T.placeCost, 2, '累计铺格代价仍是 2');
    H.eq(T.lossCost, 2, '损失台账 2');
    H.eq(T.currentCost, 0, '当前已铺代价和 0');
  });

  H.test('塌方扣费计入台账且不走备用仓', function () {
    const def = F.makeDef(['@...'], {
      budget: 10, collapse: { after: 2, cost: 4, cells: [] }
    });
    const g = new F.MC.Game(F.MC.parseLevel(def), { spare: true });
    const lv = g.lv;
    const T = F.makeTracker(g);
    H.eq(g.remaining, 13, '总航材 13');
    T.place(F.at(lv, 0, 0, 1)); T.check(H, '铺 x1');
    T.place(F.at(lv, 0, 0, 2)); T.check(H, '第 2 格触发塌方扣费 4');
    H.ok(g.collapsed, '塌方已触发');
    H.eq(g.spareLeft, 1, '备用仓不受塌方扣费影响（仍剩 1）');
    H.eq(g.scoredSpent, 4, '塌方扣费 4 全进 scoredSpent');
    H.eq(g.remaining, 7, 'remaining = 13-2-4');
    H.eq(T.collapseCost, 4, '影子账本塌方扣费 4');
  });

  H.test('侦察花费计入台账', function () {
    const g = G(['@AB'], { shops: { A: 10, B: 20 }, fog: ['A'], budget: 5 });
    const lv = g.lv;
    const T = F.makeTracker(g);
    H.eq(g.remaining, 5, 'remaining 5');
    T.scout(F.at(lv, 0, 0, 1));
    T.check(H, '侦察 A');
    H.eq(T.scoutCost, 1, '侦察花费 1');
    H.eq(g.remaining, 4, 'remaining 4');
    H.eq(g.scoredSpent, 1, 'scoredSpent 1');
  });

  H.test('塌方把 remaining 打到负数后，任何格都不能再铺', function () {
    const def = F.makeDef(['@...'], {
      budget: 2, collapse: { after: 1, cost: 5, cells: [] }
    });
    const g = new F.MC.Game(F.MC.parseLevel(def), {});
    const lv = g.lv;
    H.ok(g.place(F.at(lv, 0, 0, 1)), '铺 1 格触发塌方');
    H.eq(g.remaining, 2 - 1 - 5, 'remaining=-4');
    H.eq(g.scoredSpent, 6, 'scoredSpent=6');
    for (let i = 0; i < g.n; i++) H.no(g.canPlace(i), 'remaining<0 时格 ' + i + ' 不可铺');
  });

  H.test('随机小序列逐步对账（tracker 全量不变量）', function () {
    // 固定种子的小规模随机，确保每一步 remaining/spent/spare/paid 全部自洽
    const def = F.makeDef(['@2..3', '...A.'], {
      budget: 12, tickets: 2, shops: { A: 9 }, fog: ['A']
    });
    let a = 12345 >>> 0;
    function rnd() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const g = new F.MC.Game(F.MC.parseLevel(def), { spare: true });
    const T = F.makeTracker(g);
    for (let step = 0; step < 300; step++) {
      const r = rnd();
      if (r < 0.6) {
        const cand = [];
        for (let i = 0; i < g.n; i++) if (g.canPlace(i)) cand.push(i);
        if (cand.length) T.place(cand[Math.floor(rnd() * cand.length)]);
      } else if (r < 0.75) {
        const cand = [];
        for (let i = 0; i < g.n; i++) if (g.canTruncate(i)) cand.push(i);
        if (cand.length) T.truncate(cand[Math.floor(rnd() * cand.length)]);
      } else if (r < 0.9) {
        if (g.history.length) T.undo();
      } else {
        const cand = [];
        for (let i = 0; i < g.n; i++) if (g.lv.hidden[i] && !g.revealed[i]) cand.push(i);
        if (cand.length) T.scout(cand[Math.floor(rnd() * cand.length)]);
      }
      T.check(H, '第 ' + (step + 1) + ' 步');
    }
  });
});
