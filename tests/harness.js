/* =============================================================
 * 极简测试框架（零依赖）
 * 用法：
 *   const H = require('./harness');
 *   H.suite('套件名', function () {
 *     H.test('用例名', function () { H.eq(actual, expected, '说明'); });
 *   });
 * 入口 run.js 里 require 所有测试文件后调用 H.run()。
 *
 * 失败时统一打印「期望 / 实际」，run.js 的退出码由 H.run() 返回。
 * ============================================================= */
'use strict';

const util = require('util');

const suites = [];
let currentSuite = null;

function fmt(v, depth) {
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') return Object.is(v, -0) ? '-0' : String(v);
  if (typeof v === 'boolean' || v == null) return String(v);
  if (typeof v === 'function') return '[function ' + (v.name || 'anonymous') + ']';
  return util.inspect(v, { depth: depth == null ? 4 : depth, breakLength: 140 });
}

function makeAssertionError(message, expected, actual) {
  const e = new Error(message);
  e.isAssertion = true;
  e.expected = expected;
  e.actual = actual;
  return e;
}

const H = {
  /** 定义一个测试套件；回调里用 H.test 注册用例 */
  suite(name, fn) {
    const s = { name: name, tests: [] };
    suites.push(s);
    const prev = currentSuite;
    currentSuite = s;
    try { fn(); } finally { currentSuite = prev; }
  },

  /** 注册一个测试用例（同步执行） */
  test(name, fn) {
    if (!currentSuite) throw new Error('H.test 必须写在 H.suite 回调里');
    currentSuite.tests.push({ name: name, fn: fn });
  },

  /** 严格相等（Object.is） */
  eq(actual, expected, desc) {
    if (!Object.is(actual, expected)) {
      throw makeAssertionError(desc || '值不相等', expected, actual);
    }
  },

  /** 严格不相等 */
  ne(actual, unexpected, desc) {
    if (Object.is(actual, unexpected)) {
      throw makeAssertionError(desc || '值不应相等', '≠ ' + fmt(unexpected), actual);
    }
  },

  /** 期望为真 */
  ok(v, desc) {
    if (!v) throw makeAssertionError(desc || '期望为真', true, v);
  },

  /** 期望为假 */
  no(v, desc) {
    if (v) throw makeAssertionError(desc || '期望为假', false, v);
  },

  /** 结构（深）相等 */
  deep(actual, expected, desc) {
    const a = fmt(actual, 8), b = fmt(expected, 8);
    if (a !== b) throw makeAssertionError(desc || '结构不相等', expected, actual);
  },

  /** 期望 fn 抛异常；re 可选，校验异常信息 */
  throws(fn, re, desc) {
    let thrown = null;
    try { fn(); } catch (e) { thrown = e; }
    if (!thrown) {
      throw makeAssertionError(desc || '期望抛出异常', re ? re.toString() : '任意异常', '未抛出异常');
    }
    if (re && !re.test(String(thrown && thrown.message))) {
      throw makeAssertionError(
        (desc ? desc + '：' : '') + '异常信息不匹配',
        '匹配 ' + re.toString(),
        String(thrown && thrown.message)
      );
    }
    return thrown;
  },

  /** 执行全部用例并打印报告，返回进程退出码 */
  run() {
    let pass = 0, fail = 0;
    const failures = [];
    const startedAt = Date.now();

    console.log('========== 巷陌航线 · 规则引擎测试 ==========');
    for (const s of suites) {
      console.log('\n▌ ' + s.name);
      for (const t of s.tests) {
        try {
          t.fn();
          pass++;
          console.log('  ✓ ' + t.name);
        } catch (err) {
          fail++;
          failures.push({ suite: s.name, test: t.name, err: err });
          console.log('  ✗ ' + t.name);
        }
      }
    }

    if (failures.length) {
      console.log('\n========== 失败详情（' + failures.length + '）==========');
      for (const f of failures) {
        console.log('\n✗ [' + f.suite + '] ' + f.test);
        const e = f.err;
        if (e && e.isAssertion) {
          console.log('  期望: ' + fmt(e.expected));
          console.log('  实际: ' + fmt(e.actual));
          if (e.message) console.log('  说明: ' + e.message);
        } else {
          console.log('  异常: ' + (e && e.message ? e.message : String(e)));
          const stack = String((e && e.stack) || '').split('\n').slice(1, 6).join('\n');
          if (stack) console.log(stack);
        }
      }
    }

    console.log('\n========== 汇总 ==========');
    console.log('用例 ' + (pass + fail) + '，通过 ' + pass + '，失败 ' + fail +
      '，套件 ' + suites.length + '，耗时 ' + (Date.now() - startedAt) + 'ms');
    if (fail > 0) console.log('结论：存在失败用例（退出码 1）');
    else console.log('结论：全部通过（退出码 0）');
    return fail === 0 ? 0 : 1;
  }
};

module.exports = H;
