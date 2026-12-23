#!/usr/bin/env node
// Stage 0 benchmark: measurement only. Does not modify or execute anything; Java input is parsed as text.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { analyze } from '../../tests/helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : ''; };
const optAll = (name) => args.map((a, i) => (a === name && args[i + 1] ? args[i + 1] : '')).filter(Boolean);

const splitLines = (text) => {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
};
const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))] : 0);
const lenStats = (lens) => {
  const s = lens.slice().sort((a, b) => a - b);
  return { count: s.length, median: pct(s, 0.5), p90: pct(s, 0.9), p95: pct(s, 0.95), max: s.length ? s[s.length - 1] : 0 };
};
const WARN_RE = /不明|推測|可能性|注意|未解決/;

// ---- Exact generic-warning phrase counting (no punctuation splitting) ----
// Phrases come from phrases.json plus any --phrase "<text>" arguments.
function loadPhrases() {
  const list = JSON.parse(fs.readFileSync(path.join(HERE, 'phrases.json'), 'utf8'));
  optAll('--phrase').forEach((text, i) => list.push({ id: `cli${i + 1}`, text }));
  const ids = new Set();
  for (const p of list) {
    if (!p || typeof p.id !== 'string' || !p.id || typeof p.text !== 'string' || !p.text) throw new Error('fixture error: phrases need non-empty id and text');
    if (ids.has(p.id)) throw new Error(`fixture error: duplicate phrase id ${p.id}`);
    ids.add(p.id);
  }
  if (!list.length) throw new Error('fixture error: no phrases configured');
  return list;
}
const PHRASES = loadPhrases();
const PHRASE_CRITERION = 'exact non-overlapping substring occurrences in the primary displayed text (line.headline when it is a non-empty string, otherwise line.sub; length and clause stats use the same text), over every non-blank source line (same line set as confidence/headline); all = labelled + unlabelled; labelled = conf is confirmed/guess/unknown; ev entries not counted; file-level warnings counted separately as inFileWarnings';
const STAT_KEYS = ['total', 'lines', 'linesWithRepeat', 'repeatsBeyondFirst'];
const SCOPES = ['all', 'labelled', 'unlabelled'];

const countOcc = (s, p) => { let n = 0, i = 0; while ((i = s.indexOf(p, i)) >= 0) { n++; i += p.length; } return n; };
// Combined: any configured phrase, non-overlapping, leftmost-longest, so a longer phrase that
// contains a shorter one is counted once, not twice.
const countCombined = (s) => {
  let n = 0, i = 0;
  for (;;) {
    let best = -1, len = 0;
    for (const p of PHRASES) {
      const j = s.indexOf(p.text, i);
      if (j < 0) continue;
      if (best < 0 || j < best || (j === best && p.text.length > len)) { best = j; len = p.text.length; }
    }
    if (best < 0) return n;
    n++; i = best + len;
  }
};
const newStat = () => ({ total: 0, lines: 0, linesWithRepeat: 0, repeatsBeyondFirst: 0 });
const addStat = (s, n) => { if (!n) return; s.total += n; s.lines++; if (n > 1) { s.linesWithRepeat++; s.repeatsBeyondFirst += n - 1; } };
const newEntry = (text) => ({ ...(text === undefined ? {} : { text }), all: newStat(), labelled: newStat(), unlabelled: newStat(), inFileWarnings: 0 });
const newPhraseReport = () => {
  const byPhrase = {};
  for (const p of PHRASES) byPhrase[p.id] = newEntry(p.text);
  return { criterion: PHRASE_CRITERION, byPhrase, combined: newEntry() };
};
const mergeEntry = (into, from) => {
  for (const sc of SCOPES) for (const k of STAT_KEYS) into[sc][k] += from[sc][k];
  into.inFileWarnings += from.inFileWarnings;
};

function measure(r, src) {
  const out = Array.isArray(r.lines) ? r.lines : [];
  let mismatched = 0, missingSub = 0;
  src.forEach((t, i) => {
    const l = out[i];
    if (!l || l.n !== i + 1 || l.text !== t) { mismatched++; return; }
    if (t.trim() && !(typeof l.sub === 'string' && l.sub.length > 0)) missingSub++;
  });
  const confidence = { confirmed: 0, guess: 0, unknown: 0, none: 0 };
  const lens = [];
  const clauseLines = new Map();
  const phrases = newPhraseReport();
  let repeatedInLine = 0, linesWithWarnClause = 0;
  for (const l of out) {
    // Stage1: measure the primary displayed text (headline when present, otherwise sub).
    const sub = typeof l.headline === 'string' && l.headline ? l.headline : (typeof l.sub === 'string' ? l.sub : '');
    if (!String(l.text || '').trim()) continue;
    const labelled = l.conf in confidence && l.conf !== 'none';
    if (l.conf in confidence) confidence[l.conf]++; else confidence.none++;
    lens.push(Array.from(sub).length);

    const scope = labelled ? 'labelled' : 'unlabelled';
    for (const p of PHRASES) {
      const n = countOcc(sub, p.text);
      addStat(phrases.byPhrase[p.id].all, n); addStat(phrases.byPhrase[p.id][scope], n);
    }
    const cn = countCombined(sub);
    addStat(phrases.combined.all, cn); addStat(phrases.combined[scope], cn);

    // Old clause heuristic, kept unchanged for visibility. It undercounts: repeated phrases that sit
    // inside one clause are invisible to it (baseline reported 0). Use `phrases` instead.
    const clauses = sub.split(/[。；;／]/).map((c) => c.trim()).filter((c) => WARN_RE.test(c));
    if (clauses.length) linesWithWarnClause++;
    const items = clauses.concat(Array.isArray(l.ev) ? l.ev.map(String) : []);
    repeatedInLine += items.length - new Set(items).size;
    for (const c of new Set(clauses)) clauseLines.set(c, (clauseLines.get(c) || 0) + 1);
  }
  const fileWarnings = Array.isArray(r.warnings) ? r.warnings.map((w) => (typeof w === 'string' ? w : JSON.stringify(w))) : [];
  for (const w of fileWarnings) {
    for (const p of PHRASES) phrases.byPhrase[p.id].inFileWarnings += countOcc(w, p.text);
    phrases.combined.inFileWarnings += countCombined(w);
  }
  return {
    lineMapping: { expected: src.length, actual: out.length, mismatched, missingSub, ok: out.length === src.length && !mismatched && !missingSub },
    confidence,
    headlineLens: lens,
    headline: lenStats(lens),
    warnings: {
      fileCount: fileWarnings.length,
      fileDuplicates: fileWarnings.length - new Set(fileWarnings).size,
      linesWithWarnClause,
      repeatedInLine,
      maxLinesSharingClause: Math.max(0, ...clauseLines.values()),
    },
    phrases,
    syntaxErrors: Array.isArray(r.errors) ? r.errors.length : 0,
  };
}

function findLine(src, anchor, file) {
  const hits = src.map((t, i) => (t.includes(anchor) ? i + 1 : 0)).filter(Boolean);
  if (hits.length !== 1) throw new Error(`fixture error: anchor ${JSON.stringify(anchor)} matches ${hits.length} lines in ${file}`);
  return hits[0];
}
// Baseline wording: 'メソッド add（L5 で定義）を…' and 'メソッド add（Cart、L2 で定義）を…'.
const subLinksTo = (l, n) => new RegExp(`L\\s*${n}(?!\\d)\\s*で定義`).test(typeof l.sub === 'string' ? l.sub : '');
const refLines = (v, out = new Set(), depth = 0) => {
  if (v == null || depth > 4) return out;
  if (typeof v === 'number') out.add(v);
  else if (typeof v === 'string') { const m = /^L?(\d+)$/.exec(v.trim()); if (m) out.add(Number(m[1])); }
  else if (typeof v === 'object') for (const x of (Array.isArray(v) ? v : Object.values(v))) refLines(x, out, depth + 1);
  return out;
};
// Positive (true_fact) linking: original criterion, unchanged.
const linksTo = (l, n) => subLinksTo(l, n) || Object.values(l.refs || {}).includes(n);
// Forbidden linking: also searches nested refs (arrays/objects/"L5" strings). Returns the source or ''.
const wrongLinkVia = (l, n) => (subLinksTo(l, n) ? 'sub' : (Object.values(l.refs || {}).includes(n) || refLines(l.refs).has(n)) ? 'refs' : '');

function evalFact(f, r, src, file) {
  const n = findLine(src, f.anchor, file);
  const l = (r.lines || [])[n - 1] || {};
  const sub = typeof l.sub === 'string' ? l.sub : '';
  const reasons = [];
  const res = { id: f.id, kind: f.kind, line: n, conf: l.conf ?? null, sub, refs: l.refs ?? null, note: f.note || '' };
  if (f.kind === 'false_definite') {
    if (f.forbid && new RegExp(f.forbid).test(sub)) reasons.push(`sub matches forbidden /${f.forbid}/`);
    for (const a of f.forbidDefAnchors || []) {
      const d = findLine(src, a, file);
      const via = wrongLinkVia(l, d);
      if (via) reasons.push(`linked to wrong definition L${d} (via ${via})`);
    }
    if (f.notConfirmed && l.conf === 'confirmed') reasons.push('line is confirmed but must not be');
    res.status = reasons.length ? 'violation' : 'ok';
    res.incorrectConfirmed = reasons.length > 0 && l.conf === 'confirmed';
    if (f.orderProbe) {
      const order = (r.overview && r.overview.order) || [];
      res.orderMentions = (Array.isArray(order) ? order : [order]).map((o) => JSON.stringify(o)).filter((s) => /main/.test(s || ''));
    }
  } else if (f.kind === 'true_fact') {
    if (f.expect && !new RegExp(f.expect).test(sub)) reasons.push(`sub lacks /${f.expect}/`);
    if (f.expectDefAnchor) {
      const d = findLine(src, f.expectDefAnchor, file);
      if (!linksTo(l, d)) reasons.push(`not linked to L${d}`);
    }
    if (f.expectConf && l.conf !== f.expectConf) reasons.push(`conf is ${l.conf}, expected ${f.expectConf}`);
    res.status = reasons.length ? 'missed' : 'ok';
    res.incorrectConfirmed = false;
  } else throw new Error(`fixture error: unknown fact kind ${f.kind} (${f.id})`);
  res.reasons = reasons;
  return res;
}

function aggregate(cases) {
  const a = {
    cases: cases.length, lineMappingFailures: 0, lineMismatched: 0, linesMissingSub: 0,
    confidence: { confirmed: 0, guess: 0, unknown: 0, none: 0 },
    factsTotal: 0, falseDefiniteTotal: 0, violations: 0, incorrectConfirmed: 0, incorrectNonConfirmed: 0,
    trueFactsTotal: 0, trueFactsMissed: 0,
    warnings: { fileCount: 0, linesWithWarnClause: 0, repeatedInLine: 0, maxLinesSharingClause: 0 },
    phrases: newPhraseReport(),
  };
  const lens = [];
  for (const c of cases) {
    if (!c.lineMapping.ok) a.lineMappingFailures++;
    a.lineMismatched += c.lineMapping.mismatched; a.linesMissingSub += c.lineMapping.missingSub;
    for (const k of Object.keys(a.confidence)) a.confidence[k] += c.confidence[k];
    lens.push(...c.headlineLens);
    a.warnings.fileCount += c.warnings.fileCount;
    a.warnings.linesWithWarnClause += c.warnings.linesWithWarnClause;
    a.warnings.repeatedInLine += c.warnings.repeatedInLine;
    a.warnings.maxLinesSharingClause = Math.max(a.warnings.maxLinesSharingClause, c.warnings.maxLinesSharingClause);
    for (const p of PHRASES) mergeEntry(a.phrases.byPhrase[p.id], c.phrases.byPhrase[p.id]);
    mergeEntry(a.phrases.combined, c.phrases.combined);
    for (const f of c.facts || []) {
      a.factsTotal++;
      if (f.kind === 'false_definite') {
        a.falseDefiniteTotal++;
        if (f.status === 'violation') { a.violations++; if (f.incorrectConfirmed) a.incorrectConfirmed++; else a.incorrectNonConfirmed++; }
      } else { a.trueFactsTotal++; if (f.status === 'missed') a.trueFactsMissed++; }
    }
  }
  a.headline = lenStats(lens);
  return a;
}

function compare(base, cand) {
  const index = (rep) => {
    const m = new Map();
    for (const c of rep.cases || []) for (const f of c.facts || []) m.set(`${c.file}#${f.id}`, f);
    return m;
  };
  const b = index(base), c = index(cand);
  const regressions = [], newIncorrectConfirmed = [], fixed = [], unmatched = [];
  for (const [k, f] of c) {
    const o = b.get(k);
    if (!o) { unmatched.push(k); if (f.incorrectConfirmed) newIncorrectConfirmed.push(k); continue; }
    if (o.status === 'ok' && f.status !== 'ok') regressions.push({ fact: k, from: o.status, to: f.status, reasons: f.reasons });
    if (!o.incorrectConfirmed && f.incorrectConfirmed) newIncorrectConfirmed.push(k);
    if (o.status !== 'ok' && f.status === 'ok') fixed.push(k);
  }
  const delta = (x, y) => {
    if (!x || !y) return null;
    const d = {};
    for (const k of ['incorrectConfirmed', 'incorrectNonConfirmed', 'violations', 'trueFactsMissed', 'lineMappingFailures']) if (k in x && k in y) d[k] = y[k] - x[k];
    for (const k of ['confirmed', 'guess', 'unknown']) d[`conf.${k}`] = y.confidence[k] - x.confidence[k];
    for (const k of ['median', 'p90', 'p95', 'max']) d[`headline.${k}`] = y.headline[k] - x.headline[k];
    for (const k of ['fileCount', 'repeatedInLine', 'maxLinesSharingClause']) d[`warnings.${k}`] = y.warnings[k] - x.warnings[k];
    // Phrase deltas (scope: all lines). Only for phrases present with identical text on both sides.
    const xp = x.phrases, yp = y.phrases;
    if (xp && yp) {
      const ids = Object.keys(yp.byPhrase || {}).filter((id) => xp.byPhrase && xp.byPhrase[id] && xp.byPhrase[id].text === yp.byPhrase[id].text);
      for (const id of ids) for (const k of STAT_KEYS) d[`phrase.${id}.${k}`] = yp.byPhrase[id].all[k] - xp.byPhrase[id].all[k];
      const sameSet = ids.length === Object.keys(yp.byPhrase || {}).length && ids.length === Object.keys(xp.byPhrase || {}).length;
      if (sameSet && xp.combined && yp.combined) for (const k of STAT_KEYS) d[`phrase.combined.${k}`] = yp.combined.all[k] - xp.combined.all[k];
    }
    return d;
  };
  const sameLocal = Boolean(base.local && cand.local && base.local.sha256 === cand.local.sha256);
  const localDelta = sameLocal ? delta(base.local, cand.local) : null;
  const localMappingRegressed = Boolean(sameLocal && base.local.lineMapping.ok && !cand.local.lineMapping.ok);
  const aggregateDelta = delta(base.aggregate, cand.aggregate);
  const mappingRegressed = Boolean(aggregateDelta && aggregateDelta.lineMappingFailures > 0);
  return {
    baselineLabel: base.label || '',
    candidateLabel: cand.label || '',
    regressions,
    newIncorrectConfirmed,
    fixed,
    unmatched,
    aggregateDelta,
    localComparable: sameLocal,
    localDelta,
    localMappingRegressed,
    mappingRegressed,
    failed: regressions.length > 0 || newIncorrectConfirmed.length > 0 || localMappingRegressed || mappingRegressed,
  };
}

const strip = (m) => { const { headlineLens, ...rest } = m; return rest; };

async function main() {
  const label = opt('--label') || 'run';
  const outPath = opt('--out');
  const comparePath = opt('--compare');
  const localPath = opt('--local');

  const expected = JSON.parse(fs.readFileSync(path.join(HERE, 'expected.json'), 'utf8'));
  const fixDir = path.join(HERE, 'fixtures');
  const files = fs.readdirSync(fixDir).filter((f) => f.endsWith('.java')).sort();
  for (const f of Object.keys(expected)) if (!files.includes(f)) throw new Error(`fixture error: expected.json names missing fixture ${f}`);
  for (const f of files) if (!expected[f]) throw new Error(`fixture error: fixture ${f} has no entry in expected.json`);

  const full = [];
  for (const file of files) {
    const src = splitLines(fs.readFileSync(path.join(fixDir, file), 'utf8'));
    const r = (await analyze(src.join('\n'))) || {};
    const m = measure(r, src);
    const ids = new Set();
    const facts = expected[file].map((f) => {
      if (ids.has(f.id)) throw new Error(`fixture error: duplicate fact id ${f.id} in ${file}`);
      ids.add(f.id);
      return evalFact(f, r, src, file);
    });
    full.push({ file, ...m, facts });
  }
  const report = {
    schema: 'stage0-bench/2',
    label,
    cases: full.map(strip),
    aggregate: aggregate(full),
  };

  if (localPath) {
    const raw = fs.readFileSync(localPath);
    const src = splitLines(raw.toString('utf8'));
    const r = (await analyze(src.join('\n'))) || {};
    // Aggregate metrics and hash only: no source text, no subtitles.
    report.local = { sha256: crypto.createHash('sha256').update(raw).digest('hex'), ...strip(measure(r, src)) };
  }

  let failed = false;
  if (comparePath) {
    const base = JSON.parse(fs.readFileSync(comparePath, 'utf8'));
    if (base.schema !== report.schema) throw new Error(`fixture error: baseline schema ${base.schema} != ${report.schema} (re-run the baseline with this script)`);
    report.comparison = compare(base, report);
    failed = report.comparison.failed;
  }

  const json = JSON.stringify(report, null, 2) + '\n';
  if (outPath) fs.writeFileSync(outPath, json); else process.stdout.write(json);

  const a = report.aggregate;
  const log = (s) => process.stderr.write(s + '\n');
  const logPhrases = (tag, ph) => {
    const fmt = (s) => `total=${s.total} lines=${s.lines} linesWithRepeat=${s.linesWithRepeat} repeatsBeyondFirst=${s.repeatsBeyondFirst}`;
    const row = (name, e) => log(`[stage0] ${tag} phrase ${name}: all{${fmt(e.all)}} labelled{${fmt(e.labelled)}} unlabelled{${fmt(e.unlabelled)}} inFileWarnings=${e.inFileWarnings}`);
    for (const [id, e] of Object.entries(ph.byPhrase)) row(`${id} ${JSON.stringify(e.text)}`, e);
    row('combined', ph.combined);
  };
  log(`[stage0] ${label}: cases=${a.cases} lineMappingFailures=${a.lineMappingFailures} incorrectConfirmed=${a.incorrectConfirmed} incorrectNonConfirmed=${a.incorrectNonConfirmed} trueFactsMissed=${a.trueFactsMissed}/${a.trueFactsTotal}`);
  log(`[stage0] conf confirmed=${a.confidence.confirmed} guess=${a.confidence.guess} unknown=${a.confidence.unknown} none=${a.confidence.none}; headline median=${a.headline.median} p90=${a.headline.p90} p95=${a.headline.p95} max=${a.headline.max}`);
  logPhrases('fixtures', a.phrases);
  if (PHRASES.length < 2) log('[stage0] note: only one phrase configured; add the longer standard warning string verbatim to phrases.json or via --phrase');
  for (const c of report.cases) for (const f of c.facts) if (f.status !== 'ok') log(`  ${f.status} ${c.file}#${f.id} L${f.line} conf=${f.conf}: ${f.reasons.join('; ')}`);
  if (report.local) {
    const L = report.local;
    log(`[stage0] local: mappingOk=${L.lineMapping.ok} lines=${L.lineMapping.expected} confirmed=${L.confidence.confirmed} unknown=${L.confidence.unknown} headline p95=${L.headline.p95} max=${L.headline.max}`);
    logPhrases('local', L.phrases);
  }
  if (report.comparison) {
    const c = report.comparison;
    log(`[stage0] compare vs ${c.baselineLabel}: regressions=${c.regressions.length} newIncorrectConfirmed=${c.newIncorrectConfirmed.length} fixed=${c.fixed.length}${c.failed ? ' FAILED' : ''}`);
  }
  if (outPath) log(`[stage0] wrote ${outPath}`);
  return failed ? 2 : 0;
}

main().then((code) => { process.exitCode = code; }).catch((e) => {
  process.stderr.write(`[stage0] error: ${e && e.message ? e.message : e}\n`);
  process.exitCode = 1;
});

