// 静的検査: src に危険な API・永続化・外部通信の記述がないこと、ビルド成果物が揃っていること。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/assets.mjs';

const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const srcFiles = walk(SRC).map((p) => ({ rel: path.relative(SRC, p).split(path.sep).join('/'), text: fs.readFileSync(p, 'utf8') }));

const FORBIDDEN = [
  ['動的コード実行', /\beval\s*\(|new\s+Function\s*\(|\bimportScripts\s*\(/],
  ['HTML 文字列の直接描画', /\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write|srcdoc/],
  ['永続ストレージ', /localStorage|sessionStorage|indexedDB|document\.cookie|showSaveFilePicker/],
  ['外部通信 API', /XMLHttpRequest|WebSocket|sendBeacon|EventSource|RTCPeerConnection/],
  ['絶対 URL', /https?:\/\//],
];

test('src に禁止パターンがない', () => {
  for (const f of srcFiles) for (const [label, re] of FORBIDDEN) assert.ok(!re.test(f.text), `${f.rel}: ${label}`);
});

test('取得（fetch）は Service Worker と Worker の同梱資産取得だけ', () => {
  const users = srcFiles.filter((f) => /\bfetch\s*\(/.test(f.text)).map((f) => f.rel).sort();
  assert.deepEqual(users, ['sw.js', 'worker.js']);
  const cacheUsers = srcFiles.filter((f) => /\bcaches\./.test(f.text)).map((f) => f.rel);
  assert.deepEqual(cacheUsers, ['sw.js']);
});

test('index.html: CSP があり、インラインスクリプトがない', () => {
  const html = srcFiles.find((f) => f.rel === 'index.html').text;
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /connect-src 'self'/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  for (const id of ['src-text', 'lang-select', 'lang-override', 'file-input', 'rows', 'btn-cancel', 'btn-clear', 'panel-body', 'offline-state']) assert.ok(html.includes(`id="${id}"`), id);
});

test('app.js が参照する要素 ID は index.html に存在する', () => {
  const html = srcFiles.find((f) => f.rel === 'index.html').text;
  const app = srcFiles.find((f) => f.rel === 'app.js').text;
  const ids = new Set(Array.from(app.matchAll(/\$\('([\w-]+)'\)/g)).map((m) => m[1]));
  assert.ok(ids.size > 10);
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), id);
});

test('ビルド成果物: 同梱資産・アイコン・SW の資産一覧', () => {
  for (const f of ['index.html', 'app.js', 'worker.js', 'styles.css', 'manifest.webmanifest', 'core/analyze.js',
    'vendor/web-tree-sitter.js', 'vendor/fflate.js', 'vendor/tree-sitter-java.wasm', 'vendor/tree-sitter-javascript.wasm', 'vendor/tree-sitter-python.wasm',
    'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'licenses/LICENSE-app.txt']) {
    assert.ok(fs.existsSync(path.join(DIST, f)), `dist/${f} がない`);
  }
  assert.ok(fs.readdirSync(path.join(DIST, 'vendor')).filter((f) => f.endsWith('.wasm')).length >= 4, 'ランタイム WASM がない');
  const png = fs.readFileSync(path.join(DIST, 'icons/icon-192.png'));
  assert.deepEqual(Array.from(png.subarray(0, 4)), [137, 80, 78, 71]);
  const sw = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8');
  assert.doesNotMatch(sw, /__VERSION__/);
  const m = /const ASSETS = (\[.*?\]);/s.exec(sw);
  assert.ok(m, 'ASSETS が見つからない');
  const assets = JSON.parse(m[1]);
  assert.ok(assets.includes('./') && assets.includes('./app.js') && assets.includes('./vendor/tree-sitter-python.wasm'));
  for (const a of assets) {
    assert.ok(a.startsWith('./') && !a.includes('..'), a);
    if (a !== './') assert.ok(fs.existsSync(path.join(DIST, a)), `資産 ${a} が dist にない`);
  }
  assert.ok(!assets.includes('./sw.js'));
});

test('package.json: 依存の版が完全固定で、インストールスクリプトを無効化している', () => {
  const pj = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  for (const [name, v] of Object.entries(pj.dependencies)) assert.match(v, /^\d+\.\d+\.\d+$/, name);
  assert.match(fs.readFileSync(path.join(ROOT, '.npmrc'), 'utf8'), /ignore-scripts=true/);
});
