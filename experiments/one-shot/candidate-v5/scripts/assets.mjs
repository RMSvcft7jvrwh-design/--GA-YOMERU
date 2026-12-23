// 依存パッケージ内の公式配布物（JS/WASM）の場所を特定する。ビルドとテストで共用。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function pkgDir(name) {
  const d = path.join(ROOT, 'node_modules', name);
  if (!fs.existsSync(d)) throw new Error(`依存パッケージ ${name} が見つかりません。先に npm install を実行してください。`);
  return d;
}

function find(dir, names, depth = 3) {
  for (const n of names) {
    const p = path.join(dir, n);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  }
  if (depth <= 0) return null;
  const subs = fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== 'node_modules' && e.name !== 'debug' && !e.name.startsWith('.'))
    .map((e) => e.name).sort();
  for (const s of subs) {
    const r = find(path.join(dir, s), names, depth - 1);
    if (r) return r;
  }
  return null;
}

function must(p, what) {
  if (!p) throw new Error(`${what} が依存パッケージ内に見つかりません（版を確認してください）。`);
  return p;
}

function esmEntry(dir) {
  try {
    const pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    let e = pj.exports && (pj.exports['.'] || pj.exports);
    if (e && typeof e === 'object') e = e.import || e.default;
    if (e && typeof e === 'object') e = e.default;
    if (typeof e === 'string' && e.endsWith('.js') && fs.existsSync(path.join(dir, e))) return path.join(dir, e);
  } catch { /* 既定名にフォールバック */ }
  return null;
}

export function locateAssets() {
  const wts = pkgDir('web-tree-sitter');
  const grammar = (lang) => must(find(pkgDir(`tree-sitter-${lang}`), [`tree-sitter-${lang}.wasm`]), `tree-sitter-${lang}.wasm`);
  return {
    tsJs: must(esmEntry(wts) || find(wts, ['web-tree-sitter.js', 'tree-sitter.js']), 'web-tree-sitter の ESM 本体'),
    tsWasm: must(find(wts, ['web-tree-sitter.wasm', 'tree-sitter.wasm']), 'web-tree-sitter の WASM'),
    grammars: { java: grammar('java'), javascript: grammar('javascript'), python: grammar('python') },
    fflate: must(find(pkgDir('fflate'), ['esm/browser.js']), 'fflate の ESM（esm/browser.js）'),
    licenses: ['web-tree-sitter', 'tree-sitter-java', 'tree-sitter-javascript', 'tree-sitter-python', 'fflate']
      .map((n) => ({ name: n, file: find(pkgDir(n), ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license'], 0) })),
  };
}
