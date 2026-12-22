// 構文解析器を使わない単体テスト（言語判定・識別子・辞書・簡易解析・入力検証・プロジェクト検索）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguage, langFromPath } from '../src/core/detect.js';
import { splitIdentifier, explainIdentifier, searchWords } from '../src/core/identifiers.js';
import { lookupApi, searchApi, fill, apiCount, candidatesByName } from '../src/core/dict-api.js';
import { analyzeSimple } from '../src/core/simple.js';
import { validateText, analyzeText, InputError } from '../src/core/analyze.js';
import { createProject, indexProject, resolveImport, searchProject, crossLinks, listFiles } from '../src/core/project.js';
import { LIMITS } from '../src/core/limits.js';

test('言語判定: 拡張子を優先する', () => {
  assert.equal(langFromPath('a/b/Main.java'), 'java');
  assert.equal(detectLanguage('x.py', '').lang, 'python');
  assert.equal(detectLanguage('x.py', '').confidence, 'high');
  assert.equal(detectLanguage('x.tsx', '').lang, 'typescript');
});

test('言語判定: 特徴量で Java / Python / JavaScript を判定する', () => {
  assert.equal(detectLanguage('', 'public class A {\n  public static void main(String[] args) { System.out.println(1); }\n}').lang, 'java');
  assert.equal(detectLanguage('', 'import os\n\ndef main():\n    print(os.getcwd())\n').lang, 'python');
  assert.equal(detectLanguage('', 'const a = 1;\nconsole.log(a === 1);\n').lang, 'javascript');
});

test('言語判定: 手掛かりがなければ断定しない', () => {
  const d = detectLanguage('', 'hello world');
  assert.equal(d.lang, null);
  assert.equal(d.confidence, 'none');
});

test('識別子: 分割と推測', () => {
  assert.deepEqual(splitIdentifier('getUserName'), ['get', 'user', 'name']);
  assert.deepEqual(splitIdentifier('max_retry_count'), ['max', 'retry', 'count']);
  assert.deepEqual(splitIdentifier('HTTPServer'), ['http', 'server']);
  const g = explainIdentifier('userCnt');
  assert.equal(g.certainty, 'guess');
  assert.equal(g.known, true);
  assert.match(g.reading, /count/);
  assert.equal(explainIdentifier('zzqq').known, false);
  assert.ok(searchWords('cnt').length > 0);
});

test('API 辞書: 型つきで引け、名前だけでは候補にとどまる', () => {
  const e = lookupApi('java', 'List', 'clear');
  assert.ok(e);
  assert.equal(fill(e.desc, 'items', []), 'items の要素をすべて削除する');
  assert.equal(lookupApi('java', '', 'clear'), null);
  assert.ok(candidatesByName('java', 'clear').length >= 2);
  assert.ok(searchApi('push', 'javascript').length > 0);
  const c = apiCount();
  assert.ok(c.java > 50 && c.javascript > 50 && c.python > 50);
});

test('簡易解析: SQL/HTML/CSS は行対応を保ち、確定を出さない', () => {
  for (const [lang, src] of [
    ['sql', 'SELECT name\nFROM users\nWHERE age > 20;\n\n-- c'],
    ['html', '<!DOCTYPE html>\n<div class="a">\n</div>\n<script>alert(1)</script>'],
    ['css', '.a {\n  color: red;\n  foo-bar: 1;\n}'],
  ]) {
    const lines = src.split('\n');
    const r = analyzeSimple(lang, lines);
    assert.equal(r.lines.length, lines.length);
    r.lines.forEach((l, i) => { assert.equal(l.n, i + 1); assert.equal(l.text, lines[i]); assert.notEqual(l.conf, 'confirmed'); });
  }
});

test('入力検証: 上限とバイナリを拒否し、改行を正規化する', () => {
  assert.throws(() => validateText('a\0b'), InputError);
  assert.throws(() => validateText('x'.repeat(LIMITS.maxTextChars + 1)), InputError);
  assert.throws(() => validateText('\n'.repeat(LIMITS.maxLines + 5)), InputError);
  assert.throws(() => validateText(123), InputError);
  assert.deepEqual(validateText('a\r\nb\rc\n').lines, ['a', 'b', 'c']);
});

test('言語不明・簡易言語は構文解析器なしで安全に結果を返す', async () => {
  const u = await analyzeText({ text: 'hello world\n\nfoo' });
  assert.equal(u.lang, 'unknown');
  assert.equal(u.lines.length, 3);
  assert.ok(u.lines.every((l) => l.conf !== 'confirmed'));
  assert.ok(u.warnings.length > 0);
  const s = await analyzeText({ text: 'SELECT * FROM t;', langOverride: 'sql' });
  assert.equal(s.lang, 'sql');
  assert.equal(s.lines[0].conf, 'guess');
});

test('プロジェクト: import 解決・検索・ファイル間リンク', async () => {
  const p = createProject([
    { path: 'src/a.js', text: "import { helper } from './b';\nhelper(1);\n" },
    { path: 'src/b.js', text: 'export function helper(x) { return x; }\n// helper を説明\n' },
    { path: 'pkg/util/Tool.java', text: 'package pkg.util;\npublic class Tool {}\n' },
    { path: 'app/main.py', text: 'from lib import calc\n' },
    { path: 'app/lib.py', text: 'def calc():\n    pass\n' },
  ]);
  const fake = { 'src/b.js': [{ name: 'helper', kind: 'function', line: 1, container: null }], 'app/lib.py': [{ name: 'calc', kind: 'function', line: 1, container: null }] };
  await indexProject(p, async (path) => ({ lang: 'x', defs: fake[path] || [], overview: { imports: [] } }));
  assert.equal(listFiles(p).length, 5);
  assert.equal(resolveImport(p, 'src/a.js', { module: './b' }, 'javascript'), 'src/b.js');
  assert.equal(resolveImport(p, 'src/a.js', { module: '../../etc/x' }, 'javascript'), null);
  assert.equal(resolveImport(p, 'src/a.js', { module: 'react' }, 'javascript'), null);
  assert.equal(resolveImport(p, 'x/Main.java', { module: 'pkg.util.Tool' }, 'java'), 'pkg/util/Tool.java');
  assert.equal(resolveImport(p, 'app/main.py', { module: 'lib', member: 'calc' }, 'python'), 'app/lib.py');
  const s = searchProject(p, 'helper');
  assert.equal(s.defs[0].file, 'src/b.js');
  assert.ok(s.refs.length >= 3);
  assert.deepEqual(searchProject(p, '').refs, []);
  const links = crossLinks(p, 'src/a.js', { lang: 'javascript', overview: { imports: [{ local: 'helper', module: './b', member: 'helper', line: 1 }, { local: 'x', module: 'react', member: 'default', line: 2 }], unresolved: [] } });
  assert.equal(links[0].file, 'src/b.js');
  assert.equal(links[0].line, 1);
  assert.equal(links[1].file, null);
  assert.equal(links[1].conf, 'unknown');
});
