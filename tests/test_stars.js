/* =============================================================
 * 清单 7：星级阈值
 *   pass  = round((alpha − 0.20) × opt)
 *   two   = round((alpha − 0.10) × opt)
 *   three = round(alpha × opt)
 *   边界语义：恰好等于阈值算达标，差 1 不达标。
 * ============================================================= */
'use strict';

const H = require('./harness');
const F = require('./fixtures');

function G(o) {
  return F.newGame(F.makeDef(['@.'], o));
}

H.suite('9. 星级阈值边界', function () {

  H.test('thresholds 计算：alpha=0.8, opt=100 → 60 / 70 / 80', function () {
    const g = G({ alpha: 0.8, opt: 100 });
    H.deep(g.thresholds(), { pass: 60, two: 70, three: 80 }, '三档阈值');
  });

  H.test('边界：恰好等于达标，差 1 不达标（0.8 / 100）', function () {
    const g = G({ alpha: 0.8, opt: 100 });
    H.eq(g.stars(80), 3, '80 → 三星');
    H.eq(g.stars(79), 2, '79 → 二星');
    H.eq(g.stars(70), 2, '70 → 二星');
    H.eq(g.stars(69), 1, '69 → 一星');
    H.eq(g.stars(60), 1, '60 → 一星');
    H.eq(g.stars(59), 0, '59 → 零星');
    H.eq(g.stars(0), 0, '0 → 零星');
    H.eq(g.stars(-25), 0, '负分 → 零星');
  });

  H.test('边界：奇数阈值四舍五入（alpha=0.74, opt=68 → 37 / 44 / 50）', function () {
    const g = G({ alpha: 0.74, opt: 68 });
    // round(0.54*68)=37  round(0.64*68)=44  round(0.74*68)=50
    H.deep(g.thresholds(), { pass: 37, two: 44, three: 50 }, '三档阈值');
    H.eq(g.stars(50), 3, '50 → 三星');
    H.eq(g.stars(49), 2, '49 → 二星');
    H.eq(g.stars(44), 2, '44 → 二星');
    H.eq(g.stars(43), 1, '43 → 一星');
    H.eq(g.stars(37), 1, '37 → 一星');
    H.eq(g.stars(36), 0, '36 → 零星');
  });

  H.test('边界：round 进位（alpha=0.9, opt=25 → 18 / 20 / 23）', function () {
    const g = G({ alpha: 0.9, opt: 25 });
    // round(0.7*25)=18（17.5 进位）  round(0.8*25)=20  round(0.9*25)=23（22.5 进位）
    H.deep(g.thresholds(), { pass: 18, two: 20, three: 23 }, '三档阈值');
    H.eq(g.stars(23), 3, '23 → 三星');
    H.eq(g.stars(22), 2, '22 → 二星');
    H.eq(g.stars(20), 2, '20 → 二星');
    H.eq(g.stars(19), 1, '19 → 一星');
    H.eq(g.stars(18), 1, '18 → 一星');
    H.eq(g.stars(17), 0, '17 → 零星');
  });

  H.test('alpha=1：满分 opt 才是三星', function () {
    const g = G({ alpha: 1, opt: 42 });
    H.deep(g.thresholds(), { pass: 34, two: 38, three: 42 }, '阈值');
    H.eq(g.stars(42), 3, '42 → 三星');
    H.eq(g.stars(41), 2, '41 → 二星');
    H.eq(g.stars(38), 2, '38 → 二星');
    H.eq(g.stars(37), 1, '37 → 一星');
    H.eq(g.stars(34), 1, '34 → 一星');
    H.eq(g.stars(33), 0, '33 → 零星');
  });

  H.test('星级与实际对局一致：达到 opt 即三星', function () {
    const def = F.makeDef(['@A'], {
      shops: { A: 5 }, alpha: 0.7, opt: 0, budget: 10
    });
    const g = new F.MC.Game(F.MC.parseLevel(def), {});
    H.ok(g.place(F.at(g.lv, 0, 0, 1)), '铺 A');
    // alpha=0.7, opt=0 → 三档阈值都是 0；得分 3 → 三星
    H.eq(g.score(), 3, '得分 3');
    H.eq(g.stars(g.score()), 3, '三星');
  });
});
