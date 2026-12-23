// 構文木を使う統合テスト（Java / JavaScript / Python）。行対応（T03）と確度（T05）を中心に確認する。
// ここのサンプルは実装用の最小限であり、未使用評価データではない。
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from './helpers.mjs';

const JAVA = [
  'import java.util.ArrayList;',
  'import java.util.List;',
  '',
  'public class Cart {',
  '    private List<String> items = new ArrayList<>();',
  '',
  '    // 商品を追加する',
  '    public void add(String name) {',
  '        if (name == null || name.isEmpty()) {',
  '            return;',
  '        }',
  '        items.add(name);',
  '    }',
  '',
  '    public void reset(Object other) {',
  '        items.clear();',
  '        other.clear();',
  '    }',
  '',
  '    public static void main(String[] args) {',
  '        Cart cart = new Cart();',
  '        cart.add("apple");',
  '        for (int i = 0; i < 3; i++) {',
  '            System.out.println(i);',
  '        }',
  '    }',
  '}',
].join('\n');

function aligned(r, src) {
  const lines = src.replace(/\n$/, '').split('\n');
  assert.equal(r.lines.length, lines.length);
  r.lines.forEach((l, i) => {
    assert.equal(l.n, i + 1);
    assert.equal(l.text, lines[i]);
    assert.equal(typeof l.sub, 'string');
    if (lines[i].trim()) assert.ok(l.sub.length > 0, `L${i + 1} に字幕がない`);
  });
}

test('Java: 行対応と、型が解決できる場合／できない場合の区別', async () => {
  const r = await analyze(JAVA, 'Cart.java');
  assert.equal(r.lang, 'java');
  aligned(r, JAVA);
  const L = (n) => r.lines[n - 1];
  assert.equal(L(16).conf, 'confirmed');
  assert.match(L(16).sub, /items の要素をすべて削除する/);
  assert.equal(L(17).conf, 'unknown');
  assert.match(L(17).sub, /不明/);
  assert.doesNotMatch(L(17).sub, /削除/);
  assert.equal(L(7).kind, 'comment');
  assert.equal(L(3).kind, 'blank');
  assert.match(L(9).sub, /もし/);
  assert.match(L(22).sub, /add/);
  assert.equal(L(22).conf, 'confirmed');
  assert.match(L(24).sub, /標準出力/);
  assert.ok(L(16).ev.length > 0);
});

test('Java: 概要（構造・呼び出し・未解決）', async () => {
  const r = await analyze(JAVA, 'Cart.java');
  const names = r.overview.structure.map((d) => `${d.kind}:${d.name}`);
  for (const want of ['class:Cart', 'method:add', 'method:reset', 'method:main']) assert.ok(names.includes(want), want);
  assert.ok(r.overview.calls.some((c) => c.to === 'Cart.add'));
  assert.ok(r.overview.unresolved.some((u) => /other/.test(u.name)));
  assert.equal(r.overview.imports.length, 2);
  assert.ok(r.stats.confirmed > 0 && r.stats.unknown > 0);
});

test('JavaScript: 宣言・組み込み・未定義関数', async () => {
  const src = [
    'const xs = [1, 2];',
    'xs.push(3);',
    'function greet(name) {',
    "  return 'hi ' + name;",
    '}',
    "console.log(greet('a'));",
    'foo(1);',
    'data.clear();',
  ].join('\n');
  const r = await analyze(src, 'a.js');
  assert.equal(r.lang, 'javascript');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(1).sub, /定数/);
  assert.equal(L(2).conf, 'confirmed');
  assert.match(L(2).sub, /末尾に 3 を追加する/);
  assert.match(L(3).sub, /関数 greet の定義/);
  assert.match(L(4).sub, /返/);
  assert.match(L(6).sub, /コンソールに出力/);
  assert.equal(L(7).conf, 'unknown');
  assert.match(L(7).sub, /不明/);
  assert.equal(L(8).conf, 'unknown');
  assert.ok(r.overview.calls.some((c) => c.to === 'greet'));
});

test('JavaScript: 組み込み名が再定義されていれば確定しない', async () => {
  const r = await analyze('const console = makeLogger();\nconsole.log(1);', 'a.js');
  assert.notEqual(r.lines[1].conf, 'confirmed');
});

test('Python: import 済みモジュール・リスト・制御構造', async () => {
  const src = [
    'import math',
    '',
    'def area(r):',
    '    return math.sqrt(r)',
    '',
    'items = []',
    'items.append(1)',
    'for x in items:',
    '    print(len(items))',
    'thing.clear()',
    "if __name__ == '__main__':",
    '    area(2)',
  ].join('\n');
  const r = await analyze(src, 'a.py');
  assert.equal(r.lang, 'python');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(1).sub, /import/);
  assert.match(L(3).sub, /関数 area の定義/);
  assert.match(L(4).sub, /平方根/);
  assert.equal(L(7).conf, 'confirmed');
  assert.match(L(7).sub, /末尾に 1 を追加する/);
  assert.match(L(8).sub, /繰り返/);
  assert.equal(L(10).conf, 'unknown');
  assert.match(L(11).sub, /直接実行/);
  assert.equal(L(12).conf, 'confirmed');
});

test('構文エラー: 例外を出さず、範囲を示し、行対応を保つ', async () => {
  const src = 'const a = ;\nlet b = 1;\nfunction (\nb += 2;';
  const r = await analyze(src, 'broken.js');
  aligned(r, src);
  assert.ok(r.errors.length > 0);
  assert.ok(r.warnings.some((w) => /構文エラー/.test(w)));
});

test('手動指定と自動判定（拡張子なし）', async () => {
  const py = 'def f(a):\n    return a\n';
  const auto = await analyze(py, '');
  assert.equal(auto.lang, 'python');
  const manual = await analyze(py, '', 'javascript');
  assert.equal(manual.lang, 'javascript');
  assert.equal(manual.detection.method, '手動指定');
  assert.equal(manual.lines.length, 2);
});

test('悪意ある入力は文字として扱うだけ（実行・例外なし）', async () => {
  const src = '<img src=x onerror=alert(1)>\n<script>globalThis.__pwned = 1</script>';
  for (const lang of ['', 'javascript', 'python', 'java', 'html']) {
    const r = await analyze(src, '', lang);
    assert.equal(r.lines.length, 2);
    assert.equal(r.lines[0].text, '<img src=x onerror=alert(1)>');
  }
  assert.equal(globalThis.__pwned, undefined);
});

test('TypeScript は近似である旨を必ず警告する', async () => {
  const r = await analyze('const n: number = 1;\n', 'a.ts');
  assert.equal(r.lang, 'typescript');
  assert.ok(r.warnings.some((w) => /近似/.test(w)));
  assert.equal(r.lines.length, 1);
});

// ---- v4 回帰: スコープと再束縛による偽の「確定」束縛を出さない ----

test('回帰 JS: 内側の同名関数は内側の定義に結び付ける（外側の定義を主張しない）', async () => {
  const src = [
    'function repeat() { return 1; }',
    'function outer() {',
    '  function repeat() { return 2; }',
    '  return repeat();',
    '}',
    'repeat();',
  ].join('\n');
  const r = await analyze(src, 'a.js');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.doesNotMatch(L(4).sub, /L1 で定義/);
  assert.match(L(4).sub, /L3 で定義/);
  assert.equal(L(4).conf, 'confirmed');
  assert.match(L(6).sub, /L1 で定義/);
  assert.equal(L(6).conf, 'confirmed');
  assert.ok(!r.overview.calls.some((c) => c.defLine === 1 && c.lines.includes(4)), 'L4 が L1 に結び付いている');
  assert.ok(r.overview.calls.some((c) => c.defLine === 3 && c.lines.includes(4)));
  assert.ok(r.overview.calls.some((c) => c.defLine === 1 && c.lines.includes(6)));
  assert.equal(L(4).refs.repeat, 3);
  assert.equal(L(6).refs.repeat, 1);
});

test('回帰 Python: 再代入された名前の呼び出しで古い定義を主張しない', async () => {
  const src = ['def f():', '    return 1', 'f = None', 'f()'].join('\n');
  const r = await analyze(src, 'a.py');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.notEqual(L(4).conf, 'confirmed');
  assert.doesNotMatch(L(4).sub, /L1 で定義/);
  assert.ok(!r.overview.calls.some((c) => c.defLine === 1));
  assert.ok(r.overview.unresolved.some((u) => u.name === 'f'));
  assert.ok(!(L(4).refs && L(4).refs.f));
  assert.ok(L(4).amb.includes('f'));
});

test('回帰 JS: 引数による隠蔽・再代入・ブロックスコープ', async () => {
  const src = [
    'function f() { return 1; }',
    'function g(f) { return f(); }',
    'let h = function () { return 1; };',
    'h = null;',
    'h();',
    'function a() { return 1; }',
    '{',
    '  const a = () => 2;',
    '  a();',
    '}',
    'a();',
    'f();',
  ].join('\n');
  const r = await analyze(src, 'a.js');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.notEqual(L(2).conf, 'confirmed');
  assert.doesNotMatch(L(2).sub, /関数 f（L1 で定義）/);
  assert.notEqual(L(5).conf, 'confirmed');
  assert.doesNotMatch(L(5).sub, /L3 で定義/);
  assert.match(L(9).sub, /L8 で定義/);
  assert.match(L(11).sub, /L6 で定義/);
  assert.equal(L(11).conf, 'confirmed');
  assert.match(L(12).sub, /L1 で定義/);
  assert.equal(L(12).conf, 'confirmed');
});

test('回帰 Python: 入れ子の関数・同じスコープの重複定義・import による隠蔽', async () => {
  const src = [
    'def f():',
    '    return 1',
    'def g():',
    '    def f():',
    '        return 2',
    '    return f()',
    'f()',
    'def k():',
    '    return 1',
    'def k():',
    '    return 2',
    'k()',
    'from mod import m',
    'def m():',
    '    return 0',
    'm()',
  ].join('\n');
  const r = await analyze(src, 'a.py');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(6).sub, /L4 で定義/);
  assert.doesNotMatch(L(6).sub, /L1 で定義/);
  assert.match(L(7).sub, /L1 で定義/);
  assert.equal(L(7).conf, 'confirmed');
  assert.notEqual(L(12).conf, 'confirmed');
  assert.doesNotMatch(L(12).sub, /で定義）/);
  assert.notEqual(L(16).conf, 'confirmed');
});

test('回帰 Java: レシーバなしの呼び出しは自クラスの定義だけを確定にする', async () => {
  const src = [
    'class A {',
    '    void run() { }',
    '}',
    'class B {',
    '    void go() {',
    '        run();',
    '        stop();',
    '    }',
    '    void stop() { }',
    '}',
  ].join('\n');
  const r = await analyze(src, 'B.java');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.notEqual(L(6).conf, 'confirmed');
  assert.doesNotMatch(L(6).sub, /L2 で定義/);
  assert.equal(L(7).conf, 'confirmed');
  assert.match(L(7).sub, /L9 で定義/);
  assert.ok(!r.overview.calls.some((c) => c.defLine === 2));
});

// ---- v6 回帰（Issue #3）: 無名コールバック・変数へ直接代入される関数値・名前付き宣言を区別する ----

test('回帰 Java (Issue #3): 引数の無名ラムダに、結果を受け取る変数の名前を付けない', async () => {
  const src = [
    'import java.util.List;',
    'class Demo {',
    '  void run() {',
    '    var active = List.of(1).stream().map(',
    '      n -> {',
    '        return helper(n);',
    '      }',
    '    ).toList();',
    '    Runnable task = () -> {',
    '      helper(2);',
    '    };',
    '    task.run();',
    '  }',
    '  int helper(int n) {',
    '    return n + 1;',
    '  }',
    '}',
  ].join('\n');
  const r = await analyze(src, 'Demo.java');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  // L4: active は変数。L5: map に渡す無名ラムダ（active という名前の関数ではない）。
  assert.match(L(4).sub, /変数 active/);
  assert.match(L(5).sub, /無名関数/);
  assert.match(L(5).sub, /map/);
  assert.doesNotMatch(L(5).sub, /active/);
  assert.doesNotMatch(L(5).sub, /関数（メソッド）/);
  assert.ok(!L(5).ev.some((e) => /active の定義/.test(e)));
  // 定義索引: active は関数として載らない。名前付きメソッドは載る。
  assert.ok(!r.defs.some((d) => d.name === 'active'));
  assert.ok(r.defs.some((d) => d.name === 'helper' && d.kind === 'method' && d.line === 14));
  // ラムダ内の呼び出しは「無名関数（L5）」からの呼び出しとして記録する。
  assert.equal(L(6).conf, 'confirmed');
  assert.match(L(6).sub, /L14 で定義/);
  assert.ok(r.overview.calls.some((c) => c.from === '無名関数（L5）' && c.to === 'Demo.helper' && c.lines.includes(6)));
  assert.ok(!r.overview.calls.some((c) => /^active/.test(c.from)));
  // 変数へ直接代入されたラムダは、代入された関数値として区別する。
  assert.match(L(9).sub, /変数 task/);
  assert.match(L(9).sub, /無名関数/);
  const task = r.defs.find((d) => d.name === 'task');
  assert.ok(task && task.assigned === true && task.line === 9);
  assert.ok(r.overview.calls.some((c) => /^task（L9/.test(c.from) && c.to === 'Demo.helper' && c.lines.includes(10)));
  // 関数型インターフェース経由の呼び出しは断定しない。
  assert.notEqual(L(12).conf, 'confirmed');
});

test('回帰 JS (Issue #3): コールバック・直接代入・名前付き宣言の区別と呼び出し関係', async () => {
  const src = [
    'const xs = [1, 2];',
    'const doubled = xs.map((n) => {',
    '  return named(n) * 2;',
    '});',
    'const picked = xs.filter(',
    '  function (n) {',
    '    return n > 1;',
    '  }',
    ');',
    'const direct = (n) => {',
    '  return n + 1;',
    '};',
    'function named(n) {',
    '  return direct(n);',
    '}',
    'named(1);',
  ].join('\n');
  const r = await analyze(src, 'a.js');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  // 同じ行のコールバック: doubled は定数であり、関数の定義ではない。
  assert.match(L(2).sub, /定数/);
  assert.match(L(2).sub, /無名関数/);
  assert.doesNotMatch(L(2).sub, /doubled の定義/);
  // 複数行にまたがるコールバック: 無名関数として filter への引数であることを示す。
  assert.match(L(6).sub, /無名関数/);
  assert.match(L(6).sub, /filter/);
  assert.doesNotMatch(L(6).sub, /picked/);
  // 定義索引
  assert.ok(!r.defs.some((d) => d.name === 'doubled' || d.name === 'picked'));
  const direct = r.defs.find((d) => d.name === 'direct');
  assert.ok(direct && direct.assigned === true && direct.line === 10);
  const named = r.defs.find((d) => d.name === 'named');
  assert.ok(named && !named.assigned && named.line === 13);
  // 呼び出し関係: コールバック内の呼び出し元は変数名ではなく無名関数。
  assert.ok(r.overview.calls.some((c) => c.from === '無名関数（L2）' && c.defLine === 13 && c.lines.includes(3)));
  assert.ok(!r.overview.calls.some((c) => /^(doubled|picked)/.test(c.from)));
  // 直接代入された関数値への呼び出しは、再束縛がないので定義行に結び付く。
  assert.match(L(14).sub, /L10 で定義/);
  assert.equal(L(14).conf, 'confirmed');
  assert.equal(L(14).refs.direct, 10);
  assert.ok(r.overview.calls.some((c) => c.from === 'named' && c.defLine === 10 && c.lines.includes(14)));
  assert.match(L(16).sub, /関数 named（L13 で定義）/);
});

test('回帰 Python (Issue #3): 入れ子の def と、変数に代入した lambda の区別', async () => {
  const src = [
    'def outer(xs):',
    '    def cb(x):',
    '        return x + 1',
    '    key = lambda v: v',
    '    a = cb(xs)',
    '    b = key(xs)',
    '    return a',
    'total = outer([1])',
  ].join('\n');
  const r = await analyze(src, 'a.py');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(2).sub, /関数 cb の定義/);
  assert.match(L(4).sub, /無名関数/);
  assert.doesNotMatch(L(4).sub, /関数 key の定義/);
  assert.ok(r.defs.some((d) => d.name === 'cb' && d.line === 2));
  assert.ok(!r.defs.some((d) => d.name === 'key'));
  // 入れ子の名前付き関数は確定で解決する。
  assert.equal(L(5).conf, 'confirmed');
  assert.match(L(5).sub, /L2 で定義/);
  assert.equal(L(5).refs.cb, 2);
  assert.ok(r.overview.calls.some((c) => c.from === 'outer' && c.defLine === 2 && c.lines.includes(5)));
  // lambda を入れた変数の呼び出しは、定義を断定しない。
  assert.notEqual(L(6).conf, 'confirmed');
  assert.doesNotMatch(L(6).sub, /で定義）/);
  assert.ok(!r.overview.calls.some((c) => c.lines.includes(6) && c.defLine));
  assert.match(L(8).sub, /L1 で定義/);
});
