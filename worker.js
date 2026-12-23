// 解析用 Web Worker。構文解析・ZIP 展開・索引・検索をメインスレッドから隔離する。
// 入力コードは実行しない。通信は自分自身の同梱資産（WASM）の取得だけ。
import * as TS from './vendor/web-tree-sitter.js';
import { Inflate } from './vendor/fflate.js';
import { analyzeText } from './core/analyze.js';
import { readZip, isZip } from './core/zip.js';
import { createProject, indexProject, listFiles, crossLinks, searchProject } from './core/project.js';
import { LIMITS } from './core/limits.js';

const Parser = TS.Parser || TS.default;
const Language = TS.Language || (Parser && Parser.Language);
let ready = null;
const parsers = new Map();
let project = null;
let current = null; // { path, text, inProject }

async function getParser(lang) {
  if (!Parser || !Language) throw new Error('構文解析ランタイムを読み込めませんでした');
  if (!ready) ready = Parser.init({ locateFile: (f) => new URL('./vendor/' + f, import.meta.url).href });
  await ready;
  if (!parsers.has(lang)) {
    const res = await fetch(new URL(`./vendor/tree-sitter-${lang}.wasm`, import.meta.url));
    if (!res.ok) throw new Error(`文法データ（${lang}）を取得できませんでした`);
    const L = await Language.load(new Uint8Array(await res.arrayBuffer()));
    const p = new Parser();
    p.setLanguage(L);
    parsers.set(lang, p);
  }
  return parsers.get(lang);
}

// ZIP 内のテキスト（パス → 本文）。HTML から参照される CSS/JS の照合にだけ使う。
function projectTexts() {
  if (!project || !current || !current.inProject) return null;
  const m = new Map();
  for (const [p, f] of project.files) m.set(p, f.text);
  return m;
}

async function analyzeCurrent(lang) {
  const result = await analyzeText({ path: current.path, text: current.text, langOverride: lang || '', getParser, projectFiles: projectTexts() });
  if (project && current.inProject) result.links = crossLinks(project, current.path, result);
  return result;
}

const progress = (text) => self.postMessage({ progress: text });

const handlers = {
  async analyze(m) {
    current = { path: m.path || '', text: String(m.text), inProject: false };
    return { kind: 'file', result: await analyzeCurrent(m.lang) };
  },
  async relang(m) {
    if (!current) throw new Error('解析対象がありません');
    return { kind: 'file', result: await analyzeCurrent(m.lang) };
  },
  async loadFile(m) {
    const bytes = new Uint8Array(m.buffer);
    const name = String(m.name || '');
    if (/\.zip$/i.test(name) || isZip(bytes)) {
      progress('ZIP を検査・展開中…');
      const z = readZip(bytes, { Inflate, deadline: Date.now() + LIMITS.zipTimeoutMs, onProgress: (i, n) => progress(`ZIP を展開中… ${i}/${n}`) });
      if (!z.files.length) throw new Error(`ZIP 内に読み込めるテキストファイルがありません（スキップ ${z.skipped.length} 件）`);
      project = createProject(z.files);
      await indexProject(project, (path, text) => analyzeText({ path, text, getParser }), (n, path) => { if (n % 5 === 1) progress(`索引を作成中… ${n} 件目: ${path.slice(-40)}`); });
      const files = listFiles(project);
      // HTML があればページの入口として最初に開く（index.html を優先）。なければ従来どおり。
      const htmls = files.filter((f) => f.lang === 'html');
      const first = htmls.find((f) => /(^|\/)index\.html?$/i.test(f.path)) || htmls[0] || files.find((f) => f.indexed) || files[0];
      current = { path: first.path, text: project.files.get(first.path).text, inProject: true };
      return { kind: 'zip', files, skipped: z.skipped.slice(0, 300), skippedCount: z.skipped.length, notIndexed: project.notIndexed.length, result: await analyzeCurrent('') };
    }
    if (bytes.length > LIMITS.zipMaxFileBytes) throw new Error(`ファイルが大きすぎます（上限 ${Math.floor(LIMITS.zipMaxFileBytes / 1024)}KB）`);
    if (bytes.indexOf(0) !== -1) throw new Error('バイナリファイルのようです（テキストとして読めません）');
    project = null;
    current = { path: name, text: new TextDecoder('utf-8', { fatal: false }).decode(bytes), inProject: false };
    return { kind: 'file', result: await analyzeCurrent(m.lang) };
  },
  async openFile(m) {
    if (!project || !project.files.has(m.path)) throw new Error('そのファイルはプロジェクト内にありません');
    current = { path: m.path, text: project.files.get(m.path).text, inProject: true };
    return { kind: 'file', result: await analyzeCurrent(m.lang) };
  },
  async search(m) {
    if (!project) return { defs: [], refs: [], truncated: false };
    return searchProject(project, m.query);
  },
  async clear() {
    project = null; current = null;
    return { cleared: true };
  },
};

self.onmessage = async (ev) => {
  const m = ev.data || {};
  const h = handlers[m.cmd];
  if (!h) { self.postMessage({ id: m.id, ok: false, error: '不明な要求です' }); return; }
  try {
    const result = await h(m);
    self.postMessage({ id: m.id, ok: true, result });
  } catch (err) {
    const msg = err && err.message ? String(err.message) : '解析中に予期しないエラーが発生しました';
    self.postMessage({ id: m.id, ok: false, error: msg.slice(0, 300) });
  }
};
