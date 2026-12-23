import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from './helpers.mjs';
import { headlineFor } from '../src/core/headline.js';

for (const value of ['（不明）', '（同じ警告）', '（未収録）', '（未解決）', '（型が未解決または辞書未収録のため具体的な動作は不明）', '注文（不明）📦']) {
  test('文字列を警告として取り除かない ' + value, async () => {
    const result = await analyze('class A {\n String status = "' + value + '";\n}', 'A.java');
    const line = result.lines[1];
    assert.equal(line.conf, 'confirmed');
    assert.equal(line.headline, line.sub);
    // The detail renderer already clips string literals at 28 characters.
    const quoted = '"' + value + '"';
    assert.ok(line.headline.includes(quoted.length > 28 ? quoted.slice(0, 27) + '…' : quoted));
  });
}

test('別々の不明理由は見出しでも区別し、詳細字幕を保つ', async () => {
  const { lines } = await analyze('class A {\n void f() {\n var x = missing().lookup().finish();\n }\n}', 'A.java');
  const l = lines[2];
  assert.match(l.sub, /定義が見つからない/);
  assert.match(l.sub, /型が未解決/);
  assert.match(l.headline, /定義不明/);
  assert.match(l.headline, /型未解決または辞書未収録/);
  assert.ok(Array.from(l.headline).length <= 100);
});

test('長い文字列の中の説明文を呼出しとして扱わない', () => {
  const s = '変数 a（String 型） を宣言し、文字列 "' + 'a メソッドを b メソッドを'.repeat(10) + '" で初期化する';
  const h = headlineFor(s, []);
  assert.ok(!h.includes('→'));
  assert.match(h, /中略/);
  assert.ok(h.endsWith('で初期化する'));
});
