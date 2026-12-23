// メインスレッドの UI。DOM はすべて createElement と textContent で構築し、入力をマークアップとして解釈しない。
// 入力・解析結果・設定は変数（メモリ）にしか置かず、永続ストレージは使わない。
import { LIMITS } from './core/limits.js';
import { LANG_LABELS } from './core/detect.js';
import { searchApi } from './core/dict-api.js';
import { explainIdentifier, searchWords } from './core/identifiers.js';

const $ = (id) => document.getElementById(id);
const CONF_LABEL = { confirmed: '確', guess: '推', unknown: '不' };
const CONF_LONG = { confirmed: '確定（構文・仕様、または解決済みの定義・参照・辞書に根拠あり）', guess: '推測（名前や不完全な文脈に基づく候補）', unknown: '不明（情報不足・未対応）' };
const KIND_LABEL = { class: 'クラス', interface: 'インターフェース', enum: '列挙型', function: '関数', method: 'メソッド', constructor: 'コンストラクタ', block: 'まとまり' };

const state = { worker: null, seq: 0, pending: new Map(), result: null, project: null, hitRow: null };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = String(text);
  return e;
}
function badge(conf) {
  return el('span', `badge c-${conf}`, CONF_LABEL[conf] || '?');
}
function setStatus(text, cls) {
  const s = $('status');
  s.textContent = text || '';
  s.className = 'status' + (cls ? ' ' + cls : '');
}
function setBusy(text) {
  $('busy').hidden = !text;
  if (text) $('busy-text').textContent = text;
}

// ---- ワーカー ----
function startWorker() {
  const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  w.onmessage = (ev) => {
    const m = ev.data || {};
    if (m.progress) { if (!$('busy').hidden) $('busy-text').textContent = m.progress; return; }
    const p = state.pending.get(m.id);
    if (!p) return;
    state.pending.delete(m.id);
    clearTimeout(p.timer);
    if (m.ok) p.resolve(m.result); else p.reject(new Error(m.error || '失敗しました'));
  };
  w.onerror = () => resetWorker('解析処理でエラーが発生したため中断しました（このブラウザが未対応の可能性があります）');
  state.worker = w;
}
function resetWorker(reason) {
  if (state.worker) state.worker.terminate();
  state.worker = null;
  for (const p of state.pending.values()) { clearTimeout(p.timer); p.reject(new Error(reason)); }
  state.pending.clear();
  state.project = null;
}
function call(cmd, payload, timeoutMs, transfer) {
  if (!state.worker) startWorker();
  const id = ++state.seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (state.pending.has(id)) resetWorker(`時間制限（${Math.round(timeoutMs / 1000)} 秒）を超えたため中断しました。入力を小さくして試してください`);
    }, timeoutMs);
    state.pending.set(id, { resolve, reject, timer });
    state.worker.postMessage({ id, cmd, ...payload }, transfer || []);
  });
}
async function run(label, fn) {
  setBusy(label);
  setStatus('');
  try {
    await fn();
  } catch (err) {
    setStatus(err && err.message ? err.message : '失敗しました', 'err');
  } finally {
    setBusy('');
  }
}

// ---- 表示 ----
function showView(name) {
  $('view-input').hidden = name !== 'input';
  $('view-reader').hidden = name !== 'reader';
}
function closePanel() { $('panel').hidden = true; $('panel-body').textContent = ''; }
function openPanel(title) {
  $('panel-title').textContent = title;
  const body = $('panel-body');
  body.textContent = '';
  $('panel').hidden = false;
  return body;
}
function linkButton(text, fn) {
  const b = el('button', 'link', text);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
}
function jumpTo(line) {
  showView('reader');
  const row = document.getElementById('L' + line);
  if (!row) return;
  if (state.hitRow) state.hitRow.classList.remove('hit');
  row.classList.add('hit');
  state.hitRow = row;
  row.scrollIntoView({ block: 'center' });
}
async function openProjectFile(path, line) {
  if (state.result && state.result.path === path) { if (line) jumpTo(line); return; }
  await run('ファイルを解析中…', async () => {
    const r = await call('openFile', { path, lang: '' }, LIMITS.analyzeTimeoutMs);
    renderResult(r.result);
    if (line) jumpTo(line);
  });
}
// 同じファイル内の行、または（ZIP 読込時の）別ファイルの行へ移動する。
function goTo(x) {
  if (x.file && state.project) openProjectFile(x.file, x.line); else if (x.line) jumpTo(x.line);
}

function renderResult(r) {
  state.result = r;
  state.hitRow = null;
  $('file-title').textContent = r.path || '（貼り付けたコード）';
  $('lang-override').value = r.detection.method === '手動指定' && r.lang !== 'unknown' ? r.lang : '';
  const d = r.detection;
  $('det-info').textContent = `言語: ${r.langLabel}（${d.method}${d.confidence === 'low' ? '・不確実' : d.confidence === 'none' ? '・判定不能' : ''}）`;
  const s = r.stats;
  $('stats').textContent = `全 ${s.total} 行／説明対象 ${s.meaningful} 行（確 ${s.confirmed}・推 ${s.guess}・不 ${s.unknown}）`;
  const w = $('warn');
  w.hidden = !r.warnings.length;
  w.textContent = r.warnings.join('\n');
  const rows = $('rows');
  rows.textContent = '';
  const frag = document.createDocumentFragment();
  for (const l of r.lines) {
    const row = el('div', `row k-${l.kind}${l.kind === 'err' ? ' err' : ''}`);
    row.id = 'L' + l.n;
    row.dataset.n = String(l.n);
    row.appendChild(el('span', 'ln', l.n));
    row.appendChild(el('pre', 'src', l.text === '' ? ' ' : l.text));
    const sub = el('div', 'sub');
    if (l.conf) sub.appendChild(badge(l.conf));
    sub.appendChild(document.createTextNode(l.headline || l.sub));
    row.appendChild(sub);
    frag.appendChild(row);
  }
  rows.appendChild(frag);
  showView('reader');
  closePanel();
  window.scrollTo(0, 0);
}

function showLineDetail(n) {
  const r = state.result;
  const l = r && r.lines[n - 1];
  if (!l) return;
  const body = openPanel(`L${l.n} の詳細`);
  body.appendChild(el('pre', null, l.text));
  const p = el('p');
  if (l.conf) p.appendChild(badge(l.conf));
  p.appendChild(document.createTextNode(l.sub || '（説明なし）'));
  body.appendChild(p);
  if (l.conf) body.appendChild(el('p', 'muted small', `確度: ${CONF_LONG[l.conf]}`));
  if (l.parts && l.parts.length) {
    body.appendChild(el('h3', null, '確定・推測の内訳'));
    const ul = el('ul');
    for (const x of l.parts) { const li = el('li'); li.appendChild(badge(x.conf)); li.appendChild(document.createTextNode(x.text)); ul.appendChild(li); }
    body.appendChild(ul);
  }
  if (l.jump && l.jump.length) {
    body.appendChild(el('h3', null, '関連する場所'));
    const ul = el('ul');
    for (const x of l.jump) { const li = el('li'); li.appendChild(linkButton(x.label, () => goTo(x))); ul.appendChild(li); }
    body.appendChild(ul);
  }
  if (l.ev && l.ev.length) {
    body.appendChild(el('h3', null, '根拠'));
    const ul = el('ul');
    for (const e of l.ev) ul.appendChild(el('li', null, e));
    body.appendChild(ul);
  }
  if (l.ids && l.ids.length) {
    body.appendChild(el('h3', null, 'この行の識別子'));
    const refs = l.refs || {};
    const amb = l.amb || [];
    const ul = el('ul');
    for (const name of l.ids) {
      const li = el('li');
      li.appendChild(el('strong', null, name));
      const defs = (r.defs || []).filter((x) => x.name === name);
      const resolved = Object.prototype.hasOwnProperty.call(refs, name) ? refs[name] : null;
      // この行で解決できた定義を先頭に。それ以外の同名定義は「候補」として推測扱いにする。
      const ordered = defs.slice().sort((a, b) => (a.line === resolved ? -1 : b.line === resolved ? 1 : 0));
      for (const df of ordered.slice(0, 4)) {
        li.appendChild(document.createTextNode(' '));
        const kl = KIND_LABEL[df.kind] || df.kind;
        if (df.line === l.n) {
          li.appendChild(badge('confirmed'));
          li.appendChild(linkButton(`${kl}の定義（この行）`, () => jumpTo(df.line)));
        } else if (resolved !== null ? df.line === resolved : defs.length === 1 && !amb.includes(name)) {
          li.appendChild(badge('confirmed'));
          li.appendChild(linkButton(`${kl}の定義 L${df.line}`, () => jumpTo(df.line)));
        } else {
          li.appendChild(badge('guess'));
          li.appendChild(linkButton(`同名の${kl}定義 L${df.line}（この行の参照先とは限らない）`, () => jumpTo(df.line)));
        }
      }
      const decl = (r.decls || []).filter((x) => x.name === name && x.line <= l.n).pop();
      if (decl) {
        li.appendChild(document.createTextNode(' '));
        li.appendChild(badge(decl.conf || 'guess'));
        li.appendChild(linkButton(`直近の宣言 L${decl.line}${decl.type ? '（' + decl.type + '）' : ''}`, () => jumpTo(decl.line)));
      }
      const g = explainIdentifier(name);
      if (g.known) {
        const d = el('div', 'indent1 small');
        d.appendChild(badge('guess'));
        d.appendChild(document.createTextNode(`名前からの推測: ${g.reading}（命名者の意図とは限りません）`));
        li.appendChild(d);
      }
      li.appendChild(document.createTextNode(' '));
      li.appendChild(linkButton('参照を探す', () => showSearch(name)));
      ul.appendChild(li);
    }
    body.appendChild(ul);
  }
}

// HTML 用の概要: ページ構成の要約・参照関係の指摘・読み込むファイル・ID 一覧・構造ツリー。
function showHtmlOverview(r, body) {
  const h = r.overview.html, s = r.stats, c = h.counts || {};
  body.appendChild(el('p', 'small muted', 'HTML を上から読んで組み立てた構造です。スクリプトを動かした結果や、CSS による見た目の変化は含みません（どちらも実行・読み込みをしていません）。'));
  body.appendChild(el('h3', null, '集計'));
  body.appendChild(el('p', null, `言語 ${r.langLabel}／全 ${s.total} 行／説明対象 ${s.meaningful} 行（確定 ${s.confirmed}・推測 ${s.guess}・不明 ${s.unknown}）／空行 ${s.blank}・コメント ${s.comment}`));
  body.appendChild(el('p', null, `要素 ${c.elements || 0}・リンク ${c.links || 0}・画像 ${c.images || 0}・フォーム ${c.forms || 0}・見出し ${c.headings || 0}`));
  const section = (title, items, render, empty, cap = 200) => {
    body.appendChild(el('h3', null, `${title}（${items.length}）`));
    if (!items.length) { body.appendChild(el('p', 'muted small', empty)); return; }
    const ul = el('ul');
    for (const it of items.slice(0, cap)) { const li = el('li'); render(li, it); ul.appendChild(li); }
    body.appendChild(ul);
    if (items.length > cap) body.appendChild(el('p', 'muted small', `件数が多いため、先頭 ${cap} 件までを表示しています。`));
  };
  section('ページの構成（上から順）', h.outline, (li, x) => {
    if (x.depth) li.className = 'indent' + Math.min(x.depth, 3);
    li.appendChild(badge(x.conf));
    li.appendChild(linkButton(`${x.label}  L${x.line}`, () => jumpTo(x.line)));
  }, 'ヘッダー・メニュー・セクションなど、構成の目印になる要素は見つかりませんでした。');
  section('参照関係・構造の確認（指摘）', h.issues, (li, x) => {
    li.appendChild(badge(x.conf));
    li.appendChild(document.createTextNode(x.text + ' '));
    li.appendChild(linkButton(`L${x.line}`, () => jumpTo(x.line)));
  }, 'リンク先・ラベル・ID・閉じタグに問題は見つかりませんでした。');
  section('読み込むファイル・埋め込み', h.resources, (li, x) => {
    li.appendChild(el('span', 'tag', x.kind));
    li.appendChild(linkButton(`L${x.line}`, () => jumpTo(x.line)));
    li.appendChild(document.createTextNode(` ${x.ref}（${x.note}） `));
    if (x.file && state.project) li.appendChild(linkButton('開く', () => openProjectFile(x.file, 1)));
  }, '外部の CSS・JavaScript・埋め込みページの指定はありません。');
  section('ID の一覧（リンクやラベルの結び付け先）', r.defs || [], (li, d) => {
    li.appendChild(linkButton(`#${d.name}  L${d.line}${d.endLine > d.line ? '–' + d.endLine : ''}`, () => jumpTo(d.line)));
  }, 'id 属性を持つ要素はありません。');
  section('HTML 構造ツリー', h.tree, (li, x) => {
    li.appendChild(linkButton(`${'　'.repeat(Math.min(x.depth, 12))}${x.label}  L${x.line}`, () => jumpTo(x.line)));
  }, '要素がありません。', 800);
}

function showOverview() {
  const r = state.result;
  const body = openPanel('全体概要');
  if (!r) { body.appendChild(el('p', null, 'まだ解析結果がありません。')); return; }
  if (r.overview && r.overview.html) { showHtmlOverview(r, body); return; }
  const o = r.overview, s = r.stats;
  body.appendChild(el('p', 'small muted', 'ここに示すのは静的に読み取れた構造だけです。業務上の目的や実行時の経路は分かりません。'));
  body.appendChild(el('h3', null, '集計'));
  const c = o.counts || {};
  body.appendChild(el('p', null, `言語 ${r.langLabel}／全 ${s.total} 行／説明対象 ${s.meaningful} 行（確定 ${s.confirmed}・推測 ${s.guess}・不明 ${s.unknown}）／空行 ${s.blank}・コメント ${s.comment}`));
  body.appendChild(el('p', null, `クラス等 ${c.class || 0}・関数/メソッド ${c.function || 0}・分岐 ${(c.if || 0) + (c.switch || 0)}・繰り返し ${c.loop || 0}・例外処理 ${c.try || 0}`));
  const section = (title, items, render, empty) => {
    body.appendChild(el('h3', null, `${title}（${items.length}）`));
    if (!items.length) { body.appendChild(el('p', 'muted small', empty)); return; }
    const ul = el('ul');
    for (const it of items.slice(0, 150)) { const li = el('li'); render(li, it); ul.appendChild(li); }
    body.appendChild(ul);
  };
  section('構造（定義）', o.structure, (li, d) => {
    if (d.container) li.className = 'indent1';
    li.appendChild(el('span', 'tag', KIND_LABEL[d.kind] || d.kind));
    li.appendChild(linkButton(`${d.container ? d.container + '.' : ''}${d.name}  L${d.line}${d.endLine > d.line ? '–' + d.endLine : ''}`, () => jumpTo(d.line)));
  }, '定義は見つかりませんでした。');
  section('処理順（最上位の文を上から）', o.order, (li, x) => {
    li.appendChild(linkButton(`L${x.line}`, () => jumpTo(x.line)));
    li.appendChild(document.createTextNode(' ' + x.text));
  }, '最上位の文はありません。');
  section('追跡できた呼び出し関係', o.calls, (li, x) => {
    li.appendChild(document.createTextNode(`${x.from} → ${x.to} `));
    for (const ln of x.lines.slice(0, 4)) li.appendChild(linkButton(`L${ln}`, () => jumpTo(ln)));
    if (x.defLine) li.appendChild(linkButton(`定義 L${x.defLine}`, () => jumpTo(x.defLine)));
  }, 'ファイル内の定義に結び付いた呼び出しはありません。');
  section('import', o.imports, (li, x) => {
    li.appendChild(linkButton(`L${x.line}`, () => jumpTo(x.line)));
    li.appendChild(document.createTextNode(` ${x.module}${x.local && x.local !== x.module ? ' → ' + x.local : ''}`));
  }, 'import はありません。');
  section('未解決（動作を断定していない名前）', o.unresolved, (li, x) => {
    li.appendChild(badge('unknown'));
    li.appendChild(document.createTextNode(`${x.name}（${x.reason}） `));
    for (const ln of x.lines.slice(0, 4)) li.appendChild(linkButton(`L${ln}`, () => jumpTo(ln)));
    li.appendChild(linkButton('検索', () => showSearch(x.name.split('.').pop())));
  }, '未解決の名前はありません。');
  if (r.links) {
    section('ファイル間の対応（プロジェクト内）', r.links, (li, x) => {
      li.appendChild(badge(x.conf));
      li.appendChild(document.createTextNode(`${x.name}: ${x.note} `));
      if (x.file) li.appendChild(linkButton(`開く${x.line ? ' L' + x.line : ''}`, () => openProjectFile(x.file, x.line)));
    }, 'ファイル間で対応付けできた名前はありません。');
  }
  if (r.errors && r.errors.length) {
    section('構文エラーの範囲', r.errors, (li, x) => li.appendChild(linkButton(`L${x.line}${x.endLine > x.line ? '–' + x.endLine : ''}`, () => jumpTo(x.line))), '');
  }
}

function showSearch(initial) {
  const body = openPanel('検索（端末内のみ）');
  body.appendChild(el('p', 'small muted', '検索語は端末の外へ送信されません。辞書・このファイル・読み込んだプロジェクトの中だけを探します。'));
  const input = el('input');
  input.type = 'search';
  input.placeholder = '関数名・型名・変数名';
  input.autocapitalize = 'off';
  input.spellcheck = false;
  input.value = initial || '';
  body.appendChild(input);
  const out = el('div');
  body.appendChild(out);
  let token = 0;
  const doSearch = async () => {
    const q = input.value.trim();
    const mine = ++token;
    out.textContent = '';
    if (!q) return;
    const r = state.result;
    const head = (t) => out.appendChild(el('h3', null, t));
    const none = () => out.appendChild(el('p', 'muted small', '該当なし'));
    if (r) {
      head('このファイルの定義（同名が複数ある場合、どれが参照されるかは行ごとに異なります）');
      const defs = (r.defs || []).filter((d) => d.name.toLowerCase().includes(q.toLowerCase())).slice(0, 30);
      if (!defs.length) none();
      const ul = el('ul');
      for (const d of defs) { const li = el('li'); li.appendChild(badge('confirmed')); li.appendChild(linkButton(`${KIND_LABEL[d.kind] || d.kind} ${d.container ? d.container + '.' : ''}${d.name}  L${d.line}`, () => jumpTo(d.line))); ul.appendChild(li); }
      out.appendChild(ul);
      head('このファイルでの出現（参照）');
      const refs = r.lines.filter((l) => l.ids && l.ids.includes(q)).slice(0, 60);
      if (!refs.length) none();
      const ul2 = el('ul');
      for (const l of refs) { const li = el('li'); li.appendChild(linkButton(`L${l.n}`, () => jumpTo(l.n))); li.appendChild(document.createTextNode(' ' + l.text.trim().slice(0, 80))); ul2.appendChild(li); }
      out.appendChild(ul2);
    }
    head('API 辞書（収録分のみ。同名でも型が違えば別物です）');
    const apis = searchApi(q, r && ['java', 'javascript', 'python'].includes(r.lang) ? r.lang : undefined);
    if (!apis.length) none();
    const ul3 = el('ul');
    for (const a of apis.slice(0, 20)) { const li = el('li'); li.appendChild(el('strong', null, a.label)); li.appendChild(el('div', 'indent1', a.text)); ul3.appendChild(li); }
    out.appendChild(ul3);
    head('識別子の辞書（名前からの推測）');
    const g = explainIdentifier(q);
    const words = searchWords(q, 8);
    if (!g.known && !words.length) none();
    if (g.known) { const p = el('p'); p.appendChild(badge('guess')); p.appendChild(document.createTextNode(g.reading)); out.appendChild(p); }
    const ul4 = el('ul');
    for (const w of words) ul4.appendChild(el('li', null, `${w.part}: ${w.meaning}`));
    out.appendChild(ul4);
    if (state.project) {
      head('プロジェクト全体');
      const wait = out.appendChild(el('p', 'muted small', '検索中…'));
      try {
        const pr = await call('search', { query: q }, LIMITS.analyzeTimeoutMs);
        if (mine !== token) return;
        wait.remove();
        if (!pr.defs.length && !pr.refs.length) none();
        const ul5 = el('ul');
        for (const d of pr.defs) { const li = el('li'); li.appendChild(el('span', 'tag', '定義')); li.appendChild(linkButton(`${d.name}（${KIND_LABEL[d.kind] || d.kind}） ${d.file} L${d.line}`, () => openProjectFile(d.file, d.line))); ul5.appendChild(li); }
        for (const f of pr.refs) { const li = el('li'); li.appendChild(el('span', 'tag', '出現')); li.appendChild(linkButton(`${f.file} L${f.line}`, () => openProjectFile(f.file, f.line))); li.appendChild(document.createTextNode(' ' + f.text.slice(0, 70))); ul5.appendChild(li); }
        out.appendChild(ul5);
        if (pr.truncated) out.appendChild(el('p', 'muted small', '件数が多いため途中までを表示しています。出現は文字の一致によるもので、コメントや文字列も含みます。'));
      } catch (err) {
        wait.textContent = err && err.message ? err.message : '検索に失敗しました';
      }
    }
  };
  let timer = null;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(doSearch, 250); });
  if (initial) doSearch();
}

function showFiles() {
  const body = openPanel('プロジェクトのファイル');
  const p = state.project;
  if (!p) { body.appendChild(el('p', null, 'ZIP を読み込むと、ここにファイル一覧が出ます。')); return; }
  body.appendChild(el('p', 'small muted', `読込 ${p.files.length} 件／スキップ ${p.skippedCount} 件／索引対象外 ${p.notIndexed} 件`));
  const ul = el('ul');
  for (const f of p.files) {
    const li = el('li');
    li.appendChild(linkButton(f.path, () => openProjectFile(f.path)));
    li.appendChild(el('span', 'tag', f.lang ? LANG_LABELS[f.lang] || f.lang : '説明なし'));
    ul.appendChild(li);
  }
  body.appendChild(ul);
  if (p.skipped.length) {
    body.appendChild(el('h3', null, '読み込まなかったもの'));
    const ul2 = el('ul');
    for (const s of p.skipped.slice(0, 100)) ul2.appendChild(el('li', 'small', `${s.path}（${s.reason}）`));
    body.appendChild(ul2);
  }
}

function showSettings() {
  const body = openPanel('表示設定（保存されません）');
  const rows = $('rows');
  const group = (title, options, current, apply) => {
    body.appendChild(el('h3', null, title));
    const d = el('div', 'formrow');
    for (const [value, label] of options) {
      const b = el('button', value === current() ? 'primary' : null, label);
      b.type = 'button';
      b.addEventListener('click', () => { apply(value); showSettings(); });
      d.appendChild(b);
    }
    body.appendChild(d);
  };
  group('長い行', [['wrap', '折り返す'], ['scroll', '横スクロール']], () => rows.dataset.wrap, (v) => { rows.dataset.wrap = v; });
  group('文字サイズ', [['s', '小'], ['m', '中'], ['l', '大']], () => rows.dataset.size, (v) => { rows.dataset.size = v; });
  const cur = () => document.documentElement.style.getPropertyValue('--codew') || '50%';
  group('原文の列幅', [['40%', '40%'], ['50%', '50%'], ['60%', '60%']], cur, (v) => { document.documentElement.style.setProperty('--codew', v); });
  body.appendChild(el('h3', null, 'このアプリについて'));
  body.appendChild(el('p', 'small', 'コードは端末内だけで解析し、実行・保存・送信をしません。説明は静的解析と同梱辞書によるもので、「推」「不」の行は断定していません。ライセンスは同梱の licenses フォルダを参照してください。'));
}

const SAMPLE = [
  'import java.util.ArrayList;',
  'import java.util.List;',
  '',
  'public class Cart {',
  '    private List<String> items = new ArrayList<>();',
  '',
  '    // 商品を追加する',
  '    public void add(String name) {',
  '        if (name == null || name.isEmpty()) {',
  '            return;',
  '        }',
  '        items.add(name);',
  '    }',
  '',
  '    public int count() {',
  '        return items.size();',
  '    }',
  '',
  '    public void reset(Object other) {',
  '        items.clear();',
  '        other.clear();',
  '    }',
  '',
  '    public static void main(String[] args) {',
  '        Cart cart = new Cart();',
  '        cart.add("apple");',
  '        for (int i = 0; i < 3; i++) {',
  '            System.out.println(cart.count());',
  '        }',
  '    }',
  '}',
].join('\n');

function clearAll() {
  resetWorker('消去しました');
  state.result = null;
  state.project = null;
  state.hitRow = null;
  $('src-text').value = '';
  $('file-input').value = '';
  $('rows').textContent = '';
  $('file-title').textContent = '';
  $('det-info').textContent = '';
  $('stats').textContent = '';
  $('warn').hidden = true;
  $('warn').textContent = '';
  closePanel();
  showView('input');
  setBusy('');
  setStatus('入力と解析結果をメモリから消去しました。', 'ok');
}

function bind() {
  $('btn-input').addEventListener('click', () => { closePanel(); showView('input'); });
  $('btn-overview').addEventListener('click', showOverview);
  $('btn-search').addEventListener('click', () => showSearch(''));
  $('btn-files').addEventListener('click', showFiles);
  $('btn-settings').addEventListener('click', showSettings);
  $('btn-clear').addEventListener('click', clearAll);
  $('panel-close').addEventListener('click', closePanel);
  $('btn-cancel').addEventListener('click', () => {
    resetWorker('取り消しました（読み込み済みの ZIP も破棄されました）');
    setBusy('');
  });
  $('btn-sample').addEventListener('click', () => { $('src-text').value = SAMPLE; $('lang-select').value = ''; });
  $('btn-analyze').addEventListener('click', () => {
    const text = $('src-text').value;
    if (!text.trim()) { setStatus('コードを貼り付けてください。', 'err'); return; }
    if (text.length > LIMITS.maxTextChars) { setStatus(`入力が大きすぎます（上限 ${LIMITS.maxTextChars} 文字）。`, 'err'); return; }
    run('解析中…', async () => {
      state.project = null;
      const r = await call('analyze', { text, lang: $('lang-select').value, path: '' }, LIMITS.analyzeTimeoutMs);
      renderResult(r.result);
    });
  });
  $('file-input').addEventListener('change', () => {
    const file = $('file-input').files && $('file-input').files[0];
    if (!file) return;
    const zip = /\.zip$/i.test(file.name);
    if (file.size > (zip ? LIMITS.zipMaxBytes : LIMITS.zipMaxFileBytes)) {
      setStatus(`ファイルが大きすぎます（上限 ${zip ? Math.floor(LIMITS.zipMaxBytes / 1048576) + 'MB' : Math.floor(LIMITS.zipMaxFileBytes / 1024) + 'KB'}）。`, 'err');
      return;
    }
    run(zip ? 'ZIP を読み込み中…' : '解析中…', async () => {
      const buffer = await file.arrayBuffer();
      const r = await call('loadFile', { name: file.name, buffer, lang: zip ? '' : $('lang-select').value }, zip ? LIMITS.zipTimeoutMs : LIMITS.analyzeTimeoutMs, [buffer]);
      if (r.kind === 'zip') {
        state.project = { files: r.files, skipped: r.skipped, skippedCount: r.skippedCount, notIndexed: r.notIndexed };
        renderResult(r.result);
        setStatus(`ZIP を読み込みました（${r.files.length} ファイル、スキップ ${r.skippedCount} 件）。「ファイル」から切り替えられます。`, 'ok');
      } else {
        state.project = null;
        renderResult(r.result);
      }
    });
  });
  $('lang-override').addEventListener('change', () => {
    if (!state.result) return;
    const lang = $('lang-override').value;
    run('言語を変えて解析し直しています…', async () => {
      const r = await call('relang', { lang }, LIMITS.analyzeTimeoutMs);
      renderResult(r.result);
    });
  });
  $('rows').addEventListener('click', (ev) => {
    const sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length > 0) return;
    let t = ev.target;
    while (t && t !== ev.currentTarget && !(t.classList && t.classList.contains('row'))) t = t.parentNode;
    if (t && t.dataset && t.dataset.n) showLineDetail(Number(t.dataset.n));
  });
}

function registerSw() {
  const info = $('offline-state');
  if (!('serviceWorker' in navigator)) { info.textContent = 'この環境ではオフライン用キャッシュを使えません。'; return; }
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
    info.textContent = 'オフライン利用の準備ができました（アプリ資産のみキャッシュ）。';
  }).catch(() => {
    info.textContent = 'オフライン用キャッシュを登録できませんでした（オンラインでは利用できます）。';
  });
}

bind();
showView('input');
registerSw();
