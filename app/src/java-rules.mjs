// Fable 5.2 generated AST rules; Tsumugi completed truncated summary/return and corrected same-line coverage.
const MAX_NODES = 200000, MAX_LINES = 20000, U = '不明';
const clip = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
const fld = (n, f) => { try { return (n && typeof n.childForFieldName === 'function' && n.childForFieldName(f)) || null; } catch { return null; } };
const kids = n => { try { return Array.isArray(n?.namedChildren) ? n.namedChildren : []; } catch { return []; } };
const txt = n => { try { return n ? clip(n.text) : ''; } catch { return ''; } };
const nm = (n, f = 'name') => txt(fld(n, f)) || U;
const hasCall = n => { const s = [n]; let i = 0; while (s.length && i++ < 500) { const x = s.pop(); if (!x) continue; if (x.type === 'method_invocation' || x.type === 'object_creation_expression') return true; for(const k of kids(x)) s.push(k); } return s.length > 0; };
const typeDecl = (label, kind) => n => {
  const sup = txt(fld(n, 'superclass')), itf = txt(fld(n, 'interfaces'));
  return [`${label} ${nm(n)} の宣言${sup ? `(${sup})` : ''}${itf ? `(${itf})` : ''}`, 0.9, kind, nm(n)];
};
const varDecl = (label, kind) => n => {
  const d = fld(n, 'declarator'), name = nm(d), v = fld(d, 'value'), many = kids(n).filter(k => k.type === 'variable_declarator').length > 1;
  const init = !v ? '初期値なし' : hasCall(v) ? `初期化式 ${txt(v)} の結果を代入(呼び出しの効果・戻り値は${U})` : `初期値 ${txt(v)} を代入`;
  return [`宣言上の型 ${nm(n, 'type')} の${label} ${name}${many ? ' ほか' : ''} を宣言、${init}`, v && hasCall(v) ? 0.7 : 0.9, kind, name];
};
const RULES = {
  package_declaration: n => [`パッケージ ${txt(kids(n).find(k => /identifier/.test(k.type))) || U} に属することを宣言`, 0.95],
  import_declaration: n => [`${/^import\s+static\b/.test(txt(n)) ? '静的インポート' : 'インポート'}: ${txt(kids(n).find(k => /identifier/.test(k.type))) || U}${/\*\s*;?$/.test(txt(n)) ? '.*' : ''} を名前で参照可能にする`, 0.95],
  class_declaration: typeDecl('クラス', 'class'),
  interface_declaration: typeDecl('インターフェース', 'interface'),
  enum_declaration: typeDecl('列挙型', 'enum'),
  record_declaration: typeDecl('レコード', 'record'),
  annotation_type_declaration: typeDecl('アノテーション型', 'annotation'),
  method_declaration: n => [`メソッド ${nm(n)} の宣言(宣言上の戻り値型: ${nm(n, 'type')}、引数: ${txt(fld(n, 'parameters')) || '()'})。処理内容は名前からは推測しません`, 0.9, 'method', nm(n)],
  constructor_declaration: n => [`コンストラクタ ${nm(n)} の宣言(引数: ${txt(fld(n, 'parameters')) || '()'})`, 0.9, 'constructor', nm(n)],
  field_declaration: varDecl('フィールド', 'field'),
  local_variable_declaration: varDecl('ローカル変数', 'variable'),
  if_statement: n => [`if 文: 条件 ${nm(n, 'condition')} が真のとき直後の文を実行${fld(n, 'alternative') ? '(偽のときは else 側)' : ''}`, 0.9],
  for_statement: n => [`for 文: 条件 ${txt(fld(n, 'condition')) || '(省略)'} が真の間、本体を繰り返す`, 0.9],
  enhanced_for_statement: n => [`拡張 for 文: ${nm(n, 'value')} の各要素を宣言上の型 ${nm(n, 'type')} の変数 ${nm(n)} に入れて繰り返す`, 0.9],
  while_statement: n => [`while 文: 条件 ${nm(n, 'condition')} が真の間、本体を繰り返す`, 0.9],
  do_statement: n => [`do-while 文: 本体を一度実行し、条件 ${nm(n, 'condition')} が真の間繰り返す`, 0.9],
  switch_expression: n => [`switch: ${nm(n, 'condition')} の値で分岐`, 0.85],
  try_statement: () => ['try 文: 例外を処理するためのブロック。catch / finally があればその規則に従う', 0.85],
  try_with_resources_statement: () => ['try-with-resources 文: リソースを宣言し、終了時に自動で close される', 0.85],
  catch_clause: n => [`catch 節: ${txt(kids(n)[0]) || U} に一致する例外を捕捉`, 0.85],
  finally_clause: () => ['finally 節: try 文から通常または例外で抜ける際の処理', 0.9],
  throw_statement: n => [`throw 文: ${txt(kids(n)[0]) || U} を例外として送出`, 0.85],
  break_statement: () => ['break 文: ループまたは switch を抜ける', 0.9],
  continue_statement: () => ['continue 文: ループの次の反復へ進む', 0.9],
  return_statement: n => { const e = kids(n)[0]; return [e ? `return 文: 式 ${txt(e)} の値を呼び出し元へ返す${hasCall(e) ? `(式中の呼び出しの効果は${U})` : ''}` : 'return 文: 値を返さずメソッドを終了', e && hasCall(e) ? 0.7 : 0.9]; },
  assignment_expression: n => { const r = fld(n, 'right'), op = txt(fld(n, 'operator')) || '='; return [`代入(${op}): ${nm(n, 'left')} に右辺 ${txt(r) || U} の値を${op === '=' ? '代入' : '演算して代入'}${r && hasCall(r) ? `(右辺の呼び出しの効果は${U})` : ''}`, r && hasCall(r) ? 0.7 : 0.9]; },
  update_expression: n => [`${txt(n)}: 変数を 1 ${/\+\+/.test(txt(n)) ? '増やす' : '減らす'}`, 0.85],
  method_invocation: n => { const o = txt(fld(n, 'object')); return [`メソッド呼び出し: ${o ? o + '.' : ''}${nm(n)}${txt(fld(n, 'arguments')) || '()'} を呼び出す。効果は${U}(API の動作は構文からは判断できず、名前からも推測しません)`, 0.4]; },
  object_creation_expression: n => [`new 式: 型 ${nm(n, 'type')} のインスタンスを生成(コンストラクタの効果は${U})`, 0.6],
  line_comment: () => ['行コメント(実行されません)', 0.95],
  block_comment: n => [/^\/\*\*/.test(txt(n)) ? 'ドキュメントコメント(実行されません)' : 'ブロックコメント(実行されません)', 0.95],
  comment: () => ['コメント(実行されません)', 0.95],
};
export function explainJava(root, text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const rows = lines.map((source, i) => ({ line: i + 1, source, subtitle: '', confidence: 0 }));
  const symbols = [], locked = new Set(), count = {}, descriptions = new Map();
  let visited = 0, errors = 0, truncated = lines.length > MAX_LINES;
  const rowOf = (n, k) => { const r = n?.[k]?.row; return Number.isInteger(r) && r >= 0 ? r : -1; };
  const stack = root && typeof root === 'object' ? [root] : [];
  while (stack.length) {
    if (visited++ >= MAX_NODES) { truncated = true; break; }
    const n = stack.pop();
    if (!n || typeof n !== 'object') continue;
    const type = String(n.type ?? ''), r = rowOf(n, 'startPosition'), end = Math.max(r, rowOf(n, 'endPosition'));
    if (type === 'ERROR' || n.isMissing === true) {
      errors++;
      for (let i = Math.max(r, 0); i <= end && i < rows.length && i - r < 2000; i++) {
        rows[i].subtitle = `${U}(構文エラーのため解析できません)`; rows[i].confidence = 0; locked.add(i);
      }
    } else if (Object.prototype.hasOwnProperty.call(RULES, type) && r >= 0 && r < rows.length) {
      let res = null;
      try { res = RULES[type](n); } catch { res = [U, 0]; }
      count[type] = (count[type] || 0) + 1;
      if (res[2]) symbols.push({ name: res[3] || U, line: r + 1, kind: res[2] });
      if (!locked.has(r)) {
        const parts = descriptions.get(r) || [];
        if (!parts.includes(res[0])) {
          if (parts.length < 4) {
            parts.push(res[0]); descriptions.set(r, parts);
            rows[r].subtitle = parts.join(' / ');
            rows[r].confidence = parts.length === 1 ? res[1] : Math.min(rows[r].confidence,res[1]);
          } else if (!rows[r].subtitle.endsWith(' / その他の構文あり')) rows[r].subtitle += ' / その他の構文あり';
        }
      }
      if (/comment/.test(type)) for (let i = r + 1; i <= end && i < rows.length && i - r < 2000; i++)
        if (!locked.has(i) && !rows[i].subtitle) { rows[i].subtitle = 'コメント(続き)'; rows[i].confidence = 0.95; }
    }
    const c = kids(n);
    for (let i = c.length - 1; i >= 0; i--) stack.push(c[i]);
  }
  for (const [i, row] of rows.entries()) {
    if (row.subtitle || locked.has(i)) continue;
    const s = row.source.trim();
    if (!s) { row.confidence = 1; continue; }
    if (/^\}?\s*else\b/.test(s)) { row.subtitle = 'else 節: 上の if の条件が偽のときに実行'; row.confidence = 0.7; }
    else if (/^[{}();,\s]+$/.test(s)) {
      row.subtitle = s.includes('{') && s.includes('}') ? 'ブロックの区切り' : s.includes('{') ? 'ブロックの開始' : s.includes('}') ? 'ブロックの終了' : '文の区切り';
      row.confidence = 0.9;
    } else if (/^@\w/.test(s)) { row.subtitle = `アノテーション ${clip(s)}(効果は${U})`; row.confidence = 0.4; }
    else { row.subtitle = stack.length || truncated ? `${U}(解析上限のため未解析)` : `${U}(前の行からの続き、または未対応の構文)`; row.confidence = 0; }
  }
  const summary = [
    `型宣言: ${symbols.filter(s => ['class','interface','enum','record'].includes(s.kind)).length}件`,
    `メソッド・コンストラクタ宣言: ${symbols.filter(s => ['method','constructor'].includes(s.kind)).length}件`,
    `構文エラー・欠落ノード: ${errors}件`,
    ...(truncated ? ['解析上限に達しました。一部は未解析です。'] : []),
    '構文に基づく概要です。実行結果や設計意図は不明です。'
  ];
  return {rows,summary,symbols};
}
