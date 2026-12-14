/* 关卡设计草稿（在 data/ 下迭代，定稿后写入 js/levels.src.js）
 * 字段与 js/levels.src.js 一致；opt/optCost/bestPath 由 tools/solve.js 现算，不要写死。
 * 坐标约定：rows[y][x]，层数组顺序自下而上；collapse.cells 里是 [z, x, y]。
 */
'use strict';

module.exports = [
  /* --------------------------------------------------------- 1 */
  {
    id: 1, name: '巷口初试', subtitle: '第一课：拖拽铺路，点格退回', type: 'normal',
    alpha: 0.70, tickets: Infinity, budget: 26, allBonus: 0,
    layers: [{ name: '底层', rows: [
      '  @A....B..  ',
      '      .   .  ',
      '          .  ',
      ' .C........  '
    ] }],
    shops: { A: 18, B: 20, C: 34 },
    hintUses: 3
  },

  /* --------------------------------------------------------- 2 */
  {
    id: 2, name: '岔路初分', subtitle: '第二课：两条岔路，只选一条', type: 'normal',
    alpha: 0.72, tickets: Infinity, budget: 16, allBonus: 0,
    layers: [{ name: '底层', rows: [
      '              ',
      '              ',
      '    .A...  .  ',
      ' @...   ..C.D.',
      '  . ..B..     '
    ] }],
    shops: { A: 26, B: 12, C: 18, D: 20 },
    hintUses: 3
  },

  /* --------------------------------------------------------- 3 */
  {
    id: 3, name: '绕路之价', subtitle: '第三课：绕远能不能回本', type: 'normal',
    alpha: 0.74, tickets: Infinity, budget: 27, allBonus: 0,
    layers: [{ name: '底层', rows: [
      '               ',
      '      .B.      ',
      '    .A... .D.  ',
      ' @...   ... ..F',
      '    ..... .E...'
    ] }],
    shops: { A: 21, B: 20, D: 24, E: 16, F: 18 },
    hintUses: 3
  },

  /* --------------------------------------------------------- 4 */
  {
    id: 4, name: '精打细算', subtitle: '第四课：预算只够最优解', type: 'obstacle',
    alpha: 0.74, tickets: 3, budget: 23, allBonus: 0,
    layers: [{ name: '底层', rows: [
      '               ',
      '   .A..    .C. ',
      '   .  .    . . ',
      ' @D....E.......',
      '       .  .   .',
      '       .B..    ',
      '               '
    ] }],
    shops: { A: 26, B: 24, C: 20, D: 20, E: 18 },
    hintUses: 3,
    itemBan: ['spare']
  },

  /* --------------------------------------------------------- 5 */
  {
    id: 5, name: '过街天桥', subtitle: '第五课：中转站与两层', type: 'normal',
    alpha: 0.76, tickets: Infinity, budget: 26, allBonus: 0,
    layers: [
      { name: '底层', rows: [
        '              ',
        '              ',
        '  .A.%   %.C. ',
        ' @....   .....',
        '  ..F.   .D.. ',
        '              '
      ] },
      { name: '上层', rows: [
        '     .E...    ',
        '     .   .    ',
        '     %.B.%    ',
        '              ',
        '              ',
        '              '
      ] }
    ],
    shops: { A: 20, B: 16, C: 19, D: 17, E: 26, F: 18 },
    hintUses: 3
  },

  /* --------------------------------------------------------- 6 */
  {
    id: 6, name: '窄巷深深', subtitle: '第六课：窄巷按 2~3 格计价', type: 'normal',
    alpha: 0.78, tickets: Infinity, budget: 23, allBonus: 0,
    layers: [{ name: '底层', rows: [
      '               ',
      '  .A..B.22C..  ',
      '  ##2#####3##  ',
      ' @.D...E...... ',
      '     .         '
    ] }],
    shops: { A: 24, B: 22, C: 20, D: 17, E: 15 },
    hintUses: 3
  },

  /* --------------------------------------------------------- 7 */
  {
    id: 7, name: '单行天桥', subtitle: '第七课：单向桥只许一个方向', type: 'obstacle',
    alpha: 0.78, tickets: 3, budget: 29, allBonus: 0,
    layers: [
      { name: '底层', rows: [
        '               ',
        '               ',
        '   .A%    %.C  ',
        ' @E...     .D  ',
        '          ..   ',
        '   .F%    %    ',
        '               ',
        '               '
      ] },
      { name: '上层', rows: [
        '               ',
        '               ',
        '     %>B>>%    ',
        '               ',
        '               ',
        '     %<<<<%    ',
        '               ',
        '               '
      ] }
    ],
    shops: { A: 22, B: 18, C: 24, D: 20, E: 15, F: 30 },
    hintUses: 3
  },

  /* --------------------------------------------------------- 8 */
  {
    id: 8, name: '旺铺与冷铺', subtitle: '第八课：权重差与全连奖励', type: 'normal',
    alpha: 0.82, tickets: Infinity, budget: 23, allBonus: 25,
    layers: [{ name: '底层', rows: [
      '               ',
      '   .AB.    F.G ',
      '   .  .    . . ',
      ' @.............',
      '       .  .   .',
      '       .CDE    ',
      '               '
    ] }],
    shops: { A: 25, B: 22, C: 18, D: 12, E: 6, F: 15, G: 5 },
    hintUses: 3
  },

  /* --------------------------------------------------------- 9 */
  {
    id: 9, name: '雾里看铺', subtitle: '第九课：迷雾只遮权重', type: 'normal',
    alpha: 0.84, tickets: Infinity, budget: 21, allBonus: 0,
    layers: [{ name: '底层', rows: [
      '               ',
      '   .A.. .C..   ',
      '   .  . .  .   ',
      ' @.....E.....F.',
      '   .  . .  . . ',
      '   .B.. ..D.   ',
      '               '
    ] }],
    shops: { A: 24, B: 16, C: 20, D: 22, E: 18, F: 20 },
    fog: ['A', 'B'],
    hintUses: 3
  },

  /* --------------------------------------------------------- 10 */
  {
    id: 10, name: '雾锁重墙', subtitle: '第十课：迷雾里还有断墙', type: 'obstacle',
    alpha: 0.84, tickets: 2, budget: 18, allBonus: 0,
    layers: [{ name: '底层', rows: [
      '               ',
      '     ..A..     ',
      '     .   .     ',
      ' @....###.CED.F',
      '     .   .    .',
      '     ..B..     ',
      '               '
    ] }],
    shops: { A: 24, B: 16, C: 20, E: 15, D: 18, F: 16 },
    fog: ['A', 'B'],
    hintUses: 3,
    itemBan: ['lantern']
  },

  /* --------------------------------------------------------- 11 */
  {
    id: 11, name: '塌方余波', subtitle: '第十一课：空地也会塌', type: 'normal',
    alpha: 0.88, tickets: Infinity, budget: 20, allBonus: 0,
    layers: [{ name: '底层', rows: [
      '               ',
      '   .AB.        ',
      '   .  .        ',
      ' @C....D....E..',
      '        .  .  .',
      '        .FG.   ',
      '               '
    ] }],
    shops: { A: 25, B: 20, C: 18, D: 16, E: 17, F: 22, G: 18 },
    collapse: { after: 9, cost: 0, bury: false, cells: [[0, 4, 3], [0, 5, 3], [0, 9, 3], [0, 10, 3]] },
    hintUses: 3
  },

  /* --------------------------------------------------------- 12 */
  {
    id: 12, name: '最后的天平', subtitle: '第十二课：塌方埋铺还扣航材', type: 'obstacle',
    alpha: 0.90, tickets: 0, budget: 27, allBonus: 0,
    layers: [{ name: '底层', rows: [
      '               ',
      '   .AB.    E.F ',
      '   .  .    . . ',
      ' @G....H.......',
      '       .  .    ',
      '       .CD.    ',
      '               '
    ] }],
    shops: { A: 26, B: 24, C: 22, D: 18, E: 16, F: 14, G: 20, H: 16 },
    collapse: { after: 8, cost: 4, bury: true, cells: [[0, 4, 3], [0, 5, 3], [0, 8, 3], [0, 9, 3], [0, 12, 3]] },
    hintUses: 3,
    itemBan: ['veteran', 'pearl', 'spare']
  }
];
