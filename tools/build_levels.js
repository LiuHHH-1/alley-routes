/* =============================================================
 * 巷陌航线 —— 关卡构建脚本 build_levels.js
 *
 * 读 js/levels.src.js（人工设计的关卡）→ 逐关求解 → 校验 →
 * 把 opt / optCost / bestPath 算好写死进 js/levels.js。
 *
 * 游戏运行时只读 levels.js，不跑求解器。
 *
 * 用法：node tools/build_levels.js
 * ============================================================= */
'use strict';

const fs = require('fs');
const path = require('path');
const MC = require(path.join(__dirname, '..', 'js', 'core.js'));
const { solve, validate } = require(path.join(__dirname, 'solve.js'));

const ROOT = path.join(__dirname, '..');
const SRC = process.argv[2]
  ? path.resolve(process.cwd(), process.argv[2])
  : path.join(ROOT, 'js', 'levels.src.js');
const OUT = path.join(ROOT, 'js', 'levels.js');

function main() {
  if (!fs.existsSync(SRC)) {
    console.error('找不到 js/levels.src.js，先设计关卡');
    process.exit(2);
  }
  delete require.cache[require.resolve(SRC)];
  const defs = require(SRC);
  if (!Array.isArray(defs) || !defs.length) {
    console.error('levels.src.js 必须 module.exports 一个数组');
    process.exit(2);
  }

  const out = [];
  let bad = 0;
  const rows = [];

  console.log('关  名称          类型      商铺  Opt  最优格  预算  三星  通关  用时');
  console.log('--  ------------  --------  ----  ---  ------  ----  ----  ----  ----');

  for (const def of defs) {
    let lv;
    try {
      lv = MC.parseLevel(def);
    } catch (e) {
      console.error('  ✗ 第 ' + def.id + ' 关解析失败：' + e.message);
      bad++;
      continue;
    }

    const t0 = Date.now();
    let res;
    try {
      res = solve(lv);
    } catch (e) {
      console.error('  ✗ 第 ' + def.id + ' 关求解失败：' + e.message);
      bad++;
      continue;
    }
    const ms = Date.now() - t0;

    const v = validate(lv, res);
    if (v.issues.length) {
      bad++;
      v.issues.forEach(s => console.error('  ⚠ 第 ' + def.id + ' 关：' + s));
    }

    const baked = Object.assign({}, def, {
      opt: res.opt,
      optCost: res.optCost,
      bestPath: res.bestPath,
      bestShops: res.bestShops
    });
    out.push(baked);

    rows.push([
      String(def.id).padStart(2),
      String(def.name || '').padEnd(12),
      (def.type === 'obstacle' ? '障碍关' : '常规关').padEnd(8),
      String(lv.shops.length).padStart(4),
      String(res.opt).padStart(4),
      String(res.optCost).padStart(6),
      String(lv.budget).padStart(5),
      String(v.t.three).padStart(5),
      String(v.t.pass).padStart(5),
      String(ms).padStart(4) + 'ms'
    ].join('  '));
  }

  console.log(rows.join('\n'));

  if (bad) {
    console.error('\n有 ' + bad + ' 处问题，先修好再生成。');
    process.exit(1);
  }

  const header = [
    '/* =============================================================',
    ' * 巷陌航线 —— 关卡数据（由 tools/build_levels.js 自动生成，别手改）',
    ' * 生成时间：' + new Date().toISOString(),
    ' * 共 ' + out.length + ' 关。opt 是离线求解器算出的理论最高分。',
    ' * ============================================================= */'
  ].join('\n');

  const body =
    '(function (root) {\n' +
    '  var MC = root.MC || (root.MC = {});\n' +
    '  MC.LEVELS = [\n' +
    out.map(d => '    ' + JSON.stringify(d)).join(',\n') +
    '\n  ];\n' +
    '})(typeof globalThis !== "undefined" ? globalThis : this);\n';

  fs.writeFileSync(OUT, header + '\n' + body, 'utf8');
  console.log('\n✓ 已写入 js/levels.js（' + out.length + ' 关，' +
    (fs.statSync(OUT).size / 1024).toFixed(1) + ' KB）');
}

main();
