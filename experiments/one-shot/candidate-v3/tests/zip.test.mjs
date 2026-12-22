// ZIP の安全性テスト（T08）: 正常系、パストラバーサル、ZIP 爆弾、破損、上限。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Inflate } from 'fflate';
import { readZip, isZip, safePath, ZipError, crc32 } from '../src/core/zip.js';
import { makeZip } from './helpers.mjs';

const read = (z, limits) => readZip(z, { Inflate, limits });

test('正常な ZIP（無圧縮と DEFLATE）を読める', () => {
  const z = makeZip([
    { name: 'src/a.js', data: 'const a = 1;\r\n' },
    { name: 'src/b.py', data: 'x = 1\n', method: 0 },
    { name: 'src/', data: '', method: 0 },
    { name: 'bin/tool.exe', data: 'MZ' },
  ]);
  assert.equal(isZip(z), true);
  const r = read(z);
  assert.deepEqual(r.files.map((f) => f.path), ['src/a.js', 'src/b.py']);
  assert.equal(r.files[0].text, 'const a = 1;\n');
  assert.equal(r.skipped.length, 1);
  assert.match(r.skipped[0].reason, /対象外/);
});

test('パストラバーサルと絶対パスを拒否する', () => {
  assert.throws(() => read(makeZip([{ name: '../evil.js', data: 'x' }])), ZipError);
  assert.throws(() => read(makeZip([{ name: 'a/../../evil.js', data: 'x' }])), ZipError);
  assert.throws(() => read(makeZip([{ name: '/etc/evil.js', data: 'x' }])), ZipError);
  assert.throws(() => read(makeZip([{ name: 'C:\\evil.js', data: 'x' }])), ZipError);
  assert.throws(() => safePath('a\0b.js'), ZipError);
  assert.equal(safePath('./a//b.js'), 'a/b.js');
});

test('宣言サイズを超えて展開されるエントリ（ZIP 爆弾）を拒否する', () => {
  const z = makeZip([{ name: 'bomb.js', data: 'a'.repeat(200000), usize: 10 }]);
  assert.throws(() => read(z), /ZIP 爆弾|宣言サイズ/);
});

test('上限: 件数・合計サイズ・1 ファイルのサイズ', () => {
  const three = makeZip([{ name: 'a.js', data: '1' }, { name: 'b.js', data: '2' }, { name: 'c.js', data: '3' }]);
  assert.throws(() => read(three, { zipMaxEntries: 2 }), ZipError);
  assert.throws(() => read(three, { zipMaxTotalBytes: 2 }), ZipError);
  const big = read(makeZip([{ name: 'big.js', data: 'x'.repeat(100) }, { name: 'ok.js', data: 'y' }]), { zipMaxFileBytes: 50 });
  assert.deepEqual(big.files.map((f) => f.path), ['ok.js']);
  assert.equal(big.skipped.length, 1);
  assert.throws(() => read(three, { zipMaxBytes: 10 }), ZipError);
});

test('破損・非 ZIP・暗号化・シンボリックリンク・CRC 不一致', () => {
  const z = makeZip([{ name: 'a.js', data: 'const a = 1;' }]);
  assert.throws(() => read(z.subarray(0, z.length - 10)), ZipError);
  assert.throws(() => read(new Uint8Array(100)), ZipError);
  assert.throws(() => readZip('not bytes', { Inflate }), ZipError);
  const r = read(makeZip([
    { name: 'enc.js', data: 'x', flags: 1 },
    { name: 'link.js', data: 'target', method: 0, attr: 0xa1ff0000 },
    { name: 'badcrc.js', data: 'hello', crc: 12345 },
    { name: 'bin.js', data: Buffer.from([1, 0, 2]), method: 0 },
    { name: 'good.js', data: 'ok' },
  ]));
  assert.deepEqual(r.files.map((f) => f.path), ['good.js']);
  assert.equal(r.skipped.length, 4);
});

test('展開器がなければ DEFLATE エントリを展開しない', () => {
  const r = readZip(makeZip([{ name: 'a.js', data: 'x' }]), {});
  assert.equal(r.files.length, 0);
  assert.equal(r.skipped.length, 1);
});

test('crc32 の既知値', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});
