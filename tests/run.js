/* =============================================================
 * 巷陌航线 · 规则引擎自动化测试入口（新规则：单条航线）
 *
 * 运行：
 *   node tests/run.js
 *
 * 全部用例通过 → 退出码 0
 * 有失败用例   → 退出码 1，并打印每个失败用例的「期望 / 实际」
 *
 * 只在 tests/ 下写文件，不修改产品代码（js/、css/、index.html、tools/）。
 * ============================================================= */
'use strict';

const H = require('./harness');

require('./test_parse');              // 1. 解析
require('./test_place');              // 2. 铺路（只能接末端 / 重复 / 墙 / 预算）
require('./test_oneway');             // 2b. 单向格四方向
require('./test_portal');             // 2c. 中转站成对连通
require('./test_truncate');           // 3. 截断
require('./test_undo');               // 4. 撤销与返工券
require('./test_budget');             // 5. 预算守恒 / 影子账本
require('./test_score');              // 6. 计分
require('./test_stars');              // 7. 星级阈值
require('./test_fog');                // 8. 迷雾与侦察
require('./test_collapse');           // 9. 塌方
require('./test_random_stress');      // 10. 随机压测
require('./test_levels_integration'); // 11. 真实关卡集成（容错）

process.exit(H.run());
