import test from 'node:test';
import assert from 'node:assert/strict';
import { headlineFor, addHeadlines } from '../src/core/headline.js';
import { analyze } from './helpers.mjs';

const UNKNOWN = '（型が未解決または辞書未収録のため具体的な動作は不明）';
const SAME = '（同じ警告）';
const CHAIN = '変数 result（型は右辺から決まる） を宣言し、List の of メソッドを引数 a、b で呼び出した結果' + UNKNOWN +
  ' の stream メソッドを呼び出した結果' + SAME + ' の filter メソッドを引数 x で呼び出した結果' + SAME +
  ' の toList メソッドを呼び出した結果' + SAME + ' で初期化する';
const ITEM = 'Order の新しいインスタンス（引数: 1、2）';
const LIST = '変数 orders（List<Order> 型） を宣言し、' + Array(6).fill(ITEM).join('、') + ' を要素とする変更不可のリスト で初期化する';

function count(s, p) {
  return s.split(p).length - 1;
}
function len(s) {
  return Array.from(s).length;
}

test('不明な連鎖: 100 文字以内、但し書きは 1 回、メソッド名と操作を残す', () => {
  const h = headlineFor(CHAIN);
  assert.ok(len(h) <= 100, String(len(h)));
  assert.equal(count(h, UNKNOWN), 1);
  assert.equal(count(h, SAME), 0);
  assert.ok(h.includes('List.of → stream → filter → toList'));
  assert.ok(h.includes('で初期化する'));
  assert.ok(h.startsWith('変数 result（型は右辺から決まる） を宣言し、'));
});

test('長いリスト初期化: 種類と操作を残し、個数は数えない', () => {
  const h = headlineFor(LIST);
  assert.ok(len(h) <= 100);
  assert.ok(h.includes('詳細欄の要素を持つ変更不可のリスト で初期化する'));
  assert.ok(h.startsWith('変数 orders（List<Order> 型） を宣言し、'));
  assert.ok(!h.includes('新しいインスタンス'));
  assert.ok(!h.includes('個'));
});

test('短い確定文はそのまま', () => {
  const s = '変数 x（int 型） を宣言し、1 で初期化する';
  assert.equal(headlineFor(s), s);
  assert.equal(headlineFor(''), '');
});

test('長い宣言の最終手段: 中略を明示し、初期化の述語を落とさない', () => {
  const s = '変数 x（int 型） を宣言し、' + 'a + '.repeat(60) + 'b で初期化する';
  const h = headlineFor(s);
  assert.ok(len(h) <= 100);
  assert.ok(h.includes('中略'));
  assert.ok(h.endsWith('で初期化する'));
  assert.ok(h.startsWith('変数 x（int 型） を宣言し、'));
  const u = headlineFor(s + UNKNOWN + SAME);
  assert.ok(len(u) <= 100);
  assert.equal(count(u, UNKNOWN), 1);
  assert.equal(count(u, SAME), 0);
  assert.ok(u.includes('で初期化する'));
});

test('空白のない長文も 100 文字以内で中略を明示する', () => {
  const s = 'あ'.repeat(50) + '、' + 'い'.repeat(100);
  const h = headlineFor(s);
  assert.ok(len(h) <= 100);
  assert.ok(h.includes('中略'));
});

test('addHeadlines は headline 以外を変更しない', () => {
  const lines = [
    { n: 1, text: 'var result = ...;', sub: CHAIN, conf: 'unknown', kind: 'code', ev: ['e'], defs: ['result'], refs: ['List'] },
    { n: 2, text: '', sub: '', conf: '', kind: 'blank' },
    { n: 3, text: 'List<Order> orders = ...;', sub: LIST, conf: 'confirmed', kind: 'code' },
  ];
  const before = JSON.parse(JSON.stringify(lines));
  addHeadlines(lines);
  assert.deepEqual(lines.map(({ headline, ...rest }) => rest), before);
  assert.equal(typeof lines[0].headline, 'string');
  assert.ok(!('headline' in lines[1]));
});

test('解析結果: Java は headline 付き（100 文字以内）、他言語は headline なし', async () => {
  const src = [
    'import java.util.List;',
    'class A {',
    '  void f(Repo repo) {',
    '    var result = repo.load().stream().filter(x -> x != null).toList();',
    '    List<Integer> xs = List.of(1, 2, 3);',
    '    List<Order> orders = List.of(new Order(1, 2), new Order(3, 4), new Order(5, 6), new Order(7, 8), new Order(9, 10), new Order(11, 12));',
    '  }',
    '}',
    '',
  ].join('\n');
  const r = await analyze(src, 'A.java');
  assert.equal(r.lang, 'java');
  let seen = 0;
  for (const l of r.lines) {
    if (typeof l.sub !== 'string' || !l.sub.trim()) continue;
    seen++;
    assert.equal(l.headline, headlineFor(l.sub), 'L' + l.n);
    assert.ok(len(l.headline) > 0 && len(l.headline) <= 100, 'L' + l.n + ' len ' + len(l.headline));
    assert.ok(count(l.headline, UNKNOWN) <= 1, 'L' + l.n);
    assert.ok(count(l.headline, SAME) <= 1, 'L' + l.n);
    if (/で初期化する。?$/.test(l.sub.replace(/（[^（）]*）$/, ''))) assert.ok(l.headline.includes('初期化する'), 'L' + l.n);
  }
  assert.ok(seen > 0);
  const py = await analyze('x = 1\nprint(x)\n', 'a.py');
  for (const l of py.lines) assert.ok(!('headline' in l), 'python L' + l.n);
});
