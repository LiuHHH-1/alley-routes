# 巷陌航线 · 规则引擎测试（tests/）

针对 `js/core.js`（单航线新规则）的纯逻辑测试，零依赖，只用 Node 内置模块 +
自研断言（`tests/harness.js`）。产品代码只读：本目录不修改 `js/`、`css/`、
`index.html`、`tools/`。

## 怎么跑

```bat
cd /d "E:\Study\数据结构与算法\课设\巷陌航线"
"C:\Users\asus\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" tests/run.js
```

- 全部用例通过 → 退出码 **0**
- 有任何失败 → 退出码 **1**，并逐个打印失败用例的「期望 / 实际」
- node 在 PATH 里时，直接 `node tests/run.js` 也可以

## 目录

| 文件 | 内容 |
| --- | --- |
| `run.js` | 入口，按顺序 require 所有测试文件后 `H.run()` |
| `harness.js` | 极简测试框架（suite/test/eq/deep/throws，失败汇总） |
| `fixtures.js` | 造关卡 / 造 Game / 独立路径校验 / **预算影子账本 makeTracker** |
| `test_parse.js` | 1. 关卡解析 |
| `test_place.js` | 2. 铺路合法性（只能接末端 / 重复 / 墙 / 预算） |
| `test_oneway.js` | 2b. 单向格四方向 |
| `test_portal.js` | 2c. 中转站成对连通 |
| `test_truncate.js` | 3. 截断 truncate |
| `test_undo.js` | 4. 撤销与返工券 |
| `test_budget.js` | 5. 预算守恒 / 备用仓 / charge |
| `test_score.js` | 6. 计分（手算对账） |
| `test_stars.js` | 7. 星级阈值边界 |
| `test_fog.js` | 8. 迷雾与侦察 |
| `test_collapse.js` | 9. 塌方 |
| `test_random_stress.js` | 10. 随机压测（20 种子 × 2000 步） |
| `test_levels_integration.js` | 11. 真实关卡 bestPath 集成（容错） |

## 新规则（与 `js/core.js` 对照）

- 从码头出发只能铺**一条不重复占格**的路径，且**只能从末端续接**：
  `canPlace(i)` 只对 tip 的邻格返回 true，并校验单向格入口方向与预算。
- `truncate(i)`：保留 i，拆掉它后面的所有格子。有返工券时退还这些格子的航材并
  扣 1 张；无券时只拆格、不退款（钱作为损失永久留在 `scoredSpent` 里）。
  码头恒为路径第 0 格，`truncate(码头)` 保留码头、拆掉其后全部。
- `undo()`：以「一笔」为单位（`beginStroke` … `endStroke`；未开笔画时每次
  `place` 自成一笔）。退款/扣券规则同 truncate。空笔画不进入撤销栈，
  空栈 `undo()` 返回 false，不扣券、不改余额。
- 计分：`score = 沿路商铺权重和 − 2 × scoredSpent + allBonus`（可为负数）。
- `charge(c)`：先扣 `spareLeft`（备用仓），再扣 `scoredSpent`；`place` 与
  `scout` 共用。
- 塌方：埋到路径上的格子 → 从该格截断（该格被埋、不退款）；`bury:false`
  时已铺的格子跳过不埋。`collapse.cost` 直接扣 `remaining` 与 `scoredSpent`
  （不走备用仓）。

## 覆盖清单（对应任务清单 1~11）

1. **解析**：`' '`/`'~'`/`'.'`/`'#'`/`'@'`/`'%'`/`'2'`/`'3'`/`'^>v<'`/`A-Z`
   的地块类型、代价、单向方向、商铺权重/坐标；行宽不一致按最长行补 VOID；
   缺码头 / 多码头 / 商铺缺权重 / 多层行数不一致 / 未知字符 / 迷雾商铺不存在
   都抛错；缺省字段（tickets=∞、allBonus=0、hintUses=2、type/subtitle/tip）；
   多层 `idx / zOf / yOf / xOf / cellIdx` 换算；Game 不污染关卡原始地形。
2. **铺路**：只能接末端（非末端邻格 / 斜角拒绝）；重复格；墙 / VOID / 越界；
   预算不足；窄巷代价 2/3；失败操作全状态不变。
3. **单向格**：`^` 从南、`>` 从西、`v` 从北、`<` 从东进入合法，其余方向拒绝；
   `entryOK` + `canPlace/place` 双重验证；入口在地图外永远不可铺；
   铺好后可作为出口向任意方向续铺。
4. **中转站**：相邻两层同 `(x,y)` 都是 `%` 才连通；任一侧不是 `%` 不连通；
   L=3 隔一层不能穿层（逐层可穿）；跨层后从码头可达；同坐标不同 `(x,y)` 不连通。
5. **截断**：保留目标格、拆其后全部；有券退款 + 扣 1 张；无券不退款、
   不记 `ticketsUsed`、损失永久留在 `scoredSpent`；券用完后仍可截断但不退款；
   备用仓各回各账；前缀不受影响；截断清空撤销栈；无效截断不改状态。
6. **撤销**：按笔画为单位；常规关（∞券）退款；券用完 / 一开始无券去格不退；
   备用仓按格退还；空笔画不扣券；撤销后 path/tip/pos 正确、重铺账目正确。
7. **预算守恒**：见下节的不变量；`charge(c)` 分配；航材耗尽不能铺；
   塌方扣费不走备用仓；`remaining` 可为负且此时任何格不可铺。
8. **计分**：4 个逐格手算例子（含负数、窄巷代价、全连奖励）+ `scoreParts`
   分项对账；全连奖励差一家不给；`eff` 必须等于 `−2×scoredSpent`（不存在
   「预算余量奖励」）；截断/撤销后的分数回退；塌方扣费造成大负数。
9. **星级**：`pass/two/three = round((alpha−0.2/0.1/0)×opt)`；三组 alpha/opt
   验证「恰好等于达标、差 1 不达标」与四舍五入（含 .5 进位）。
10. **迷雾**：未揭示 `weightOf=−1`、普通格 0；`scout` 扣 1 航材并揭示；
    重复侦察 / 非迷雾格 / 航材不足返回 false 且状态不变；`autoReveal` 按商铺
    顺序揭示指定数量；`revealAll` 开局揭示 3 家；迷雾只遮显示权重，
    不遮计分、不阻止铺路。
11. **塌方**：`after` 达到才触发且只触发一次；埋路径格即截断；撤销不能恢复
    地形；被埋格永久不可铺；扣费永久（撤销/截断都退不回）；`bury:false`
    跳过已铺格；缺省 `bury:true` 对照；`collapse.cells` 是 `[z,x,y]`
    （用 x≠y 的坐标验证不写反）；多格塌方；恰好埋末端；塌方发生在笔画中间
    （丢弃塌方前笔画，之后仍可撤销）；`cost:0` 只标记不影响账目。
12. **随机压测**：见下节。
13. **真实关卡集成**：读 `js/levels.js` 每关 `bestPath` 真铺一遍，断言路径合法、
    得分与公式一致、`scoredSpent == optCost`（+ 塌方扣费）、得分 == `opt`、
    三星、商铺集合 == `bestShops`。数据/文件不可用时打印提示并跳过（容错），
    但至少要有 1 关完成完整对账。

## 预算影子账本（清单 5，最关键）

`fixtures.makeTracker(game)` 独立记录（只按规则记账，不用 core 的内部推导）：

| 字段 | 含义 |
| --- | --- |
| `placeCost` / `placeScored` / `placeSpare` | 累计铺格代价 / 其中计入 scoredSpent 的部分 / 来自备用仓的部分 |
| `collapseCost` | 塌方扣费（直接进 scoredSpent 与 remaining） |
| `scoutCost` / `scoutScored` / `scoutSpare` | 侦察花费及其分配 |
| `refundScored` / `refundSpare` | 累计退款 |
| `lossCost` | 被拆掉 / 埋掉但没有退款的格子代价（损失台账） |
| `currentCost` | 当前仍铺在路上的格子代价和（不含码头，码头从未被 charge） |

每次操作后 `tracker.check(H, ctx)` 断言：

```
remaining == budget + spareTotal − placeCost − collapseCost − scoutCost
             + (refundScored + refundSpare)          ← 任务清单 5 的守恒式

placeCost == currentCost + lossCost + refundScored + refundSpare   ← 台账闭环

remaining == budget − scoredSpent + spareLeft       ← 计分池恒等式
```

并逐格校验 `paid` / `paidSpare` / `paved` 与影子账本一致、`scoredSpent` /
`spareLeft` / `tickets` / `ticketsUsed` 一致、`spareLeft ∈ [0, spareTotal]`、
路径无重复且每步邻接 + 单向入口合法、所有已铺格从码头连通（独立 BFS）、
`score` 与独立手算公式一致、`remaining<0` 时任何格都 `canPlace=false`、
同一格不会既 `buried` 又 `paved`。

> 注意「已铺格代价和」在守恒式里按**累计铺格代价**口径（含后来被拆掉且没有
> 退款/被塌方埋掉的格子）；若按「当前已铺代价和」口径，无券截断会让等式失效。
> 等价地：`remaining = budget + spareTotal − 当前已铺代价和 − 损失台账 −
> 塌方扣费 − 侦察花费`。

## 随机压测设计（清单 10）

- 关卡：2 层 × 6×5，含墙 `#`、窄巷 `2/3`、单向 `>`/`v`、中转站 `%`、5 家商铺、
  迷雾商铺 `B/D`；塌方种子 `after:12, cost:6, cells` 含铺格 / 空地 / 中转站。
- 20 个固定种子 × 2000 步；种子决定预算、返工券（∞ 或 6）、是否带备用仓
  （3 点）、是否配置塌方（每 4 个种子一个）。
- 随机动作：单独铺、笔画内连铺、截断（随机路径下标）、撤销、侦察、以及约 6%
  的「非法操作探测」（随机选格；`canPlace/canTruncate` 均为假时，`place/
  truncate` 必须返回 false 且逐格状态完全不变）。卡死时自动重开。
- **每一步之后**跑一遍 `tracker.check`（上文全部不变量）。
- 种子结束还断言覆盖度：铺 ≥100、截断 ≥10、撤销 ≥10；塌方种子必须真的触发过；
  迷雾关必须真的侦察过——防止随机退化成空转。
- 失败信息带 `[seed N 第 K 步 操作]`，可直接复现。

## 真实关卡集成（清单 11）与当前数据状态

`js/levels.js` 由 `tools/build_levels.js` 生成、关卡设计师可能正在重做，因此用例
容错：`require` 失败 / 没有 `MC.LEVELS` 时打印提示并跳过；某关数据不自洽时打印
警告并跳过该关（不计失败），但要求至少 1 关完成完整对账。

当前数据（生成于 2026-12-14）实测 11/12 关通过；**第 12 关《最后的天平》的
`bestPath` 走不完**：`collapse = {after:10, cost:4}` 的扣费会扣 `remaining`
（`js/core.js:397`），而 `budget = 25`、`bestPath` 22 步共 22 航材，
22 + 4 = 26 > 25，最后一步 `remaining = 0` 无法铺（`js/core.js:245`）。
已按「数据待更新」容错跳过，并单独上报给 lead；修复方向是关卡数据
（提高 budget 或调整 collapse.cost / 重算 opt / bestPath），不是 core 逻辑。

## 设计取舍（按现行 core.js 行为锁定，不是缺陷）

- **塌方扣费直接扣 `scoredSpent` 与 `remaining`，不走备用仓**（`js/core.js:396-399`）。
  压测与单测都按此语义断言。
- **截断 / 塌方后撤销栈清空**（`history=[]`），旧笔画不再可逆。
- **无券截断/撤销不退款**：格子被拆，但已花的钱继续留在 `scoredSpent` 里
  作为效率惩罚（新计分公式下表现为持续扣分）。
- **空笔画不会进入撤销栈**：`beginStroke`/`endStroke` 之间没有格子时，
  栈不变，`undo()` 返回 false、不扣券（新 API 下「弹掉一条全被拆光的笔画」
  已不可达，因为截断/塌方会直接清空历史）。
- **塌方发生在笔画中间**：丢弃塌方前的笔画记录，塌方之后继续铺的格子进入
  新笔画、仍可撤销（`test_collapse.js` 锁定）。
- **`scout` 只遮显示权重**：计分用真实权重，迷雾不阻止铺路。
