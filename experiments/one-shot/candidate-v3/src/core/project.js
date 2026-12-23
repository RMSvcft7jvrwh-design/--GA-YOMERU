// プロジェクト（ZIP 内の複数ファイル）の索引、ファイル間の定義解決、検索。すべてメモリ内のみ。
import { LIMITS } from './limits.js';
import { langFromPath } from './detect.js';

const TREE_LANGS = new Set(['java', 'javascript', 'python', 'typescript']);

export function createProject(files) {
  const map = new Map();
  for (const f of files) map.set(f.path, { text: f.text, size: f.size || f.text.length, lang: langFromPath(f.path) });
  return { files: map, index: new Map(), notIndexed: [] };
}

export function listFiles(project) {
  return Array.from(project.files.entries()).map(([path, f]) => ({ path, lang: f.lang, size: f.size, indexed: project.index.has(path) }));
}

// analyzeFn(path, text) は解析結果（defs / imports を含む）を返す非同期関数。
export async function indexProject(project, analyzeFn, onProgress) {
  let n = 0;
  for (const [path, f] of project.files) {
    if (!TREE_LANGS.has(f.lang)) continue;
    if (n >= LIMITS.indexMaxFiles || f.text.length > LIMITS.indexMaxFileChars) { project.notIndexed.push(path); continue; }
    n++;
    if (onProgress) onProgress(n, path);
    try {
      const r = await analyzeFn(path, f.text);
      project.index.set(path, { lang: r.lang, defs: r.defs || [], imports: (r.overview && r.overview.imports) || [] });
    } catch {
      project.notIndexed.push(path);
    }
  }
  return project;
}

const dirname = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
function normalize(p) {
  const out = [];
  for (const s of p.split('/')) {
    if (!s || s === '.') continue;
    if (s === '..') { if (!out.length) return null; out.pop(); } else out.push(s);
  }
  return out.join('/');
}

export function resolveImport(project, fromPath, imp, lang) {
  const has = (p) => p !== null && project.files.has(p);
  const mod = imp.module || '';
  if (lang === 'javascript' || lang === 'typescript') {
    if (!mod.startsWith('.')) return null;
    const base = normalize((dirname(fromPath) ? dirname(fromPath) + '/' : '') + mod);
    if (base === null) return null;
    for (const s of ['', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '/index.js', '/index.ts']) if (has(base + s)) return base + s;
    return null;
  }
  if (lang === 'python') {
    const dots = (/^\.+/.exec(mod) || [''])[0].length;
    const rel = mod.slice(dots).split('.').filter(Boolean).join('/');
    const tails = [];
    for (const r of imp.member && imp.member !== '*' ? [rel ? `${rel}/${imp.member}` : imp.member, rel] : [rel]) if (r) tails.push(`${r}.py`, `${r}/__init__.py`);
    let dir = dirname(fromPath);
    if (dots > 0) {
      for (let i = 1; i < dots; i++) dir = dirname(dir);
      for (const t of tails) { const p = normalize((dir ? dir + '/' : '') + t); if (has(p)) return p; }
      return null;
    }
    for (;;) {
      for (const t of tails) { const p = (dir ? dir + '/' : '') + t; if (has(p)) return p; }
      if (!dir) break;
      dir = dirname(dir);
    }
    for (const t of tails) for (const p of project.files.keys()) if (p.endsWith('/' + t)) return p;
    return null;
  }
  if (lang === 'java') {
    if (mod.endsWith('.*')) return null;
    const tail = mod.split('.').join('/') + '.java';
    for (const p of project.files.keys()) if (p === tail || p.endsWith('/' + tail)) return p;
    return null;
  }
  return null;
}

// ある解析結果について、import と未解決名をプロジェクト内の定義に結び付ける。
export function crossLinks(project, path, analysis) {
  const links = [];
  const lang = analysis.lang;
  const seen = new Set();
  for (const imp of (analysis.overview && analysis.overview.imports) || []) {
    const file = resolveImport(project, path, imp, lang);
    if (!file) { links.push({ name: imp.local || imp.module, module: imp.module, file: null, line: null, conf: 'unknown', note: 'プロジェクト内に対応するファイルが見つからない（外部ライブラリ等の可能性）' }); continue; }
    const idx = project.index.get(file);
    const want = imp.member && imp.member !== '*' && imp.member !== 'default' ? imp.member : null;
    const def = idx && want ? idx.defs.find((d) => d.name === want) : null;
    seen.add(imp.local);
    links.push({ name: imp.local || imp.module, module: imp.module, file, line: def ? def.line : null, conf: 'confirmed', note: def ? `${file} の L${def.line} で定義（import 文とファイル名の対応による）` : `${file} に対応（ファイル内の定義位置は特定できない）` });
  }
  const dir = dirname(path);
  for (const u of ((analysis.overview && analysis.overview.unresolved) || []).slice(0, 200)) {
    const name = u.name.split('.').pop();
    const head = u.name.split('.')[0];
    if (seen.has(u.name) || seen.has(head)) continue;
    seen.add(u.name);
    if (lang === 'java') {
      const same = (dir ? dir + '/' : '') + head + '.java';
      if (project.files.has(same) && same !== path) {
        const idx = project.index.get(same);
        const def = idx ? idx.defs.find((d) => d.name === name) : null;
        links.push({ name: u.name, module: '（同じパッケージ）', file: same, line: def ? def.line : null, conf: 'guess', note: `同じディレクトリの ${head}.java（同一パッケージと推測）` });
        continue;
      }
    }
    let n = 0;
    for (const [file, idx] of project.index) {
      if (file === path) continue;
      for (const d of idx.defs) {
        if (d.name === name && n < 3) { n++; links.push({ name: u.name, module: '', file, line: d.line, conf: 'guess', note: `同名の定義の候補（名前の一致のみ。呼び出し先とは限らない）` }); }
      }
    }
  }
  return links.slice(0, 300);
}

export function searchProject(project, query, limit = LIMITS.searchMaxResults) {
  const q = String(query || '').trim();
  const res = { defs: [], refs: [], truncated: false };
  if (!q || q.length > 100) return res;
  const ql = q.toLowerCase();
  const exact = [], partial = [];
  for (const [file, idx] of project.index) {
    for (const d of idx.defs) {
      const nl = d.name.toLowerCase();
      if (nl === ql) exact.push({ name: d.name, kind: d.kind, file, line: d.line, container: d.container });
      else if (ql.length >= 2 && nl.includes(ql)) partial.push({ name: d.name, kind: d.kind, file, line: d.line, container: d.container });
    }
  }
  res.defs = exact.concat(partial).slice(0, limit);
  const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[^A-Za-z0-9_$])${esc}($|[^A-Za-z0-9_$])`);
  outer: for (const [file, f] of project.files) {
    if (!f.text.includes(q)) continue;
    const lines = f.text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes(q) && re.test(lines[i])) {
        if (res.refs.length >= limit) { res.truncated = true; break outer; }
        res.refs.push({ file, line: i + 1, text: lines[i].trim().slice(0, 120) });
      }
    }
  }
  return res;
}
