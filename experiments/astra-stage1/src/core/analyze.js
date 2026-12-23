// 解析パイプライン: 入力検証 → 言語判定 → 構文木 → 規則照合 → 行字幕 → 全体概要。
// 構文解析器は getParser(lang) として注入する（ブラウザでは worker.js、テストでは Node から）。
import { LIMITS } from './limits.js';
import { detectLanguage, LANG_LABELS } from './detect.js';
import { Engine } from './explain.js';
import { java } from './lang-java.js';
import { javascript } from './lang-javascript.js';
import { python } from './lang-python.js';
import { analyzeSimple } from './simple.js';
import { analyzeHtml } from './html.js';
import { addHeadlines } from './headline.js';

export const TREE = { java, javascript, python };
const SIMPLE = new Set(['sql', 'html', 'css']);

export class InputError extends Error {
  constructor(message) { super(message); this.name = 'InputError'; }
}

export function validateText(text) {
  if (typeof text !== 'string') throw new InputError('入力がテキストではありません');
  if (text.length > LIMITS.maxTextChars) throw new InputError(`入力が大きすぎます（${text.length} 文字、上限 ${LIMITS.maxTextChars} 文字）`);
  if (text.includes('\0')) throw new InputError('バイナリデータのようです（テキストとして読めません）');
  const norm = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = norm.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  if (lines.length > LIMITS.maxLines) throw new InputError(`行数が多すぎます（${lines.length} 行、上限 ${LIMITS.maxLines} 行）`);
  return { norm, lines };
}

function countErrors(n, cap = 500) {
  let c = 0;
  const has = (x) => (typeof x.hasError === 'function' ? x.hasError() : !!x.hasError);
  const miss = (x) => (typeof x.isMissing === 'function' ? x.isMissing() : !!x.isMissing);
  const go = (x) => {
    if (c >= cap) return;
    if (x.type === 'ERROR' || miss(x)) c += 1 + (x.endPosition.row - x.startPosition.row);
    if (!has(x)) return;
    for (const k of x.children) if (k) go(k);
  };
  go(n);
  return c;
}

function stats(lines) {
  const s = { total: lines.length, meaningful: 0, confirmed: 0, guess: 0, unknown: 0, blank: 0, comment: 0, structural: 0 };
  for (const l of lines) {
    if (l.kind === 'stmt' || l.kind === 'other' || l.kind === 'err') { s.meaningful++; s[l.conf || 'unknown']++; }
    else if (l.kind === 'blank') s.blank++;
    else if (l.kind === 'comment') s.comment++;
    else s.structural++;
  }
  return s;
}

function emptyOverview() {
  return { structure: [], order: [], calls: [], unresolved: [], imports: [], counts: {} };
}

// projectFiles: ZIP 読込時だけ渡される Map（パス → 本文）。HTML から参照される CSS/JS の照合に使う。
export async function analyzeText({ path = '', text, langOverride = '', getParser, projectFiles = null }) {
  const { norm, lines } = validateText(text);
  const warnings = [];
  let detection, lang;
  if (langOverride) {
    lang = langOverride;
    detection = { lang, confidence: 'manual', method: '手動指定', candidates: [] };
  } else {
    detection = detectLanguage(path, norm);
    lang = detection.lang;
    if (lang && detection.confidence === 'low') {
      const tries = detection.candidates.map((c) => c.lang).filter((l) => TREE[l]).slice(0, 3);
      if (tries.length > 1 && getParser) {
        let best = null;
        for (const l of tries) {
          const parser = await getParser(l);
          const tree = parser.parse(norm);
          const errs = countErrors(tree.rootNode);
          if (tree.delete) tree.delete();
          if (!best || errs < best.errs) best = { lang: l, errs };
        }
        if (best && TREE[lang]) lang = best.lang;
        detection = { ...detection, lang, method: '特徴量＋構文解析の試行' };
      }
      warnings.push(`言語の自動判定は不確実です（${LANG_LABELS[lang] || lang} と推測）。違う場合は言語を手動で選び直してください。`);
    }
  }
  const base = { path, lang: lang || 'unknown', langLabel: LANG_LABELS[lang] || '不明', detection, warnings, errors: [], defs: [], decls: [] };

  if (!lang || (!TREE[lang] && !SIMPLE.has(lang) && lang !== 'typescript')) {
    warnings.push(lang ? `${lang} は未対応の言語です。原文のみ表示します。` : '言語を判定できませんでした。言語を手動で選ぶと説明を表示できます。');
    const out = lines.map((t, i) => (t.trim()
      ? { n: i + 1, text: t, sub: '（言語が不明なため説明なし）', conf: 'unknown', kind: 'other', ev: ['言語が判定できない、または未対応'], ids: [] }
      : { n: i + 1, text: t, sub: '', conf: null, kind: 'blank', ev: [], ids: [] }));
    return { ...base, lang: 'unknown', langLabel: LANG_LABELS.unknown, lines: out, overview: emptyOverview(), stats: stats(out) };
  }

  if (lang === 'html') {
    const r = analyzeHtml(norm, lines, { path, files: projectFiles instanceof Map ? projectFiles : null });
    for (const w of r.warnings) warnings.push(w);
    const ov = emptyOverview();
    ov.structure = r.defs;
    ov.html = r.html;
    return { ...base, langLabel: 'HTML（構造解析）', lines: r.lines, overview: ov, defs: r.defs, stats: stats(r.lines) };
  }

  if (SIMPLE.has(lang)) {
    warnings.push(`${LANG_LABELS[lang]} は行単位の簡易解析です。説明はすべて推測扱いで、定義・参照の解決は行いません。`);
    const r = analyzeSimple(lang, lines);
    const ov = emptyOverview();
    ov.structure = r.structure;
    return { ...base, lines: r.lines, overview: ov, defs: r.structure, stats: stats(r.lines) };
  }

  const specId = lang === 'typescript' ? 'javascript' : lang;
  if (lang === 'typescript') warnings.push('TypeScript は JavaScript の文法で近似解析しています。型注釈などは構文エラーの範囲として表示され、説明が欠けたり推測になったりします。');
  if (!getParser) throw new InputError('構文解析器が利用できません');
  const parser = await getParser(specId);
  const tree = parser.parse(norm);
  if (!tree) throw new InputError('構文解析に失敗しました');
  let eng;
  try {
    eng = new Engine(TREE[specId], norm, tree.rootNode, lines.length).run();
  } finally {
    // 行データを作ってから解放するため、ここでは解放しない
  }
  const outLines = eng.finishLines(lines);
  // Stage1: Java のみ一次表示用の headline を付ける（sub などは変更しない）。
  if (specId === 'java') addHeadlines(outLines, eng.caps);
  if (tree.delete) tree.delete();
  if (eng.errors.length) warnings.push(`構文エラーが ${eng.errors.length} 箇所あります（最初は L${eng.errors[0].line}）。解析できた部分だけ説明し、近くの説明は推測扱いにしています。`);

  const callMap = new Map();
  for (const c of eng.calls) {
    const k = `${c.from}→${c.to}`;
    if (!callMap.has(k)) callMap.set(k, { from: c.from, to: c.to, defLine: c.defLine, lines: [] });
    if (callMap.get(k).lines.length < 10) callMap.get(k).lines.push(c.line);
  }
  const unresMap = new Map();
  for (const u of eng.unresolved) {
    if (!unresMap.has(u.name)) unresMap.set(u.name, { name: u.name, reason: u.reason, lines: [] });
    if (unresMap.get(u.name).lines.length < 10) unresMap.get(u.name).lines.push(u.line);
  }
  const overview = {
    structure: eng.defs.slice().sort((a, b) => a.line - b.line),
    order: eng.order,
    calls: Array.from(callMap.values()).slice(0, 400),
    unresolved: Array.from(unresMap.values()).slice(0, 300),
    imports: eng.imports.slice(0, 300),
    counts: eng.counts,
  };
  return { ...base, lines: outLines, overview, defs: overview.structure, decls: eng.declLog, errors: eng.errors, stats: stats(outLines) };
}
