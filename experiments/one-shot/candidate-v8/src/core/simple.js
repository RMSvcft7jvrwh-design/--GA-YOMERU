// SQL / HTML / CSS の簡易（行ベース）解析。構文木を使わないため、説明はすべて「推測」扱い。
const clip = (s, max = 40) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > max ? t.slice(0, max - 1) + '…' : t; };

const SQL = [
  [/^SELECT\s+DISTINCT\b\s*(.*)$/i, (m) => `重複を除いて ${clip(m[1]) || '列'} を取り出す（SELECT DISTINCT）`],
  [/^SELECT\b\s*(.*)$/i, (m) => `${m[1].trim() === '*' ? 'すべての列' : clip(m[1]) || '次に書く列'} を取り出す（SELECT）`],
  [/^FROM\b\s*(.*)$/i, (m) => `取り出し元の表: ${clip(m[1])}`],
  [/^WHERE\b\s*(.*)$/i, (m) => `条件 ${clip(m[1])} に合う行だけに絞る`],
  [/^(AND|OR)\b\s*(.*)$/i, (m) => `${m[1].toUpperCase() === 'AND' ? 'かつ' : 'または'}、条件 ${clip(m[2])}`],
  [/^(INNER\s+|LEFT\s+(OUTER\s+)?|RIGHT\s+(OUTER\s+)?|FULL\s+(OUTER\s+)?|CROSS\s+)?JOIN\b\s*(.*)$/i, (m) => `表 ${clip(m[5])} を結合する（${(m[1] || 'INNER ').trim().toUpperCase()} JOIN）`],
  [/^ON\b\s*(.*)$/i, (m) => `結合の条件: ${clip(m[1])}`],
  [/^GROUP\s+BY\b\s*(.*)$/i, (m) => `${clip(m[1])} が同じ行をまとめる（GROUP BY）`],
  [/^HAVING\b\s*(.*)$/i, (m) => `まとめた結果を条件 ${clip(m[1])} で絞る`],
  [/^ORDER\s+BY\b\s*(.*)$/i, (m) => `${clip(m[1])} の順に並べ替える${/\bDESC\b/i.test(m[1]) ? '（DESC: 降順）' : ''}`],
  [/^LIMIT\b\s*(.*)$/i, (m) => `結果を ${clip(m[1])} 件までに制限する`],
  [/^INSERT\s+INTO\b\s*(.*)$/i, (m) => `表 ${clip(m[1])} に行を追加する（INSERT）`],
  [/^VALUES\b\s*(.*)$/i, (m) => `追加する値: ${clip(m[1])}`],
  [/^UPDATE\b\s*(.*)$/i, (m) => `表 ${clip(m[1])} の行を更新する（UPDATE）`],
  [/^SET\b\s*(.*)$/i, (m) => `列の値を設定する: ${clip(m[1])}`],
  [/^DELETE\s+FROM\b\s*(.*)$/i, (m) => `表 ${clip(m[1])} から行を削除する（DELETE。WHERE がなければ全行）`],
  [/^CREATE\s+TABLE\b\s*(IF\s+NOT\s+EXISTS\s+)?(.*)$/i, (m) => `表 ${clip(m[2].replace(/\(.*$/, ''))} を作成する（CREATE TABLE）`],
  [/^CREATE\s+(UNIQUE\s+)?INDEX\b\s*(.*)$/i, (m) => `索引 ${clip(m[2])} を作成する`],
  [/^CREATE\s+VIEW\b\s*(.*)$/i, (m) => `ビュー ${clip(m[1])} を作成する`],
  [/^ALTER\s+TABLE\b\s*(.*)$/i, (m) => `表 ${clip(m[1])} の定義を変更する（ALTER TABLE）`],
  [/^DROP\s+TABLE\b\s*(.*)$/i, (m) => `表 ${clip(m[1])} を削除する（DROP TABLE）`],
  [/^(BEGIN|START\s+TRANSACTION)\b/i, () => 'トランザクション（一連の変更のまとまり）を開始する'],
  [/^COMMIT\b/i, () => 'トランザクションの変更を確定する'],
  [/^ROLLBACK\b/i, () => 'トランザクションの変更を取り消す'],
  [/^UNION(\s+ALL)?\b/i, (m) => `上下の検索結果を縦につなげる（UNION${m[1] ? ' ALL: 重複も残す' : ': 重複は除く'}）`],
  [/^PRIMARY\s+KEY\b\s*(.*)$/i, (m) => `主キー（行を一意に決める列）: ${clip(m[1])}`],
  [/^FOREIGN\s+KEY\b\s*(.*)$/i, (m) => `外部キー（他の表を参照する列）: ${clip(m[1])}`],
  [/^([A-Za-z_]\w*)\s+(INT|INTEGER|BIGINT|SMALLINT|VARCHAR|CHAR|TEXT|DATE|DATETIME|TIMESTAMP|BOOLEAN|DECIMAL|NUMERIC|FLOAT|DOUBLE|REAL)\b(.*)$/i, (m) => `列 ${m[1]}（型 ${m[2].toUpperCase()}${/NOT\s+NULL/i.test(m[3]) ? '、空不可' : ''}${/PRIMARY\s+KEY/i.test(m[3]) ? '、主キー' : ''}）の定義`],
];

const TAGS = {
  html: '文書全体', head: '文書の設定情報', body: '画面に表示する本体', title: 'ページの題名', meta: '文書の付加情報', link: '外部資源との関連付け',
  script: 'スクリプト', style: 'スタイル定義', div: '汎用のまとまり', span: '汎用の文中範囲', p: '段落', a: 'リンク', img: '画像', ul: '箇条書き',
  ol: '番号付きリスト', li: 'リスト項目', table: '表', tr: '表の行', td: '表のセル', th: '表の見出しセル', form: '入力フォーム', input: '入力欄',
  button: 'ボタン', label: '入力欄の見出し', select: '選択肢の入力', option: '選択肢', textarea: '複数行の入力欄', h1: '見出し 1', h2: '見出し 2',
  h3: '見出し 3', h4: '見出し 4', header: 'ヘッダー領域', footer: 'フッター領域', nav: 'ナビゲーション', main: '主要な内容', section: '章・節',
  article: '独立した記事', br: '改行', hr: '区切り線', strong: '強い強調', em: '強調', pre: '整形済みテキスト', code: 'コード片',
};

const PROPS = {
  color: '文字色', background: '背景', 'background-color': '背景色', 'font-size': '文字の大きさ', 'font-family': '書体', 'font-weight': '文字の太さ',
  margin: '外側の余白', padding: '内側の余白', border: '枠線', width: '幅', height: '高さ', display: '表示方法', position: '配置方法',
  top: '上からの位置', left: '左からの位置', right: '右からの位置', bottom: '下からの位置', 'text-align': '文字の横位置', 'line-height': '行の高さ',
  'border-radius': '角の丸み', overflow: 'はみ出しの扱い', opacity: '不透明度', 'z-index': '重なり順', flex: '伸縮の割合', gap: '要素間のすき間',
  'justify-content': '主軸方向の並べ方', 'align-items': '交差軸方向の揃え方', cursor: 'マウスカーソルの形', 'box-sizing': '大きさの計算方法',
  'max-width': '最大幅', 'min-width': '最小幅', 'max-height': '最大の高さ', 'min-height': '最小の高さ', 'text-decoration': '文字の装飾', transition: '変化のアニメーション',
};

function sqlLine(t) {
  if (/^--/.test(t)) return { kind: 'comment', sub: 'コメント（実行されない）' };
  for (const [re, fn] of SQL) { const m = re.exec(t.replace(/;\s*$/, '')); if (m) return { kind: 'stmt', sub: fn(m), conf: 'guess' }; }
  return null;
}

function htmlLine(t) {
  if (/^<!--/.test(t)) return { kind: 'comment', sub: 'コメント（画面には表示されない）' };
  if (/^<!DOCTYPE/i.test(t)) return { kind: 'stmt', sub: 'この文書が HTML であることの宣言', conf: 'guess' };
  let m = /^<\/([A-Za-z][\w-]*)\s*>/.exec(t);
  if (m) return { kind: 'stmt', sub: `${m[1]} 要素${TAGS[m[1].toLowerCase()] ? '（' + TAGS[m[1].toLowerCase()] + '）' : ''}の終わり`, conf: 'guess' };
  m = /^<([A-Za-z][\w-]*)([^>]*)>?/.exec(t);
  if (m) {
    const tag = m[1].toLowerCase(), attrs = [];
    const re = /([\w:-]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/g;
    let a;
    while ((a = re.exec(m[2])) && attrs.length < 4) attrs.push(`${a[1]}=${clip(a[2], 20)}`);
    const known = TAGS[tag];
    return { kind: 'stmt', sub: `${m[1]} 要素${known ? '（' + known + '）' : '（意味は辞書未収録）'}${attrs.length ? '。属性: ' + attrs.join('、') : ''}`, conf: known ? 'guess' : 'unknown' };
  }
  return { kind: 'stmt', sub: `表示される文字: ${clip(t, 40)}`, conf: 'guess' };
}

function cssLine(t, st) {
  if (st.comment || /^\/\*/.test(t)) { st.comment = !/\*\//.test(t); return { kind: 'comment', sub: 'コメント（適用されない）' }; }
  if (/^\}/.test(t)) return { kind: 'close', sub: '指定のまとまりの終わり' };
  let m = /^@media\b(.*)\{?$/.exec(t);
  if (m) return { kind: 'stmt', sub: `画面の条件 ${clip(m[1].replace(/\{$/, ''))} に合うときだけ適用する指定の開始`, conf: 'guess' };
  m = /^@([\w-]+)\b(.*)$/.exec(t);
  if (m) return { kind: 'stmt', sub: `@${m[1]} 規則（${clip(m[2].replace(/[{;]$/, ''), 30)}）`, conf: 'unknown' };
  m = /^([^{}:;]+(?::[\w-]+(\([^)]*\))?)*)\s*\{\s*$/.exec(t) || /^([^{};]+)\{\s*$/.exec(t);
  if (m) return { kind: 'stmt', sub: `セレクタ ${clip(m[1])} に当てはまる要素への指定の開始`, conf: 'guess' };
  m = /^([\w-]+)\s*:\s*([^;]+);?\s*$/.exec(t);
  if (m) {
    const p = PROPS[m[1].toLowerCase()];
    return { kind: 'stmt', sub: p ? `${p}（${m[1]}）を ${clip(m[2], 30)} にする` : `プロパティ ${m[1]} を ${clip(m[2], 30)} にする（意味は辞書未収録）`, conf: p ? 'guess' : 'unknown' };
  }
  return null;
}

export function analyzeSimple(lang, lines) {
  const out = [], structure = [], st = { comment: false };
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i], t = text.trim();
    let r;
    if (!t) r = { kind: 'blank', sub: '' };
    else if (/^[)\]};,]+$/.test(t) && lang !== 'css') r = { kind: 'close', sub: '（閉じ括弧）' };
    else r = lang === 'sql' ? sqlLine(t) : lang === 'html' ? htmlLine(t) : cssLine(t, st);
    if (!r) r = { kind: 'other', sub: '（この行の説明は未対応）', conf: 'unknown' };
    const conf = r.kind === 'stmt' || r.kind === 'other' ? r.conf || 'unknown' : null;
    const ev = conf ? ['簡易解析（行頭の語と辞書の照合。構文木なし）のため確定しない'] : [];
    if (r.kind === 'stmt' && structure.length < 200 && /開始|作成する|取り出す（|追加する（|更新する（|削除する（/.test(r.sub)) structure.push({ name: clip(t, 40), kind: 'block', line: i + 1, endLine: i + 1, container: null, depth: 0 });
    out.push({ n: i + 1, text, sub: r.sub, conf, kind: r.kind, ev, ids: (text.match(/[A-Za-z_][\w-]*/g) || []).slice(0, 20) });
  }
  return { lines: out, structure };
}
