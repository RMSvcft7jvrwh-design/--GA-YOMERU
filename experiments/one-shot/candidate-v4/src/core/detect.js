// 言語の自動判定。拡張子があれば優先し、なければ特徴量で採点する。断定できない場合は low / none を返す。
export const LANG_LABELS = {
  java: 'Java', javascript: 'JavaScript', python: 'Python', typescript: 'TypeScript（近似）',
  sql: 'SQL（簡易）', html: 'HTML（簡易）', css: 'CSS（簡易）', unknown: '不明',
};

export const EXT = {
  java: 'java', js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript', py: 'python', pyw: 'python',
  ts: 'typescript', mts: 'typescript', cts: 'typescript', tsx: 'typescript', html: 'html', htm: 'html', css: 'css', sql: 'sql',
};

const RULES = [
  ['java', /^\s*(public|private|protected)\s+(static\s+)?(final\s+)?(class|interface|enum|void|int|String|boolean)\b/m, 4],
  ['java', /\bSystem\.(out|err)\.print/, 4],
  ['java', /^\s*import\s+javax?\.[\w.*]+\s*;/m, 5],
  ['java', /^\s*package\s+[\w.]+\s*;/m, 4],
  ['java', /\b(String|int|boolean|double|long|List<[\w<>, ]+>)\s+\w+\s*(=|;)/, 2],
  ['javascript', /\b(const|let|var)\s+[\w$]+\s*=/, 3],
  ['javascript', /\bfunction\s*[\w$]*\s*\(/, 3],
  ['javascript', /=>\s*[{(\w]/, 3],
  ['javascript', /\bconsole\.(log|error|warn)\s*\(/, 4],
  ['javascript', /\b(require\s*\(|module\.exports|export\s+(default|const|function|class)\b)/, 4],
  ['javascript', /^\s*import\s+[\w${}*, ]+\s+from\s+['"]/m, 4],
  ['javascript', /===|!==/, 2],
  ['javascript', /\bdocument\.|\bwindow\./, 2],
  ['python', /^\s*def\s+\w+\s*\(.*\)\s*(->\s*[\w\[\], .]+)?\s*:\s*(#.*)?$/m, 5],
  ['python', /^\s*(from\s+[\w.]+\s+)?import\s+[\w., *]+(\s+as\s+\w+)?\s*$/m, 4],
  ['python', /^\s*(if|elif|else|for|while|with|class|try|except)\b[^{;]*:\s*(#.*)?$/m, 3],
  ['python', /\bprint\s*\(/, 2],
  ['python', /\b(self|None|True|False|elif)\b/, 2],
  ['typescript', /^\s*(export\s+)?(interface|type)\s+\w+\s*(=|\{|<)/m, 3],
  ['typescript', /[\w)\]]\s*:\s*(string|number|boolean|void|any|unknown)\b/, 4],
  ['html', /<!DOCTYPE\s+html|<html[\s>]|<\/(div|body|head|p|span|a|ul|li|script|h[1-6])>/i, 6],
  ['css', /^\s*[\w-]+\s*:\s*[^;{}]+;\s*$/m, 2],
  ['css', /^\s*@(media|import|font-face|keyframes)\b/m, 3],
  ['css', /^\s*[.#*]?[\w-]+([\s,>+~.#:]+[\w-]+)*\s*\{\s*$/m, 3],
  ['sql', /^\s*(SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM|CREATE\s+(TABLE|INDEX|VIEW)|ALTER\s+TABLE|DROP\s+TABLE)\b/im, 5],
  ['sql', /\b(FROM|WHERE|GROUP\s+BY|ORDER\s+BY|JOIN)\b/, 1],
];

export function langFromPath(path) {
  const m = /\.([A-Za-z0-9]+)$/.exec(path || '');
  return m ? EXT[m[1].toLowerCase()] || null : null;
}

export function detectLanguage(path, text) {
  const byExt = langFromPath(path);
  if (byExt) return { lang: byExt, confidence: 'high', method: '拡張子', candidates: [{ lang: byExt, score: 10 }] };
  const sample = String(text || '').slice(0, 20000);
  const scores = {};
  for (const [lang, re, w] of RULES) if (re.test(sample)) scores[lang] = (scores[lang] || 0) + w;
  if ((scores.typescript || 0) >= 4) scores.typescript += scores.javascript || 0;
  const candidates = Object.entries(scores).map(([lang, score]) => ({ lang, score })).sort((a, b) => b.score - a.score);
  if (!candidates.length) return { lang: null, confidence: 'none', method: '特徴量', candidates };
  const top = candidates[0], second = candidates[1];
  const high = top.score >= 5 && (!second || top.score >= second.score * 2);
  return { lang: top.lang, confidence: high ? 'high' : 'low', method: '特徴量', candidates };
}
