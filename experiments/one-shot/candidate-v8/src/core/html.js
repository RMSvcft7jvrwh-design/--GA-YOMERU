// HTML 構造解析。入力を文字列として 1 回走査し、行番号つきの木を作って日本語字幕にする。
// 入力は実行も描画もしない。URL は文字列として分類するだけで、どこにも問い合わせない。
import { splitIdentifier } from './identifiers.js';

const clip = (s, max = 40) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > max ? t.slice(0, max - 1) + '…' : t; };
const RANK = { confirmed: 0, guess: 1, unknown: 2 };
const worst = (list) => list.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'confirmed');
const push = (map, k, v) => { if (!map.has(k)) map.set(k, []); map.get(k).push(v); };
const MAX_DEPTH = 400;

const VOID = new Set('area base br col embed hr img input link meta source track wbr param'.split(' '));
const RAWTEXT = new Set(['script', 'style', 'textarea', 'title']);
const OPTIONAL_END = new Set('html head body li p dt dd option optgroup tr td th thead tbody tfoot colgroup caption rp rt'.split(' '));
const P_CLOSERS = new Set('address article aside blockquote details div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr main nav ol p pre section table ul'.split(' '));
const LABELABLE = new Set(['input', 'select', 'textarea', 'button', 'meter', 'output', 'progress']);
const DISABLEABLE = new Set(['button', 'input', 'select', 'textarea']);
const IDREFS = ['for', 'form', 'list', 'aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-owns', 'popovertarget', 'headers'];
// 属性が HTML 標準で効果を持つ要素。ここにない要素に書かれていれば「効果なし」と述べる。
const FORM_CTRL = ['button', 'input', 'select', 'textarea', 'fieldset', 'output', 'object'];
const APPLIES = {
  disabled: ['button', 'input', 'select', 'textarea', 'optgroup', 'option', 'fieldset', 'link'],
  required: ['input', 'select', 'textarea'], readonly: ['input', 'textarea'], checked: ['input'], selected: ['option'],
  multiple: ['input', 'select'], placeholder: ['input', 'textarea'], open: ['details', 'dialog'],
  form: FORM_CTRL, method: ['form'], action: ['form'], novalidate: ['form'],
};

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', hellip: '…', mdash: '—', ndash: '–', yen: '¥', laquo: '«', raquo: '»', times: '×' };
const decode = (s) => (s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, g) => {
  if (g[0] === '#') {
    const n = g[1] === 'x' || g[1] === 'X' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
    return n > 0 && n < 0x110000 && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : m;
  }
  const k = g.toLowerCase();
  return Object.prototype.hasOwnProperty.call(ENT, k) ? ENT[k] : m;
}));

// ---- 要素辞書: タグ|名詞|文（{t} は「…という」の差し込み位置。文が空のものは個別処理）----
const TAG_RAW = `
html|ページ全体|ここからページ全体が始まります。
head|ページの設定情報|画面には表示されない、ページの設定情報（題名・文字コード・読み込むファイルなど）をまとめます。
body|ページ本体|ここから、画面に表示されるページ本体が始まります。
title|ページの題名|
meta|ページの付加情報|
link|外部ファイルとの関連付け|
script|スクリプト|
style|CSS|ここに見た目の指定（CSS）を直接書きます。
base|基準 URL|
noscript|スクリプト無効時の内容|JavaScript が使えない環境でだけ表示する内容を書きます。
header|ヘッダー|ページやまとまりの先頭部分（ヘッダー）を作ります。ロゴやメニューを置くことが多い場所です。
footer|フッター|ページやまとまりの末尾部分（フッター）を作ります。
main|メインコンテンツ|このページの中心となる内容（メインコンテンツ）の領域を作ります。
nav|メニュー|
section|セクション|ひとまとまりの話題を表すセクション（章・節）を作ります。
article|記事|それだけで内容が完結するまとまり（記事）を作ります。
aside|補足欄|本筋から少し離れた補足情報（サイドバーなど）の領域を作ります。
address|連絡先|連絡先情報を表す領域を作ります。
hgroup|見出しのまとまり|見出しと副題をひとまとめにします。
search|検索領域|検索や絞り込みのための領域を作ります。
h1|見出し|
h2|見出し|
h3|見出し|
h4|見出し|
h5|見出し|
h6|見出し|
div|グループ|特別な意味を持たない、まとめ用のグループ（div）を作ります。
span|文中の範囲|{t}文の一部を囲む範囲（span）を作ります。それ自体に意味はなく、装飾や目印のために使います。
p|段落|{t}段落を作ります。
a|リンク|
img|画像|
ul|箇条書きリスト|箇条書き（順番なし）のリストを作ります。
ol|番号付きリスト|番号付き（順番あり）のリストを作ります。
li|リストの項目|{t}リストの項目を作ります。
dl|用語と説明のリスト|用語とその説明を並べるリストを作ります。
dt|用語|{t}説明される側の用語（項目名）を作ります。
dd|用語の説明|{t}直前の用語に対する説明を作ります。
menu|操作のリスト|操作項目を並べるリストを作ります。
table|表|表を作ります。
caption|表の題名|{t}表の題名を作ります。
thead|表の見出し部分|表の見出し行をまとめる部分を作ります。
tbody|表の本体部分|表のデータ行をまとめる部分を作ります。
tfoot|表の末尾部分|表の合計などを置く末尾部分を作ります。
tr|表の行|表の横 1 行を作ります。
th|見出しセル|{t}表の見出しセルを作ります。
td|セル|{t}表のセル（ます目）を作ります。
colgroup|列のグループ|表の列をまとめて扱うための指定です。
col|列の指定|表の列に対する指定です。
form|フォーム|
input|入力欄|
button|ボタン|
label|ラベル|
select|選択メニュー|選択肢の中から選ぶ入力欄（プルダウン）を作ります。
option|選択肢|{t}選択肢を作ります。
optgroup|選択肢のグループ|選択肢をグループ分けします。
textarea|複数行の入力欄|複数行の文章を入力できる欄を作ります。
fieldset|入力項目のグループ|関連する入力項目をひとまとめにする枠を作ります。
legend|グループの題名|{t}入力項目グループの題名を作ります。
datalist|入力候補の一覧|入力欄に出す入力候補の一覧を用意します。
output|結果の表示欄|計算や操作の結果を表示する欄を作ります。
progress|進み具合のバー|作業の進み具合を示すバーを作ります。
meter|量のメーター|決まった範囲の中の量を示すメーターを作ります。
details|折りたたみ|
summary|折りたたみの見出し|
dialog|ダイアログ|画面の上に重ねて表示するダイアログ（対話用の小窓）を作ります。open 属性がなければ最初は表示されず、開くには JavaScript などの操作が必要です。
figure|図表|画像や図表などを、その説明文とひとまとめにする領域（figure）を作ります。
figcaption|図表の説明文|{t}図表の説明文（キャプション）を作ります。
picture|画像の出し分け|画面幅などの条件に応じて画像を出し分けるための入れ物（picture）を作ります。中の source を上から順に調べ、合うものがなければ img の画像を使います。
source|メディアの候補|
template|ひな形|画面には表示されないひな形（template）を作ります。JavaScript が複製して使うための部品置き場です。
slot|差し込み口|部品の中に外から内容を差し込むための場所を作ります。
canvas|描画領域|JavaScript で図や絵を描くための描画領域（canvas）を作ります。何が描かれるかはスクリプト次第で、このファイルからは分かりません。
svg|SVG 画像|線や図形で描く画像（SVG）をここに直接書きます。
math|数式|数式（MathML）をここに直接書きます。
video|動画プレーヤー|
audio|音声プレーヤー|
track|字幕トラック|動画・音声に付ける字幕などのテキストを指定します。
iframe|埋め込み枠|
embed|埋め込みコンテンツ|外部のコンテンツを埋め込む枠を作ります。
object|埋め込みオブジェクト|外部のコンテンツを埋め込む枠を作ります。
param|埋め込みの設定|埋め込みオブジェクトへの設定値です。
map|画像内リンクの定義|画像の上にリンク領域を定義します。
area|画像内のリンク領域|画像の一部をリンクにする領域を定義します。
strong|強い強調|{t}重要な部分として強く強調します。
em|強調|{t}強調します。
b|太字|{t}注意を引くために太字にします。
i|斜体|{t}用語や声の調子を区別するために斜体にします。
u|下線|{t}下線を付けます。
s|取り消し線|{t}もう正しくない内容として取り消し線を付けます。
small|注釈|{t}細目・注釈として小さめの扱いにします。
mark|ハイライト|{t}目立つようにハイライトします。
br|改行|ここで改行します。
hr|区切り線|話題の区切りを表す線を入れます。
wbr|改行可能位置|長い語の途中で改行してよい位置を示します。
blockquote|引用文|ほかからの引用文のまとまりを作ります。
q|短い引用|{t}短い引用として表します。
cite|作品名|{t}作品や出典の題名を表します。
code|コード|{t}プログラムのコードとして表示します。
pre|整形済みテキスト|空白や改行を書いたとおりに表示する領域を作ります。
kbd|キー入力|{t}キーボードからの入力を表します。
samp|出力例|{t}プログラムの出力例を表します。
var|変数|{t}変数名を表します。
sub|下付き文字|{t}下付き文字にします。
sup|上付き文字|{t}上付き文字にします。
abbr|略語|{t}略語を表します。
time|日時|{t}日付や時刻を表します。
del|削除された部分|{t}削除された内容を表します。
ins|追加された部分|{t}追加された内容を表します。
dfn|定義する用語|{t}ここで定義する用語を表します。
ruby|ふりがな付きの文字|ふりがな（ルビ）付きの文字を作ります。
rt|ふりがな|{t}ふりがなを指定します。
rp|ふりがな用の括弧|ふりがな非対応の環境向けの括弧です。
bdi|文字方向の分離|文字の向きを周囲から切り離します。
bdo|文字方向の指定|文字の向きを指定します。
data|機械向けの値つき文字|{t}機械が読める値を添えた文字を表します。
`;
const TAGS = {};
for (const line of TAG_RAW.split('\n')) { const p = line.split('|'); if (p.length >= 3) TAGS[p[0]] = [p[1], p.slice(2).join('|')]; }

const SVG_PARTS = { path: '自由な線や形', circle: '円', rect: '四角形', line: '直線', polyline: '折れ線', polygon: '多角形', ellipse: '楕円', g: '図形のグループ', defs: '再利用する部品の定義', use: '定義済み部品の再利用', text: '文字', tspan: '文字の一部', symbol: '再利用する図形', lineargradient: '直線状のグラデーション', radialgradient: '円状のグラデーション', stop: 'グラデーションの色の位置', clippath: '切り抜き範囲', mask: 'マスク', image: '画像', foreignobject: 'HTML の埋め込み', title: '図の題名', desc: '図の説明文', style: 'CSS', script: 'スクリプト', a: 'リンク' };

const INPUTS = { text: '1 行の文字入力欄', email: 'メールアドレスの入力欄', tel: '電話番号の入力欄', password: 'パスワードの入力欄（入力した文字は伏せて表示されます）', number: '数値の入力欄', date: '日付の入力欄', time: '時刻の入力欄', 'datetime-local': '日付と時刻の入力欄', month: '年月の入力欄', week: '週の入力欄', checkbox: 'チェックボックス（オン・オフを選ぶ部品）', radio: 'ラジオボタン（同じ name の中から 1 つだけ選ぶ部品）', submit: '送信ボタン', reset: '入力内容を最初の状態に戻すボタン', button: 'ボタン（押したときの動作は JavaScript で決まります）', hidden: '画面には表示されない隠しデータ', file: 'ファイルを選ぶ入力欄', search: '検索語の入力欄', url: 'URL の入力欄', range: 'つまみを動かして数値を選ぶスライダー', color: '色を選ぶ入力欄', image: '画像を使った送信ボタン' };
const LANGS = { ja: '日本語', en: '英語', zh: '中国語', ko: '韓国語', fr: 'フランス語', de: 'ドイツ語', es: 'スペイン語', it: 'イタリア語', pt: 'ポルトガル語' };
const ROLES = { button: 'ボタン', navigation: 'ナビゲーション', banner: 'ページ共通のヘッダー', main: 'メインコンテンツ', contentinfo: 'ページ共通のフッター', dialog: 'ダイアログ', tablist: 'タブの並び', tab: 'タブ', tabpanel: 'タブの中身', alert: '重要なお知らせ', img: '画像', presentation: '意味を持たない飾り', none: '意味を持たない飾り', search: '検索', list: 'リスト', listitem: 'リストの項目', menu: 'メニュー', menuitem: 'メニュー項目', region: '領域', complementary: '補足', form: 'フォーム', link: 'リンク', heading: '見出し', status: '状態表示', group: 'グループ', switch: 'オン・オフのスイッチ', checkbox: 'チェックボックス', radio: 'ラジオボタン' };
const EVENTS = { click: 'クリック', submit: '送信', change: '変更', input: '入力', load: '読み込み完了', keydown: 'キーを押した', keyup: 'キーを離した', mouseover: 'マウスが乗った', mouseout: 'マウスが離れた', mouseenter: 'マウスが乗った', mouseleave: 'マウスが離れた', focus: 'フォーカスが当たった', blur: 'フォーカスが外れた', scroll: 'スクロール', touchstart: 'タッチ開始', resize: '画面サイズ変更', error: 'エラー' };

// クラス名・ID の単語 → 役割の推測（常に「推測」扱い）
const ROLE_WORDS = { hero: 'メインビジュアル', kv: 'メインビジュアル', mainvisual: 'メインビジュアル', mv: 'メインビジュアル', nav: 'メニュー', navigation: 'メニュー', menu: 'メニュー', gnav: 'メニュー', header: 'ヘッダー', footer: 'フッター', logo: 'ロゴ', btn: 'ボタン', button: 'ボタン', cta: '行動を促すボタン', card: 'カード', product: '商品', products: '商品一覧', item: '項目', items: '項目一覧', list: '一覧', faq: 'よくある質問', qa: '質問と回答', question: '質問', answer: '回答', access: 'アクセス', map: '地図', contact: 'お問い合わせ', form: 'フォーム', reserve: '予約', reservation: '予約', booking: '予約', price: '料金', pricing: '料金', plan: 'プラン', flow: '流れ', how: '利用方法・流れ', step: '手順', steps: '手順', about: '紹介', concept: 'コンセプト', news: 'お知らせ', info: '案内', gallery: '写真集', slider: 'スライド表示', carousel: 'スライド表示', modal: '重ねて出す画面', wrapper: '外枠', wrap: '外枠', container: '幅を整える入れ物', inner: '内側の入れ物', content: '内容', contents: '内容', main: 'メイン', sidebar: 'サイドバー', side: 'サイド', title: '見出し', heading: '見出し', ttl: '見出し', lead: '導入文', text: '文章', txt: '文章', desc: '説明', description: '説明', img: '画像', image: '画像', photo: '写真', icon: 'アイコン', thumb: '小さな画像', thumbnail: '小さな画像', link: 'リンク', sns: 'SNS', social: 'SNS', copyright: '著作権表示', section: 'セクション', sec: 'セクション', voice: 'お客様の声', review: 'レビュー', reviews: 'レビュー', feature: '特長', features: '特長', service: 'サービス', staff: 'スタッフ', company: '会社情報', shop: '店舗', store: '店舗', cart: 'カート', search: '検索', login: 'ログイン', signup: '会員登録', tab: 'タブ', tabs: 'タブ', accordion: '開閉式の領域', breadcrumb: 'パンくずリスト', pagination: 'ページ送り', banner: 'バナー', campaign: 'キャンペーン', recruit: '採用', blog: 'ブログ', article: '記事', post: '記事', profile: 'プロフィール', message: 'メッセージ', schedule: '予定', calendar: 'カレンダー', table: '表', grid: '格子状の並び', row: '横並びの行', col: '列', column: '列', box: '箱', block: 'ブロック', area: '領域', group: 'グループ', hamburger: '開閉ボタン', toggle: '切り替え', drawer: '引き出しメニュー', mobile: 'スマホ用', sp: 'スマホ用', pc: 'PC用', desktop: 'PC用', tablet: 'タブレット用', experience: '体験', intro: '導入', submit: '送信', email: 'メール', mail: 'メール', tel: '電話', phone: '電話', address: '住所' };
const WRAP_ONLY = /^(外枠|幅を整える入れ物|内側の入れ物)+$/;
const NO_GUESS = new Set(['html', 'head', 'meta', 'link', 'script', 'style', 'title', 'br', 'hr', 'base']);
const CAPTIONED = { details: 'summary', figure: 'figcaption', fieldset: 'legend', table: 'caption' };
const HEADED = new Set(['section', 'article', 'aside', 'form', 'dialog']);
const GUESSABLE = new Set(['div', 'section', 'article', 'aside', 'ul', 'ol', 'li', 'form', 'figure', 'span', 'p', 'table', 'dl', 'dialog']);

// ---- 字句解析（タグ 1 個を読む）----
function readTag(text, i) {
  const n = text.length;
  let j = i + 1;
  while (j < n && !/[\s/>]/.test(text[j])) j++;
  const tag = text.slice(i + 1, j).toLowerCase();
  const attrs = [];
  let selfClose = false, broken = false;
  for (;;) {
    while (j < n && (text[j] === '/' || /\s/.test(text[j]))) { if (text[j] === '/' && text[j + 1] === '>') selfClose = true; j++; }
    if (j >= n) { broken = true; break; }
    if (text[j] === '>') { j++; break; }
    if (text[j] === '<') { broken = true; break; }
    const as = j;
    while (j < n && !/[\s=><\/]/.test(text[j])) j++;
    if (j === as) j++;
    const name = text.slice(as, j).toLowerCase();
    let k = j;
    while (k < n && /\s/.test(text[k])) k++;
    let value = '';
    if (text[k] === '=') {
      k++;
      while (k < n && /\s/.test(text[k])) k++;
      const q = text[k];
      if (q === '"' || q === "'") {
        const e = text.indexOf(q, k + 1);
        if (e < 0) { let e2 = k + 1; while (e2 < n && text[e2] !== '\n' && text[e2] !== '>') e2++; value = text.slice(k + 1, e2); j = e2; broken = true; }
        else { value = text.slice(k + 1, e); j = e + 1; }
      } else { let e = k; while (e < n && !/[\s>]/.test(text[e])) e++; value = text.slice(k, e); j = e; }
    }
    if (name && name[0] !== '=' && attrs.length < 200) attrs.push({ name, value, s: as });
  }
  return { tag, attrs, selfClose, broken, e: j };
}

// ---- 構造解析: 位置つきの木とイベント列を作る ----
export function parseHtml(text) {
  const starts = [0];
  for (let p = text.indexOf('\n'); p >= 0; p = text.indexOf('\n', p + 1)) starts.push(p + 1);
  const lineOf = (off) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= off) lo = m; else hi = m - 1; } return lo + 1; };
  const root = { tag: '#root', attrs: new Map(), attrList: [], children: [], parent: null, line: 0, depth: -1 };
  const stack = [root], els = [], events = [], unclosed = [];
  const n = text.length;
  let i = 0, rawEl = null;
  const top = () => stack[stack.length - 1];
  // 今の位置が SVG / MathML の中か。foreignObject の中は HTML に戻る。
  const inForeign = () => {
    for (let k = stack.length - 1; k > 0; k--) {
      const t = stack[k];
      if (t.tag === 'svg' || t.tag === 'math') return true;
      if (t.tag === 'foreignobject' && t.foreign) return false;
    }
    return false;
  };
  const pop = (how, line) => {
    const el = stack.pop();
    el.closed = how;
    if (how === 'unclosed') { el.closedAt = line || null; unclosed.push(el); }
    return el;
  };
  const autoClose = (...tags) => {
    if (top().tag === 'p' && top().parent && tags.includes(top().parent.tag)) pop('implied');
    if (tags.includes(top().tag)) pop('implied');
  };
  const implied = (tag) => {
    if (P_CLOSERS.has(tag) && top().tag === 'p') pop('implied');
    if (tag === 'li') autoClose('li');
    else if (tag === 'dt' || tag === 'dd') autoClose('dt', 'dd');
    else if (tag === 'option') autoClose('option');
    else if (tag === 'optgroup') { autoClose('option'); autoClose('optgroup'); }
    else if (tag === 'td' || tag === 'th') autoClose('td', 'th');
    else if (tag === 'tr') { autoClose('td', 'th'); autoClose('tr'); }
    else if (tag === 'tbody' || tag === 'thead' || tag === 'tfoot') { autoClose('td', 'th'); autoClose('tr'); autoClose('tbody', 'thead', 'tfoot'); }
    else if (tag === 'body') autoClose('head');
  };
  const addText = (s, e, kind) => {
    const raw = text.slice(s, e);
    if (!raw.trim()) return;
    const parent = top();
    if (kind === 'raw') { parent.rawText = raw.slice(0, 400000); parent.rawLine = lineOf(s); } else parent.children.push({ text: decode(raw) });
    let line = lineOf(s);
    for (const seg of raw.split('\n')) { if (seg.trim()) events.push({ type: kind, line, text: decode(seg.trim()), parent }); line++; }
  };
  const closeTag = (tag, line) => {
    let k = stack.length - 1;
    while (k > 0 && stack[k].tag !== tag) k--;
    if (k === 0) { events.push({ type: 'stray', line, tag }); return; }
    while (stack.length - 1 > k) pop(OPTIONAL_END.has(top().tag) ? 'implied' : 'unclosed', line);
    const el = pop('tag');
    el.endLine = line;
    events.push({ type: 'close', el, line });
  };

  while (i < n) {
    if (rawEl) {
      const re = new RegExp('</' + rawEl.tag + '(?![a-z0-9-])', 'gi');
      re.lastIndex = i;
      const m = re.exec(text);
      const end = m ? m.index : n;
      addText(i, end, rawEl.tag === 'script' || rawEl.tag === 'style' ? 'raw' : 'text');
      i = end; rawEl = null;
      continue;
    }
    if (text[i] !== '<') { let e = text.indexOf('<', i); if (e < 0) e = n; addText(i, e, 'text'); i = e; continue; }
    if (text.startsWith('<!--', i)) {
      const c = text.indexOf('-->', i + 4);
      const e = c < 0 ? n : c + 3;
      events.push({ type: 'comment', line: lineOf(i), endLine: lineOf(Math.max(i, e - 1)) });
      i = e;
      continue;
    }
    const c = text[i + 1] || '';
    if (c === '!' || c === '?') {
      const g = text.indexOf('>', i);
      const e = g < 0 ? n : g + 1;
      const body = text.slice(i, Math.min(e, i + 200));
      if (/^<!doctype/i.test(body)) events.push({ type: 'doctype', line: lineOf(i), text: body });
      else events.push({ type: 'comment', line: lineOf(i), endLine: lineOf(Math.max(i, e - 1)) });
      i = e;
      continue;
    }
    if (c === '/' && /[a-z]/i.test(text[i + 2] || '')) {
      const gt = text.indexOf('>', i), lt = text.indexOf('<', i + 1);
      const e = gt >= 0 && (lt < 0 || gt < lt) ? gt + 1 : lt < 0 ? n : lt;
      const tag = (/^[^\s/>]+/.exec(text.slice(i + 2, Math.min(e, i + 80))) || [''])[0].toLowerCase();
      closeTag(tag, lineOf(i));
      i = e;
      continue;
    }
    if (!/[a-z]/i.test(c)) { let e = text.indexOf('<', i + 1); if (e < 0) e = n; addText(i, e, 'text'); i = e; continue; }
    const tk = readTag(text, i);
    const tag = tk.tag, line = lineOf(i);
    const fg = inForeign();
    if (!fg) implied(tag);
    const isForeign = fg || tag === 'svg' || tag === 'math';
    const par = top();
    const el = { tag, attrs: new Map(), attrList: [], children: [], parent: par, depth: stack.length - 1, line, tagEndLine: lineOf(Math.max(i, tk.e - 1)), endLine: null, closed: null, foreign: isForeign, broken: tk.broken, inTpl: par.tag === 'template' || !!par.inTpl };
    for (const a of tk.attrs) {
      if (el.attrs.has(a.name)) continue;
      el.attrs.set(a.name, decode(a.value));
      el.attrList.push({ name: a.name, line: lineOf(a.s) });
    }
    par.children.push(el);
    els.push(el);
    events.push({ type: 'open', el, line });
    i = tk.e;
    if ((VOID.has(tag) && !isForeign) || (tk.selfClose && isForeign) || stack.length > MAX_DEPTH) {
      el.closed = 'void';
      el.endLine = el.tagEndLine;
    } else {
      stack.push(el);
      // SVG / MathML の中の title・textarea は生テキストではない。script・style は安全側で読み飛ばす。
      if (RAWTEXT.has(tag) && (!isForeign || tag === 'script' || tag === 'style')) rawEl = el;
    }
  }
  while (stack.length > 1) pop(OPTIONAL_END.has(top().tag) ? 'implied' : 'unclosed', null);
  return { root, els, events, unclosed };
}

// ---- 木の補助 ----
function find(el, pred, limit = 100000) {
  const st = el.children.slice().reverse();
  let seen = 0;
  while (st.length && seen < limit) {
    const c = st.pop();
    if (c.tag === undefined) continue;
    seen++;
    if (pred(c)) return c;
    for (let k = c.children.length - 1; k >= 0; k--) st.push(c.children[k]);
  }
  return null;
}
function findAll(el, pred, cap = 2000) {
  const out = [], st = el.children.slice().reverse();
  while (st.length && out.length < cap) {
    const c = st.pop();
    if (c.tag === undefined) continue;
    if (pred(c)) out.push(c);
    for (let k = c.children.length - 1; k >= 0; k--) st.push(c.children[k]);
  }
  return out;
}
function textOf(el) {
  let s = '';
  const st = el.children.slice().reverse();
  while (st.length && s.length < 160) {
    const c = st.pop();
    if (c.text !== undefined) s += c.text + ' ';
    else if (c.tag !== 'script' && c.tag !== 'style') for (let k = c.children.length - 1; k >= 0; k--) st.push(c.children[k]);
  }
  return s.replace(/\s+/g, ' ').trim();
}
const hasAncestor = (el, tag) => { for (let p = el.parent; p; p = p.parent) if (p.tag === tag) return true; return false; };
const classes = (el) => (el.attrs.get('class') || '').split(/\s+/).filter(Boolean);
const directText = (el) => el.children.some((c) => c.text !== undefined && c.text.trim());

function urlInfo(v) {
  const s = String(v || '').trim();
  if (!s) return { kind: 'empty' };
  if (s[0] === '#') { let id = s.slice(1); try { id = decodeURIComponent(id); } catch { /* そのまま使う */ } return { kind: 'hash', id }; }
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(s);
  const scheme = m ? m[1].toLowerCase() : '';
  if (s.startsWith('//') || scheme === 'http' || scheme === 'https') return { kind: 'external', host: clip(s.replace(/^[a-z0-9+.-]*:?\/\//i, '').split(/[/?#]/)[0], 40) };
  if (scheme === 'mailto') return { kind: 'mail', to: clip(s.slice(7).split('?')[0], 40) };
  if (scheme === 'tel') return { kind: 'tel', to: clip(s.slice(4), 24) };
  if (scheme === 'javascript') return { kind: 'js' };
  if (scheme === 'data') return { kind: 'data' };
  if (scheme) return { kind: 'other', scheme };
  return { kind: 'relative', path: s.split(/[?#]/)[0] };
}
// ZIP 内の相対参照を解決する。undefined=照合できない（ZIP なし・対象外の種類・<base> あり）、null=見つからない。
function resolveRel(A, ref) {
  if (!A.files || A.base) return undefined;
  let p = String(ref).split(/[?#]/)[0];
  if (!/\.(css|js|mjs|html?|json)$/i.test(p)) return undefined;
  try { p = decodeURIComponent(p); } catch { /* そのまま使う */ }
  const base = p.startsWith('/') ? [] : String(A.path || '').split('/').slice(0, -1);
  for (const seg of p.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { if (!base.length) return null; base.pop(); } else base.push(seg);
  }
  const out = base.join('/');
  return A.files.has(out) ? out : null;
}

function roleGuess(el) {
  const tryName = (name, from) => {
    const out = [];
    for (const w of splitIdentifier(name)) { const m = ROLE_WORDS[w]; if (m && !out.includes(m)) out.push(m); }
    return out.length ? { text: out.slice(0, 3).join(''), from: `${from}「${clip(name, 30)}」` } : null;
  };
  const id = el.attrs.get('id');
  let g = id ? tryName(id, 'ID ') : null;
  if (!g) for (const c of classes(el).slice(0, 4)) { g = tryName(c, 'クラス名 '); if (g) break; }
  return g;
}
// 中のリンクがすべて「#…」形式か。<base> があると実際の宛先がページ内とは限らないので false。
function navInPage(el, A) {
  if (A && A.base) return false;
  const links = findAll(el, (x) => x.tag === 'a' && x.attrs.has('href'), 200);
  return links.length > 0 && links.every((x) => (x.attrs.get('href') || '').trim()[0] === '#');
}
// 要素の役割名。終了タグの字幕とページ構成の要約に使う。
function roleOf(el, A) {
  const C = (text) => ({ text, conf: 'confirmed', why: 'HTML の要素の意味' });
  const tag = el.tag, known = !!TAGS[tag], noun = known ? TAGS[tag][0] : `<${tag}> 要素`;
  const aria = (el.attrs.get('aria-label') || '').trim();
  if (aria) return { text: clip(aria, 30), conf: 'confirmed', why: 'aria-label 属性の値' };
  if (tag === 'nav') return C((hasAncestor(el, 'header') ? 'ヘッダー内の' : hasAncestor(el, 'footer') ? 'フッター内の' : '') + (navInPage(el, A) ? 'ページ内メニュー' : 'メニュー'));
  if (CAPTIONED[tag]) {
    const c = el.children.find((x) => x.tag === CAPTIONED[tag]);
    const t = c ? textOf(c) : '';
    if (t) return { text: `「${clip(t, 24)}」の${noun}`, conf: 'confirmed', why: `中の <${CAPTIONED[tag]}> の文章` };
  }
  if (HEADED.has(tag)) {
    const h = find(el, (x) => /^h[1-6]$/.test(x.tag), 80);
    const t = h ? textOf(h) : '';
    if (t) return { text: `「${clip(t, 24)}」の${noun}`, conf: 'guess', why: `中にある見出し（L${h.line}）の文章から` };
  }
  if (GUESSABLE.has(tag)) {
    const g = roleGuess(el);
    if (g) return { text: tag === 'form' && !g.text.includes('フォーム') ? g.text + 'フォーム' : g.text, conf: 'guess', why: `${g.from}から` };
  }
  if (tag === 'div' || tag === 'span' || !known) return { text: `L${el.line} から始まった${noun}`, conf: 'confirmed', why: '開始タグと終了タグの対応', plain: true };
  return C(noun);
}
// id の参照先（文書内で最初の要素）。template の中からの参照は、template 内の同じ id を先に見る。
const idTarget = (A, el, id) => { const l = (el.inTpl && A.tplById.get(id)) || A.byId.get(id); return l ? l[0] : null; };
// form 属性の参照先。form 要素を指すときだけフォームに属する。
function formRef(A, el, v) {
  const c = idTarget(A, el, v), q = `「${clip(v, 24)}」`;
  if (c && c.tag === 'form') return { form: c, text: `form 属性により、id${q}のフォーム（L${c.line}）に属します。` };
  if (c) return { form: null, text: `form 属性が指す id${q}の要素（L${c.line} の <${clip(c.tag, 16)}>）は form 要素ではないため、どのフォームにも属しません。` };
  return { form: null, text: `form 属性が指す id${q}の要素がこのファイル内に見つからないため、どのフォームにも属しません。` };
}
const formOf = (el, A) => {
  if (el.attrs.has('form')) return formRef(A, el, el.attrs.get('form')).form;
  for (let p = el.parent; p; p = p.parent) if (p.tag === 'form') return p;
  return null;
};
// button の type は、reset / button 以外（無指定・無効な値を含む）なら送信ボタン。
const isSubmit = (el) => {
  const ty = (el.attrs.get('type') || '').toLowerCase();
  return (el.tag === 'button' && ty !== 'reset' && ty !== 'button') || (el.tag === 'input' && (ty === 'submit' || ty === 'image'));
};
const isLabelable = (el) => LABELABLE.has(el.tag) && !(el.tag === 'input' && (el.attrs.get('type') || '').toLowerCase() === 'hidden');
// 無効の原因になっている要素（自身、または disabled の fieldset）。無効でなければ null。
function disabledBy(el) {
  if (!DISABLEABLE.has(el.tag)) return null;
  if (el.attrs.has('disabled')) return el;
  for (let p = el.parent, c = el; p; c = p, p = p.parent) {
    if (p.tag === 'fieldset' && p.attrs.has('disabled') && p.children.find((x) => x.tag === 'legend') !== c) return p;
  }
  return null;
}

// ---- CSS / JS の走査（文字列として読むだけ）----
function scanCss(text, file, base, out) {
  const src = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const stack = [];
  let start = 0, line = base;
  const lineAt = [];
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\n') { line++; continue; }
    if (ch === '{') {
      const pre = src.slice(start, i).trim();
      const ctx = stack.length ? stack[stack.length - 1] : null;
      if (ctx && (ctx.rule || ctx.skip)) stack.push({ skip: true });
      else if (pre[0] === '@') stack.push(/^@(media|supports|container|layer)\b/i.test(pre) ? { media: pre.replace(/\s+/g, ' ') } : { skip: true });
      else {
        let media = '';
        for (const s of stack) if (s.media && /^@(media|container)/i.test(s.media)) media = s.media;
        const startLine = line - (src.slice(start, i).split('\n').length - 1) + (src.slice(start, i).match(/^\s*/)[0].split('\n').length - 1);
        if (pre && out.length < 5000) out.push({ file, line: startLine, sel: pre.replace(/\s+/g, ' '), media });
        stack.push({ rule: true });
      }
      start = i + 1;
    } else if (ch === '}') { stack.pop(); start = i + 1; }
    else if (ch === ';') { const ctx = stack.length ? stack[stack.length - 1] : null; if (!ctx || ctx.media) start = i + 1; }
  }
  return lineAt;
}
function cssSubjects(sel) {
  const out = [];
  for (const part of sel.split(',')) {
    const last = part.replace(/\[[^\]]*\]/g, '').replace(/::?[\w-]+(\([^)]*\))?/g, '').trim().split(/[\s>+~]+/).pop() || '';
    const cls = (last.match(/\.(-?[_a-zA-Z][\w-]*)/g) || []).map((x) => x.slice(1));
    const id = (/#(-?[_a-zA-Z][\w-]*)/.exec(last) || [])[1] || '';
    const tag = (/^[a-zA-Z][\w-]*/.exec(last) || [''])[0].toLowerCase();
    if (id || cls.length) out.push({ id, cls, tag });
  }
  return out;
}
function scanJs(text, file, base, out) {
  const vars = new Map();
  const lines = text.split('\n');
  for (let k = 0; k < lines.length && out.length < 4000; k++) {
    const ln = lines[k];
    if (ln.length > 2000) continue;
    const keys = [];
    let m;
    const r1 = /getElementById\(\s*(['"`])([^'"`]+)\1/g;
    while ((m = r1.exec(ln))) keys.push('i:' + m[2]);
    const r2 = /querySelector(?:All)?\(\s*(['"`])([^'"`]+)\1/g;
    while ((m = r2.exec(ln))) for (const x of m[2].match(/[#.][\w-]+/g) || []) keys.push((x[0] === '#' ? 'i:' : 'c:') + x.slice(1));
    const r3 = /getElementsByClassName\(\s*(['"`])([^'"`]+)\1/g;
    while ((m = r3.exec(ln))) for (const x of m[2].split(/\s+/).filter(Boolean)) keys.push('c:' + x);
    const ev = /\.addEventListener\(\s*(['"`])([\w-]+)\1/.exec(ln);
    const dv = /(?:const|let|var)\s+([\w$]+)\s*=/.exec(ln);
    if (dv && keys.length) vars.set(dv[1], keys.slice());
    let targets = keys;
    if (ev && !keys.length) { const rv = /([\w$]+)\.addEventListener\(/.exec(ln); if (rv && vars.has(rv[1])) targets = vars.get(rv[1]); }
    for (const key of targets) out.push({ key, file, line: base + k, event: ev ? ev[2] : null });
  }
}

// ---- 参照関係の照合 ----
function buildIndex(doc, opts) {
  const A = { path: opts.path || '', files: opts.files || null, byId: new Map(), tplById: new Map(), anchors: new Set(), inRefs: new Map(), labelOf: new Map(), submits: new Map(), issues: [], resources: [], cssIndex: null, jsIndex: null, base: null, docTitle: null, counts: { elements: doc.els.length, links: 0, images: 0, forms: 0, headings: 0 } };
  const issue = (line, text, conf = 'confirmed') => { if (A.issues.length < 400) A.issues.push({ line, text, conf }); };
  for (const el of doc.els) {
    const id = el.attrs.get('id');
    // template の中身は、複製されるまでページ上に存在しないので別に持つ。
    if (id) push(el.inTpl ? A.tplById : A.byId, id, el);
    if (el.inTpl || el.foreign) continue;
    if (el.tag === 'a' && el.attrs.get('name')) A.anchors.add(el.attrs.get('name'));
    if (el.tag === 'base' && el.attrs.has('href') && !A.base) A.base = { line: el.line, href: el.attrs.get('href').trim(), el };
    if (el.tag === 'title' && !A.docTitle) A.docTitle = el;
  }
  for (const [id, list] of A.byId) if (list.length > 1) issue(list[1].line, `id="${clip(id, 30)}" が ${list.length} 箇所（L${list.slice(0, 5).map((e) => e.line).join('、L')}）で重複しています。ID はページ内で一つだけにする決まりで、リンクやラベルの対象になるのは最初の 1 つ（L${list[0].line}）です。`);
  for (const el of doc.unclosed) issue(el.line, `L${el.line} の <${el.tag}> に対応する閉じタグ </${el.tag}> が見つかりません（${el.closedAt ? `L${el.closedAt} で親が閉じられた時点` : 'ファイルの最後'}で閉じたものとして読みました）。`);
  for (const ev of doc.events) if (ev.type === 'stray') issue(ev.line, `L${ev.line} の閉じタグ </${ev.tag}> に対応する開始タグが見つかりません。`);
  const cssRules = [], jsRefs = [];
  for (const el of doc.els) {
    const at = el.attrs, tag = el.tag;
    if (el.broken) issue(el.line, `L${el.line} の <${tag}> タグが「>」や引用符で正しく閉じられていません（読める範囲で解釈しました）。`);
    if (/^h[1-6]$/.test(tag)) A.counts.headings++;
    if (tag === 'img') { A.counts.images++; if (!at.has('alt')) issue(el.line, `L${el.line} の画像に代わりの説明（alt）がありません。`); }
    if (tag === 'form') A.counts.forms++;
    if ((tag === 'a' || tag === 'area') && at.has('href')) {
      A.counts.links++;
      const u = urlInfo(at.get('href'));
      if (u.kind === 'hash' && u.id) {
        push(A.inRefs, u.id, el.line);
        if (!A.byId.has(u.id) && !A.anchors.has(u.id) && u.id.toLowerCase() !== 'top') {
          const tp = A.tplById.has(u.id) ? '（同じ id は template の中にありますが、複製されるまでページ上には存在しません）' : '';
          if (A.base) issue(el.line, `L${el.line} のリンクが指定する #${clip(u.id, 30)} に当たる id の要素は、このファイル内にありません${tp}。ただし L${A.base.line} の <base> があるため移動先は別のページになる可能性があり、リンク切れかどうかは判断できません。`, 'unknown');
          else issue(el.line, `L${el.line} のリンクの移動先 #${clip(u.id, 30)} に当たる id="${clip(u.id, 30)}" の要素が、このファイル内にありません${tp}。`);
        }
      } else if (u.kind === 'relative' && resolveRel(A, u.path) === null) issue(el.line, `L${el.line} のリンク先「${clip(u.path, 40)}」が、読み込んだ ZIP の中に見つかりません。`);
    }
    if (tag === 'label') {
      let t = null, why = '', bad = null;
      if (at.has('for')) {
        const f = at.get('for'), c = idTarget(A, el, f);
        if (!c) why = 'missing';
        else if (isLabelable(c)) t = c;
        else {
          bad = c; why = c.tag === 'input' ? 'hidden' : 'kind';
          issue(el.line, `L${el.line} の for="${clip(f, 30)}" が指す要素（L${c.line} の <${clip(c.tag, 16)}>${why === 'hidden' ? '、type="hidden"' : ''}）は、ラベルを付けられる部品（表示される入力欄・ボタンなど）ではないため、ラベルは結び付きません。`);
        }
      } else {
        t = find(el, isLabelable, 200);
        if (!t) { bad = find(el, (x) => x.tag === 'input', 200); if (bad) why = 'hidden'; }
      }
      el.labelTarget = t; el.labelWhy = why; el.labelBad = bad;
      if (t && !A.labelOf.has(t)) A.labelOf.set(t, el);
    }
    if (isSubmit(el)) { const f = formOf(el, A); if (f) push(A.submits, f, el); }
    for (const name of IDREFS) {
      if (!at.has(name) || (name === 'form' && tag === 'form')) continue;
      for (const id of at.get(name).split(/\s+/).filter(Boolean).slice(0, 8)) {
        const c = idTarget(A, el, id);
        if (!c) issue(el.line, `L${el.line} の ${name}="${clip(id, 30)}" が指す id の要素が、このファイル内にありません${A.tplById.has(id) ? '（同じ id は template の中にありますが、複製されるまでページ上には存在しません）' : ''}。`);
        else if (name === 'form' && c.tag !== 'form') issue(el.line, `L${el.line} の form="${clip(id, 30)}" が指す要素（L${c.line} の <${clip(c.tag, 16)}>）は form 要素ではないため、この部品はどのフォームにも属しません。`);
        else if (name === 'list' && c.tag !== 'datalist') issue(el.line, `L${el.line} の list="${clip(id, 30)}" が指す要素（L${c.line} の <${clip(c.tag, 16)}>）は datalist 要素ではないため、入力候補として使われません。`);
      }
    }
    let res = null;
    if (tag === 'link' && /\bstylesheet\b/i.test(at.get('rel') || '') && at.has('href')) res = ['CSS', at.get('href')];
    else if (tag === 'script' && at.has('src')) res = ['JavaScript', at.get('src')];
    else if (tag === 'iframe' && at.has('src')) res = ['埋め込みページ', at.get('src')];
    if (res && A.resources.length < 200) {
      const u = urlInfo(res[1]);
      const file = u.kind === 'relative' ? resolveRel(A, u.path) : undefined;
      let note;
      if (u.kind === 'external') note = `外部サイト（${u.host}）から読み込む指定`;
      else if (file) note = 'ZIP 内にあります';
      else if (file === null) { note = '読み込んだ ZIP の中に見つかりません'; issue(el.line, `L${el.line} が参照する${res[0]}「${clip(res[1], 40)}」が、読み込んだ ZIP の中に見つかりません。`); }
      else if (u.kind === 'relative') note = A.base ? `相対指定（L${A.base.line} の <base> の基準 URL から解決。中身は未確認）` : '同じサイト内のファイル（中身は未確認）';
      else note = '特殊な指定';
      A.resources.push({ kind: res[0], ref: clip(res[1], 80), line: el.line, file: file || null, note, conf: 'confirmed' });
      if (file && res[0] === 'CSS') scanCss(A.files.get(file), file, 1, cssRules);
      if (file && res[0] === 'JavaScript') scanJs(A.files.get(file), file, 1, jsRefs);
    }
    if (tag === 'style' && el.rawText) scanCss(el.rawText, null, el.rawLine, cssRules);
    if (tag === 'script' && el.rawText && !at.has('src') && !/json/i.test(at.get('type') || '')) scanJs(el.rawText, null, el.rawLine, jsRefs);
  }
  if (cssRules.length) {
    A.cssIndex = new Map();
    for (const r of cssRules) for (const s of cssSubjects(r.sel)) push(A.cssIndex, s.id ? 'i:' + s.id : 'c:' + s.cls[0], { rule: r, subj: s });
  }
  if (jsRefs.length) { A.jsIndex = new Map(); for (const r of jsRefs) push(A.jsIndex, r.key, r); }
  A.issues.sort((a, b) => a.line - b.line);
  return A;
}
function cssCandidates(el, A) {
  const id = el.attrs.get('id') || '', cls = classes(el), out = [], seen = new Set();
  for (const key of (id ? ['i:' + id] : []).concat(cls.map((c) => 'c:' + c))) {
    for (const { rule, subj } of A.cssIndex.get(key) || []) {
      if (seen.has(rule) || out.length >= 6) continue;
      if (subj.tag && subj.tag !== el.tag) continue;
      if (subj.id && subj.id !== id) continue;
      if (!subj.cls.every((c) => cls.includes(c))) continue;
      seen.add(rule);
      out.push(rule);
    }
  }
  return out;
}

// ---- 属性 1 個の説明。文字列=確定の文、null=説明不要、undefined=未収録 ----
function attrSentence(el, name, v, A) {
  const q = `「${clip(v, 30)}」`;
  const ref = (id) => { const c = idTarget(A, el, id); return c ? `（L${c.line}）` : '（ただし、その id の要素はこのファイル内に見つかりません）'; };
  const first = (v.split(/\s+/).filter(Boolean)[0]) || '';
  if (name.startsWith('data-')) return `JavaScript や CSS から使うための独自データ「${name.slice(5)}」に${v ? q : '空の値'}を持たせています（何に使うかはこのページの作り次第です）。`;
  if (name.startsWith('aria-')) {
    switch (name.slice(5)) {
      case 'label': return `読み上げソフト向けの名前は${q}です。`;
      case 'hidden': return v === 'true' ? '読み上げソフトからは隠します（飾りなどに使う指定）。' : '読み上げソフトから隠さない指定です。';
      case 'expanded': return `開閉状態を「${v === 'true' ? '開いている' : '閉じている'}」と読み上げソフトに伝えます（最初の値。切り替えは JavaScript が行う前提の指定です）。`;
      case 'controls': return `id「${clip(first, 24)}」の要素${ref(first)}を操作する部品であることを、読み上げソフトに伝えます。`;
      case 'labelledby': return `読み上げ用の名前として、id「${clip(first, 24)}」の要素${ref(first)}の文章を使います。`;
      case 'describedby': return `補足説明として、id「${clip(first, 24)}」の要素${ref(first)}の文章を読み上げソフトに伝えます。`;
      case 'current': return '今いる場所（現在のページや項目）であることを読み上げソフトに伝えます。';
      case 'live': return '内容が書き換わったときに、読み上げソフトへ知らせる領域にします。';
      case 'haspopup': return '押すとメニューなどが開く部品であることを読み上げソフトに伝えます。';
      case 'modal': return 'この部分が開いている間、ほかの部分は操作できないことを読み上げソフトに伝えます。';
      case 'required': return '入力必須であることを読み上げソフトに伝えます。';
      case 'disabled': return '無効な状態であることを読み上げソフトに伝えます（これだけでは実際の操作は止まりません）。';
      case 'selected': case 'checked': case 'pressed': return `選択・オンの状態を「${clip(v, 10)}」と読み上げソフトに伝えます（最初の値）。`;
      default: return `読み上げソフト向けの補足情報 ${name} を${q}に設定しています。`;
    }
  }
  if (/^on[a-z]+$/.test(name)) return `「${EVENTS[name.slice(2)] || name.slice(2)}」のときに実行する JavaScript が直接書かれています（このアプリは実行しません）。`;
  if (el.foreign && !['id', 'class', 'role', 'lang', 'title'].includes(name)) return null;
  const ok = APPLIES[name];
  if (ok && !ok.includes(el.tag) && !el.tag.includes('-')) return `${name} 属性は <${clip(el.tag, 20)}> では HTML 標準の効果を持ちません（書き間違いか、CSS・JavaScript 用の目印の可能性があります）。`;
  switch (name) {
    case 'id': {
      if (el.inTpl) return `ID は「${clip(v, 30)}」です（template の中にあるため、複製されるまでページ上には存在しません）。`;
      const dup = A.byId.get(v) || [], refs = A.inRefs.get(v) || [];
      let t = `ID（ページ内で一つだけにする決まりの名前）は「${clip(v, 30)}」です。`;
      if (refs.length) t += `L${refs.slice(0, 3).join('、L')} のリンクがこの ID を移動先に指定しています${A.base ? `（L${A.base.line} の <base> があるため、実際にここへ移動するとは限りません）` : ''}。`;
      if (dup.length > 1) t += `ただし同じ ID が L${dup.filter((e) => e !== el).slice(0, 3).map((e) => e.line).join('、L')} にもあり、重複しています（リンクやラベルの対象になるのは、最初の L${dup[0].line} の方です）。`;
      return t;
    }
    case 'class': { const cs = v.split(/\s+/).filter(Boolean); return cs.length ? `クラス名${cs.slice(0, 5).map((c) => `「${clip(c, 24)}」`).join('')}${cs.length > 5 ? 'など' : ''}を付けています（CSS での見た目の指定や JavaScript からの目印に使う名前）。` : null; }
    case 'lang': { const k = v.toLowerCase().split('-')[0]; return `内容の言語は${LANGS[k] ? `${LANGS[k]}（${v}）` : `「${clip(v, 12)}」`}です。`; }
    case 'title': return `マウスを乗せたときなどに出る補足説明は${q}です。`;
    case 'hidden': return 'hidden 属性により、最初は表示されません（CSS で上書きされていない場合）。';
    case 'style': return 'この要素に直接、見た目の指定（CSS）を書いています。';
    case 'role': return `読み上げソフトなどに対して、役割を「${ROLES[v.toLowerCase()] || clip(v, 20)}」（${clip(v, 20)}）と伝えます。`;
    case 'tabindex': return v.trim() === '-1' ? 'Tab キーでは選ばれないようにしています（JavaScript からは選べます）。' : 'Tab キーで選べるようにしています。';
    case 'disabled':
      if (el.tag === 'fieldset') return '中の部品をまとめて無効（操作できない状態）にしています（最初の legend の中にある部品は除きます）。';
      if (el.tag === 'option' || el.tag === 'optgroup') return '選べない状態（無効）にしています。';
      if (el.tag === 'link') return 'このファイルの読み込みを無効にしています。';
      return '無効（操作できない状態）にしています。無効な部品の値はフォームの送信内容に含まれません。';
    case 'required': return '入力必須の指定です（未入力だとブラウザの入力チェックで送信が止まります。novalidate の指定や JavaScript による送信では働かないことがあります）。';
    case 'readonly': return '読み取り専用（書き換え不可）にしています。';
    case 'checked': return '最初からチェックされた状態にしています。';
    case 'selected': return '最初から選ばれた状態にしています。';
    case 'multiple': return '複数を選べるようにしています。';
    case 'autofocus': return 'ページを開いたとき、最初にここへ入力位置を合わせます。';
    case 'placeholder': return `未入力のあいだ、入力例として${q}を薄く表示します。`;
    case 'value': return el.tag === 'option' ? `選んだときに送られる値は${q}です。` : el.tag === 'input' || el.tag === 'button' ? `値（最初の内容、または送信される値）は${q}です。` : `値は${q}です。`;
    case 'name':
      if (el.tag === 'a') return `古い書き方の目印（name）${q}を付けています。`;
      return ['input', 'select', 'textarea', 'button'].includes(el.tag) ? `送信時の項目名は${q}です。` : `名前（name）は${q}です。`;
    case 'type': return `種類（type）は${q}です。`;
    case 'target': return v === '_blank' ? '新しいタブ（ウィンドウ）で開きます。' : `開く場所（target）は${q}です。`;
    case 'rel': {
      const r = v.toLowerCase().split(/\s+/), out = [];
      if (r.includes('noopener') || r.includes('noreferrer')) out.push('開いた先のページに、元のページの情報を渡さない安全のための指定があります。');
      if (r.includes('nofollow')) out.push('検索エンジンに、このリンクをたどらないよう伝えます。');
      return out.length ? out.join('') : `リンク先との関係（rel）は${q}です。`;
    }
    case 'download': return 'クリックすると、開く代わりにファイルとして保存するよう求める指定です。';
    case 'width': return el.attrs.has('height') ? `表示サイズは 幅 ${clip(v, 10)}・高さ ${clip(el.attrs.get('height'), 10)} です。` : `幅は ${clip(v, 10)} です。`;
    case 'height': return el.attrs.has('width') ? null : `高さは ${clip(v, 10)} です。`;
    case 'loading': return v.toLowerCase() === 'lazy' ? '画面に近づくまで読み込みを遅らせます（表示の高速化のため）。' : null;
    case 'decoding': case 'fetchpriority': case 'referrerpolicy': case 'nonce': case 'xmlns': case 'frameborder': case 'spellcheck': case 'translate': case 'is': case 'slot': case 'inputmode': case 'enterkeyhint': case 'itemscope': case 'itemprop': case 'itemtype': case 'wrap': case 'charset':
      return null;
    case 'alt': return `代わりの説明（alt）は${q}です。`;
    case 'href': return `参照先（href）は${q}です。`;
    case 'src': return `読み込み元（src）は${q}です。`;
    case 'srcset': return '画面の大きさや解像度に応じた複数の画像候補（srcset）を指定しています。';
    case 'sizes': return '画像をどのくらいの幅で表示するかの目安（sizes）を指定しています。';
    case 'media': return `条件「${clip(v, 30)}」に合うときだけ使われます。`;
    case 'for': return `id${q}の要素${ref(v)}に結び付けています。`;
    case 'form': return formRef(A, el, v).text;
    case 'list': { const c = idTarget(A, el, v); return c && c.tag !== 'datalist' ? `list 属性が指す id${q}の要素（L${c.line} の <${clip(c.tag, 16)}>）は datalist 要素ではないため、入力候補として使われません。` : `入力候補として id${q}の一覧${ref(v)}を使います。`; }
    case 'action': return `送信先は${q}です。`;
    case 'method': return `送信方法は ${clip(v, 10).toUpperCase()} です。`;
    case 'enctype': return /multipart/i.test(v) ? 'ファイルなどを送れる形式で送信します。' : `送信データの形式（enctype）は${q}です。`;
    case 'novalidate': return '送信前のブラウザによる入力チェックを行いません。';
    case 'maxlength': return `最大 ${clip(v, 8)} 文字まで入力できます。`;
    case 'minlength': return `最低 ${clip(v, 8)} 文字の入力が必要です。`;
    case 'min': return `最小値は ${clip(v, 12)} です。`;
    case 'max': return `最大値は ${clip(v, 12)} です。`;
    case 'step': return `値の刻みは ${clip(v, 8)} です。`;
    case 'pattern': return '入力できる形式を正規表現で制限しています。';
    case 'autocomplete': return v.toLowerCase() === 'off' ? '入力の自動補完を使いません。' : `自動補完の種類は${q}です。`;
    case 'accept': return `選べるファイルの種類を${q}に絞ります。`;
    case 'cols': case 'rows': return `入力欄の大きさ（${name === 'cols' ? '横の文字数' : '行数'}）は ${clip(v, 6)} です。`;
    case 'colspan': return `横に ${clip(v, 4)} 列ぶんを結合します。`;
    case 'rowspan': return `縦に ${clip(v, 4)} 行ぶんを結合します。`;
    case 'scope': return `この見出しセルは${v === 'col' ? '列' : v === 'row' ? '行' : q}に対する見出しです。`;
    case 'controls': return '再生・停止などの操作部品を表示します。';
    case 'autoplay': return '自動で再生を始める指定です（ブラウザの設定で止められることがあります）。';
    case 'loop': return '最後まで再生したら最初からくり返します。';
    case 'muted': return '最初は音を消した状態にします。';
    case 'playsinline': return 'スマートフォンでも全画面にせず、その場で再生します。';
    case 'poster': return `再生前に表示する画像は${q}です。`;
    case 'preload': return '再生前にどこまで読み込むかの指定があります。';
    case 'crossorigin': case 'integrity': return name === 'integrity' ? '読み込むファイルが改ざんされていないか確認するための情報が付いています。' : null;
    case 'async': return '読み込みを待たずにページの表示を進め、準備ができしだい実行する指定です。';
    case 'defer': return 'ページの読み込みが終わってから実行する指定です。';
    case 'open': return '最初から開いた状態にします。';
    case 'contenteditable': return '利用者がこの部分を直接書き換えられるようにします。';
    case 'draggable': return 'ドラッグで動かせる部品にします。';
    case 'dir': return `文字の向きは${v.toLowerCase() === 'rtl' ? '右から左' : v.toLowerCase() === 'ltr' ? '左から右' : q}です。`;
    case 'allow': return '埋め込み先に許可する機能を指定しています。';
    case 'allowfullscreen': return '全画面表示を許可します。';
    case 'sandbox': return '埋め込み先の動作を制限する安全設定が付いています。';
    case 'start': return `番号を ${clip(v, 6)} から始めます。`;
    case 'reversed': return '番号を大きい方から小さい方へ振ります。';
    case 'datetime': return `機械が読める日時は${q}です。`;
    case 'cite': return `引用元は${q}です。`;
    case 'content': return `内容（content）は${q}です。`;
    case 'popover': return '必要なときだけ重ねて表示する部品（ポップオーバー）にします。';
    case 'popovertarget': return `押すと id${q}のポップオーバー${ref(v)}を開閉します。`;
    case 'label': return `表示名は${q}です。`;
    case 'kind': case 'srclang': case 'default': return null;
    default: return undefined;
  }
}

// ---- 要素 1 個の説明（確定の主文・推測の補足・不明の補足を分ける）----
function describe(el, A) {
  const main = [], sups = [], jump = [], used = new Set(), at = el.attrs, tag = el.tag;
  let conf = 'confirmed', pressDone = false;
  const has = (n) => at.has(n);
  const get = (n) => { used.add(n); return (at.get(n) || '').trim(); };
  const sameLine = el.closed === 'tag' && el.endLine === el.line;
  const B = A.base;
  const lab = (always) => {
    if (!always && !(sameLine && directText(el))) return '';
    const t = textOf(el);
    if (!t) return '';
    if (sameLine) el.folded = true;
    return `「${clip(t, 30)}」という`;
  };
  const fileNote = (v) => {
    const u = urlInfo(v);
    if (u.kind !== 'relative') return '';
    const r = resolveRel(A, u.path);
    if (r) { jump.push({ label: `${r} を開く`, file: r, line: 1 }); return '（ZIP 内にあります）'; }
    return r === null ? '（読み込んだ ZIP の中には見つかりません）' : '';
  };
  const urlP = (v) => {
    const u = urlInfo(v);
    switch (u.kind) {
      case 'empty': return B ? `空の指定（L${B.line} の <base> の基準 URL そのもの）` : '空の指定（今のページ自身）';
      case 'hash':
        if (B) return `「#${clip(u.id, 24)}」（L${B.line} の <base> の基準 URL から解決されるため、このページ内とは限りません）`;
        return u.id ? `このページ内の id「${clip(u.id, 24)}」の場所` : 'このページの先頭';
      case 'external': return `外部サイト（${u.host}）`;
      case 'mail': return `メール作成（宛先 ${u.to}）`;
      case 'tel': return `電話発信（${u.to}）`;
      case 'js': return 'JavaScript の実行（このアプリは実行しません）';
      case 'data': return 'ページ内に埋め込まれたデータ';
      case 'other': return `「${u.scheme}:」で始まる特殊な宛先`;
      default:
        if (B) return `相対指定「${clip(u.path, 40)}」（L${B.line} の <base> の基準 URL から解決されるため、同じサイト内とは限りません）`;
        return `同じサイト内の「${clip(u.path, 40)}」${fileNote(v)}`;
    }
  };
  const srcP = (v) => {
    const u = urlInfo(v);
    if (u.kind === 'external') return `外部サイト（${u.host}）にあるファイル`;
    if (u.kind === 'data') return 'ページ内に埋め込まれたデータ';
    if (u.kind === 'relative') return `「${clip(u.path, 40)}」${fileNote(v)}${B ? `（L${B.line} の <base> の基準 URL から解決されます）` : ''}`;
    return v ? `「${clip(v, 40)}」` : '（指定なし）';
  };
  // 送信ボタン・リセットボタンを押したときの説明。無効な状態・フォームへの所属を確かめてから述べる。
  const press = (kind) => {
    pressDone = true;
    const f = formOf(el, A), d = disabledBy(el);
    let own = '';
    if (has('form')) own = formRef(A, el, get('form')).text;
    else if (!f) own = 'どのフォームにも属していません（form 要素の中になく、form 属性もありません）。';
    if (f) jump.push({ label: `フォーム L${f.line}`, line: f.line });
    let s = '';
    if (d === el) { used.add('disabled'); s += 'disabled 属性で無効になっているため、このままでは押せません。'; }
    else if (d) s += `L${d.line} の fieldset が disabled のため、この部品も無効で、このままでは押せません。`;
    const later = '（JavaScript が後で有効にするかどうかは、このファイルだけでは分かりません）';
    if (kind === 'submit') {
      if (f && d) s += `${own}種類は L${f.line} のフォームの送信ボタンですが、無効なあいだは送信に使えません${later}。`;
      else if (f) s += `${own}押すと L${f.line} のフォームの送信を試みます（入力チェックで止まる場合や、JavaScript が送信を取り消す場合は送信されません）。`;
      else s += `${own}押してもフォーム送信は起きません。ほかに動作があるかどうかは JavaScript 次第で、このファイルだけでは分かりません。`;
    } else if (f && d) s += `${own}種類は L${f.line} のフォームのリセットボタンですが、無効なあいだは使えません${later}。`;
    else if (f) s += `${own}押すと L${f.line} のフォームの入力内容を最初の状態に戻します（JavaScript が取り消す場合を除きます）。`;
    else s += `${own}戻す対象のフォームがないため、押しても入力内容は変わりません。`;
    return s;
  };

  const key = el.foreign && tag !== 'svg' && tag !== 'math' ? '#foreign' : tag;
  switch (key) {
    case '#foreign': {
      // SVG / MathML の中の要素。同じ名前の HTML 要素（title・a・script など）とは意味が違う。
      let math = false;
      for (let p = el.parent; p; p = p.parent) { if (p.tag === 'math') { math = true; break; } if (p.tag === 'svg') break; }
      const t = textOf(el);
      if (math) { conf = 'unknown'; main.push(`数式（MathML）の部品 <${clip(tag, 24)}> です（細かい意味は未収録です）。`); }
      else if (tag === 'title' || tag === 'desc') {
        if (sameLine) el.folded = true;
        main.push(`図（SVG）やその部品に付ける${tag === 'title' ? '題名' : '説明文'}${t ? `「${clip(t, 40)}」` : ''}です。読み上げなどの補助に使われます。${tag === 'title' ? 'ページの題名（ブラウザのタブに出る題名）ではありません。' : ''}`);
      } else if (tag === 'script') main.push('図（SVG）の中にスクリプトが書かれています（このアプリは実行しません）。');
      else if (tag === 'style') main.push('図（SVG）の中に見た目の指定（CSS）が書かれています。');
      else if (tag === 'a') { const h = at.get('href') || at.get('xlink:href') || ''; main.push(`図（SVG）の中のリンクです。${h ? `移動先の指定は${urlP(h)}です。` : ''}`); }
      else if (SVG_PARTS[tag]) main.push(`図の部品（${SVG_PARTS[tag]}）を描きます。`);
      else { conf = 'unknown'; main.push(`図の部品 <${clip(tag, 24)}> です（細かい意味は未収録です）。`); }
      break;
    }
    case 'title': {
      const t = textOf(el), tq = t ? `「${clip(t, 40)}」` : '';
      if (sameLine) el.folded = true;
      if (el.inTpl) main.push(`題名用の要素（title）${tq}ですが、ひな形（template）の中にあるため、このままではページの題名になりません。`);
      else if (A.docTitle && A.docTitle !== el) main.push(`題名用の要素（title）${tq}ですが、ページの題名には最初の title（L${A.docTitle.line}）が使われるため、これは題名になりません。`);
      else main.push(`ブラウザのタブなどに表示されるページの題名を${t ? `${tq}に` : ''}決めます（検索結果の見出しに使われることもあります）。`);
      break;
    }
    case 'base': {
      if (el.inTpl) main.push('基準 URL の指定（base）ですが、ひな形（template）の中にあるため、このままでは働きません。');
      else if (has('href')) {
        const v = get('href');
        if (B && B.el !== el) main.push(`基準 URL の指定（base）ですが、先に L${B.line} の <base> があるため、この href は使われません。`);
        else main.push(`このページに書かれた相対的な URL（リンク・画像・フォームの送信先など）を解決するときの基準 URL を「${clip(v, 50)}」に指定します。「#…」だけのリンクも、この基準 URL から解決されます（このアプリは基準 URL へアクセスしません）。`);
      } else main.push('リンクなどの既定の設定（base）です。href がないため、基準 URL は変わりません。');
      break;
    }
    case 'meta': {
      if (has('charset')) { main.push(`このページの文字コードを${get('charset').toUpperCase()}に指定しています。日本語などを正しく表示するための設定です。`); break; }
      const nm = get('name'), prop = get('property'), he = get('http-equiv').toLowerCase(), content = get('content');
      const k2 = (nm || prop).toLowerCase(), cq = `「${clip(content, 50)}」`;
      if (k2 === 'viewport') main.push(/width\s*=\s*device-width/i.test(content) ? 'スマートフォンなど画面幅の違う端末でも見やすいよう、表示幅を端末の画面幅に合わせる設定です。' : `表示領域（viewport）を${cq}に設定しています。`);
      else if (k2 === 'description') main.push(`検索結果などに使われる、このページの説明文を${cq}に設定しています。`);
      else if (k2 === 'keywords') main.push(`ページのキーワードを${cq}に設定しています（現在の検索エンジンではほとんど使われません）。`);
      else if (k2 === 'robots') main.push(`検索エンジンへの指示を${cq}に設定しています。`);
      else if (k2 === 'theme-color') main.push(`ブラウザの枠などに使うテーマ色を${cq}に設定しています。`);
      else if (k2 === 'author') main.push(`ページの作者を${cq}と記しています。`);
      else if (k2 === 'format-detection') main.push('電話番号などを自動でリンクにする機能の設定です。');
      else if (/^(og|twitter|fb):/.test(k2)) main.push(`SNS などで共有されたときに表示する情報（${k2}）を${cq}に設定しています。`);
      else if (he === 'content-type') main.push('文書の種類と文字コードを指定しています（古い書き方）。');
      else if (he === 'refresh') main.push(`一定時間後に再読み込み、または別のページへ移動する指定（${clip(content, 30)}）です。`);
      else if (he === 'content-security-policy') main.push('このページが読み込んでよい資源を制限する安全設定です。');
      else if (he === 'x-ua-compatible') main.push('古い Internet Explorer 向けの表示モード指定です。');
      else { conf = 'unknown'; main.push(k2 || he ? `ページの付加情報「${clip(k2 || he, 30)}」を${cq}に設定しています（この名前の意味は未収録です）。` : 'ページの付加情報を設定しています（内容を特定できません）。'); }
      break;
    }
    case 'link': {
      const rel = get('rel').toLowerCase().split(/\s+/), href = get('href');
      if (rel.includes('stylesheet')) main.push(`見た目を決める CSS ファイル ${srcP(href)} を読み込む指定です（このアプリは読み込みません）。`);
      else if (rel.includes('icon') || rel.includes('apple-touch-icon')) main.push(`ブラウザのタブやホーム画面に出るアイコンとして ${srcP(href)} を指定します。`);
      else if (rel.includes('manifest')) main.push(`アプリとして追加するための設定ファイル ${srcP(href)} を指定します。`);
      else if (rel.includes('preconnect') || rel.includes('dns-prefetch')) main.push(`${urlP(href)}への接続を先に準備しておく指定です（表示の高速化のため）。`);
      else if (rel.includes('preload') || rel.includes('prefetch') || rel.includes('modulepreload')) main.push(`${srcP(href)} を先に読み込んでおく指定です（表示の高速化のため）。`);
      else if (rel.includes('canonical')) main.push(`このページの正式な URL を ${srcP(href)} と示します（検索エンジン向け）。`);
      else if (rel.includes('alternate')) main.push(`このページの別版（別言語やフィードなど）として ${srcP(href)} を示します。`);
      else { conf = 'unknown'; main.push(`このページと ${srcP(href)} の関係（rel="${clip(rel.join(' '), 24)}"）を示します（この関係の意味は未収録です）。`); }
      break;
    }
    case 'script': {
      const ty = get('type').toLowerCase();
      if (/json/.test(ty)) main.push(ty.includes('ld+json') ? '検索エンジン向けの構造化データ（JSON）を書いています。プログラムとしては実行されません。' : 'データ（JSON）を書いています。プログラムとしては実行されません。');
      else if (has('src')) main.push(`JavaScript ファイル ${srcP(get('src'))} を読み込んで実行する指定です（このアプリは読み込みも実行もしません）。`);
      else main.push('ここに JavaScript を直接書いています（このアプリは実行しません）。');
      if (ty === 'module') main.push('モジュール形式（import が使える形式）として扱われます。');
      break;
    }
    case 'nav': {
      const links = findAll(el, (x) => x.tag === 'a' && x.attrs.has('href'), 200);
      if (links.length && navInPage(el, A)) main.push('ページ内を移動するためのメニューを作ります。');
      else if (links.length) main.push('ほかのページやページ内の場所へ移動するためのメニュー（ナビゲーション）を作ります。');
      else main.push('メニュー（ナビゲーション）用の領域を作ります。');
      break;
    }
    case 'a': {
      let t = textOf(el);
      if (!t) { const im = find(el, (x) => x.tag === 'img' && x.attrs.get('alt'), 50); if (im) t = `画像（${im.attrs.get('alt')}）`; }
      const L = t ? `「${clip(t, 30)}」という` : '';
      if (sameLine) el.folded = true;
      if (!has('href')) { main.push(`${L}リンク用の部品を作ります（href がないため、これだけでは移動先がありません）。`); break; }
      const v = get('href'), u = urlInfo(v);
      if (u.kind === 'hash' && B) {
        // <base> があると「#x」は基準 URL から解決される。文字の上での一致と、実際の宛先を分けて述べる。
        const tg = u.id ? (A.byId.get(u.id) || [])[0] : null;
        const lex = !u.id ? '' : tg ? `同じ id の要素はこのファイルの L${tg.line} にあります。` : '同じ id の要素はこのファイル内にありません。';
        main.push(`${L}リンクを作ります。href は「#${clip(u.id, 30)}」です。${lex}ただし L${B.line} の <base> が基準 URL を「${clip(B.href, 40)}」に指定しているため、移動先は「基準 URL のページ${u.id ? `の #${clip(u.id, 24)}` : ''}」として解決されます。`);
        sups.push({ conf: 'unknown', text: 'このページ自身の URL が基準 URL と同じでなければ、別のページへの移動になります。どちらになるかは、このファイルだけでは分かりません。' });
        if (tg) jump.push({ label: `同じ id の要素（文字の上での一致）L${tg.line}`, line: tg.line });
      } else if (u.kind === 'hash' && !u.id) main.push(`${L}リンクを作ります。移動先は「#」だけで、ページの先頭へ移動するか、JavaScript で動作を付けるための仮の指定です。`);
      else if (u.kind === 'hash') {
        const tg = (A.byId.get(u.id) || [])[0];
        main.push(`${L}リンクを作り、IDが${clip(u.id, 30)}の場所を移動先に指定します。`);
        if (tg) { main.push(`（移動先は L${tg.line}）`); jump.push({ label: `移動先 id="${clip(u.id, 24)}" L${tg.line}`, line: tg.line }); }
        else if (A.anchors.has(u.id)) main.push('（移動先は name 属性で付けた古い形式の目印です）');
        else if (u.id.toLowerCase() === 'top') main.push('（id="top" の要素はありませんが、この指定はページの先頭への移動として働きます）');
        else main.push(`ただし、id="${clip(u.id, 30)}" の要素はこのファイル内に見つかりません。`);
      } else main.push(`${L}リンクを作り、${urlP(v)}を移動先に指定します。`);
      break;
    }
    case 'img': {
      main.push(`画像 ${srcP(get('src'))} を表示します。`);
      if (!has('alt')) main.push('代わりの説明（alt）がありません。');
      else { const alt = get('alt'); main.push(alt ? `画像が出ないときや読み上げ用の代わりの説明は「${clip(alt, 40)}」です。` : '代わりの説明（alt）は空で、飾り用の画像として扱われます。'); }
      break;
    }
    case 'form': {
      main.push('入力内容をまとめて送信するためのフォームを作ります。');
      const me = get('method').toLowerCase(), act = has('action') ? get('action') : '';
      main.push(act ? `送信先（action）は${urlP(act)}です。` : '送信先（action）の指定がない（または空の）ため、送信するとこのページ自身の URL に送られます。');
      if (me === 'post') main.push('送信方法は POST です。入力内容は URL の後ろに付けるのではなく、リクエストの本文に入れて送信先へ送られます（URL に出ないだけで、暗号化や秘密の保証ではありません。action の URL 自体に書かれた部分は URL に残ります）。');
      else if (me === 'dialog') main.push('送信方法は dialog です。サーバーへは送らず、このフォームを含むダイアログを閉じます。');
      else main.push(`${me && me !== 'get' ? `method="${clip(me, 12)}" は有効な値ではないため、既定の GET として扱われます。` : me ? '送信方法は GET です。' : '送信方法（method）の指定がないため、既定の GET になります。'}入力内容は「?名前=値」の形で送信先 URL の後ろに付けて送られます。`);
      const sb = A.submits.get(el) || [], live = sb.filter((x) => !disabledBy(x));
      if (live.length) { main.push(`送信ボタンは L${live[0].line} にあります。`); jump.push({ label: `送信ボタン L${live[0].line}`, line: live[0].line }); }
      else if (sb.length) { main.push(`送信ボタン（L${sb[0].line}）はありますが、disabled で無効になっています。`); jump.push({ label: `送信ボタン（無効）L${sb[0].line}`, line: sb[0].line }); }
      else main.push('このフォームに属する送信ボタンは見当たりません。');
      main.push(`実際に送信されるかどうかは、入力チェックの結果や JavaScript の処理にも左右されます${sb.some((x) => x.attrs.has('formaction') || x.attrs.has('formmethod')) ? '（送信先・送信方法は、送信ボタン側の formaction / formmethod の指定で変わることがあります）' : ''}。`);
      break;
    }
    case 'input': {
      const ty = (get('type') || 'text').toLowerCase();
      if (INPUTS[ty]) main.push(`${INPUTS[ty]}を作ります。`);
      else main.push(`type="${clip(ty, 16)}" は標準の種類にないため、1 行の文字入力欄として扱われます。`);
      if (ty === 'submit' || ty === 'image') main.push(press('submit'));
      else if (ty === 'reset') main.push(press('reset'));
      break;
    }
    case 'button': {
      const t = textOf(el), L = t ? `「${clip(t, 30)}」という` : '';
      if (sameLine) el.folded = true;
      const ty = get('type').toLowerCase();
      const kind = ty === 'reset' ? 'reset' : ty === 'button' ? 'button' : 'submit';
      if (kind === 'button') main.push(`${L}ボタンを作ります。押したときの動作は JavaScript で決まるため、このファイルだけでは断定できません。`);
      else {
        main.push(`${L}${kind === 'submit' && formOf(el, A) && !disabledBy(el) ? '送信ボタン' : 'ボタン'}を作ります。`);
        if (ty && ty !== 'submit' && ty !== 'reset') main.push(`type="${clip(ty, 16)}" は有効な値ではないため、既定の送信ボタン（submit）として扱われます。`);
        main.push(press(kind));
      }
      break;
    }
    case 'label': {
      const t = textOf(el), L = t ? `「${clip(t, 30)}」という` : '';
      if (sameLine && !find(el, () => true, 1)) el.folded = true;
      const tg = el.labelTarget, bad = el.labelBad, why = el.labelWhy;
      const noun = tg && ['input', 'select', 'textarea'].includes(tg.tag) ? '入力欄' : '部品';
      const head = `${L}入力欄の見出し（ラベル）を作`;
      if (has('for')) {
        const f = get('for'), fq = `id「${clip(f, 24)}」`;
        if (tg) main.push(`${head}り、${fq}の${noun}（L${tg.line}）に結び付けます。`);
        else if (why === 'hidden') main.push(`${head}ります。ただし for が指す${fq}の要素（L${bad.line}）は type="hidden" の隠しデータで、ラベルを付けられる部品ではないため、どこにも結び付きません。`);
        else if (why === 'kind') main.push(`${head}ります。ただし for が指す${fq}の要素（L${bad.line} の <${clip(bad.tag, 16)}>）は、入力欄やボタンなどラベルを付けられる部品ではないため、どこにも結び付きません。`);
        else main.push(`${head}ります。結び付け先の${fq}の要素は、このファイル内に見つかりません。`);
      } else if (tg) main.push(`${head}ります。中にある${noun}（L${tg.line}）の説明になります。`);
      else if (why === 'hidden') main.push(`${head}ります。中にあるのは type="hidden" の隠しデータ（L${bad.line}）だけで、ラベルを付けられる部品ではないため、結び付く入力欄はありません。`);
      else main.push(`${head}ります。結び付く入力欄は特定できません（for 属性も、中の入力欄もありません）。`);
      if (tg) jump.push({ label: `${noun} L${tg.line}`, line: tg.line });
      break;
    }
    case 'details': {
      const sm = el.children.find((c) => c.tag === 'summary');
      main.push(`クリックすると${/[?？]/.test(sm ? textOf(sm) : '') ? '回答' : '中身'}を開いたり閉じたりできる、折りたたみ式の領域を作ります。`);
      break;
    }
    case 'summary':
      main.push(`${lab(true)}折りたたみの見出しを作ります。ここをクリックすると、続きの内容が開いたり閉じたりします。`);
      break;
    case 'iframe': {
      const v = get('src');
      main.push(`別のページ（${v ? urlP(v) : '指定なし'}）を、このページの中に埋め込んで表示する枠を作ります（このアプリは埋め込み先を読み込みません）。`);
      if (/map/i.test(v)) sups.push({ conf: 'guess', text: 'URL に map を含むため、地図の埋め込みと推測します。' });
      else if (/youtube|youtu\.be|vimeo/i.test(v)) sups.push({ conf: 'guess', text: 'URL から、動画の埋め込みと推測します。' });
      break;
    }
    case 'video': case 'audio':
      main.push(`${tag === 'video' ? '動画' : '音声'}プレーヤーを作ります。${has('src') ? `再生するファイルは ${srcP(get('src'))} です。` : '再生するファイルは、中の source で指定します。'}`);
      break;
    case 'source': {
      const p = el.parent ? el.parent.tag : '';
      const ty = get('type');
      if (p === 'picture') main.push(`出し分け用の画像候補${has('srcset') ? `「${clip(get('srcset'), 40)}」` : ''}を指定します。${ty ? `形式は ${clip(ty, 20)} です。` : ''}`);
      else main.push(`${p === 'audio' ? '音声' : p === 'video' ? '動画' : 'メディア'}ファイルの候補 ${srcP(get('src'))} を指定します。${ty ? `形式は ${clip(ty, 20)} です。` : ''}再生できる最初の候補が使われます。`);
      break;
    }
    default: {
      const d = TAGS[tag];
      const hm = /^h([1-6])$/.exec(tag);
      // 見出しの階層は HTML で決まる。文字の大きさなどの見た目は CSS 次第なので述べない。
      if (hm) main.push(`${lab(true)}見出し（h${hm[1]}。6 段階のうち${hm[1] === '1' ? 'いちばん上' : `上から ${hm[1]} 番目`}の階層。文字の大きさなどの見た目は CSS で決まります）を作ります。`);
      else if (d && d[1]) main.push(d[1].replace('{t}', d[1].includes('{t}') ? lab(false) : ''));
      else if (tag.includes('-')) { conf = 'unknown'; main.push(`独自に定義されたカスタム要素 <${clip(tag, 30)}> です。表示や動作は JavaScript の定義次第のため、このファイルからは分かりません。`); }
      else { conf = 'unknown'; main.push(`<${clip(tag, 30)}> は HTML 標準の要素として収録されていません（意味は不明です）。`); }
    }
  }

  if (LABELABLE.has(tag) && A.labelOf.has(el)) {
    const lb = A.labelOf.get(el), lt = textOf(lb);
    main.push(`L${lb.line} のラベル${lt ? `「${clip(lt, 20)}」` : ''}がこの部品の説明になります。`);
    jump.push({ label: `ラベル L${lb.line}`, line: lb.line });
  }
  if (!pressDone) { const d = disabledBy(el); if (d && d !== el) main.push(`L${d.line} の fieldset が disabled のため、この部品も無効です。`); }

  // 残りの属性を行ごとに文章にする
  const byLine = new Map(), unknownAttrs = [];
  for (const a of el.attrList) {
    if (used.has(a.name)) continue;
    const r = attrSentence(el, a.name, at.get(a.name) || '', A);
    if (r === null) continue;
    if (r === undefined) { if (!el.foreign) unknownAttrs.push(a.name); continue; }
    if (a.line === el.line) main.push(r); else push(byLine, a.line, r);
  }
  if (unknownAttrs.length) sups.push({ conf: 'unknown', text: `属性 ${unknownAttrs.slice(0, 5).map((x) => clip(x, 20)).join('、')} の意味は未収録です。` });

  if (!NO_GUESS.has(tag) && !el.foreign) {
    const g = roleGuess(el);
    if (g) sups.push({ conf: 'guess', text: `${g.from}から、「${g.text}」の役割と推測します。` });
    if (A.cssIndex) {
      const cs = cssCandidates(el, A);
      if (cs.length) {
        sups.push({ conf: 'guess', text: `適用される CSS の候補: ${cs.slice(0, 3).map((r) => `${r.file || 'このファイル'} L${r.line}「${clip(r.sel, 30)}」${r.media ? `（${clip(r.media, 40)} の条件つき）` : ''}`).join('、')}。実際にどれが効くかは優先順位や親要素との関係で決まるため断定しません。${cs.some((r) => /width/.test(r.media)) ? '画面幅によって見た目が変わる指定（レスポンシブ対応）が含まれます。' : ''}` });
        for (const r of cs.slice(0, 4)) jump.push({ label: `CSS 候補 ${r.file || ''} L${r.line} ${clip(r.sel, 24)}`, file: r.file || null, line: r.line });
      }
    }
    if (A.jsIndex) {
      const id = at.get('id');
      const refs = (id ? A.jsIndex.get('i:' + id) || [] : []).concat(...classes(el).map((c) => A.jsIndex.get('c:' + c) || [])).slice(0, 3);
      if (refs.length) {
        sups.push({ conf: 'guess', text: `JavaScript がこの要素を扱っている候補: ${refs.map((r) => `${r.file || 'このファイル'} L${r.line}${r.event ? `（${r.event}＝${EVENTS[r.event] || r.event} のときの処理を登録）` : '（要素を取得）'}`).join('、')}。名前の一致による候補で、実行時の動作は断定しません。` });
        for (const r of refs) jump.push({ label: `JS 候補 ${r.file || ''} L${r.line}`, file: r.file || null, line: r.line });
      }
    }
  }
  return { main, conf, sups, byLine, jump };
}

// ---- ページ構成の要約 ----
function buildOutline(root, A) {
  const out = [];
  const LAND = new Set(['header', 'nav', 'main', 'section', 'article', 'aside', 'footer', 'form', 'dialog']);
  const words = (c) => [c.attrs.get('id') || ''].concat(classes(c)).flatMap((x) => splitIdentifier(x));
  const notable = (c) => {
    const t = clip(textOf(c), 24), tag = c.tag;
    if (tag === 'h1') return { label: `h1 見出し「${t}」`, conf: 'confirmed' };
    if (tag === 'button') return { label: `ボタン${t ? `「${t}」` : ''}`, conf: 'confirmed' };
    if (tag === 'details') { const s = c.children.find((x) => x.tag === 'summary'); return { label: `折りたたみ${s ? `「${clip(textOf(s), 24)}」` : ''}`, conf: 'confirmed' }; }
    if (tag === 'iframe') return { label: '埋め込みページ', conf: 'confirmed' };
    if (tag === 'video') return { label: '動画', conf: 'confirmed' };
    if (tag === 'audio') return { label: '音声', conf: 'confirmed' };
    if (tag === 'table') return { label: roleOf(c, A).text, conf: 'confirmed' };
    const w = words(c);
    if (w.includes('logo')) return { label: 'ロゴ', conf: 'guess' };
    if (tag === 'a' && w.some((x) => x === 'btn' || x === 'button' || x === 'cta')) return { label: `ボタン風のリンク${t ? `「${t}」` : ''}`, conf: 'guess' };
    return null;
  };
  const named = (c) => {
    if (c.tag !== 'div') return false;
    const p = c.parent ? c.parent.tag : '';
    if (!(c.attrs.has('id') || p === 'body' || p === 'main' || p === '#root')) return false;
    if ((c.attrs.get('aria-label') || '').trim()) return true;
    const g = roleGuess(c);
    return !!g && !WRAP_ONLY.test(g.text);
  };
  const visit = (el, depth) => {
    for (const c of el.children) {
      if (c.tag === undefined || out.length >= 300) continue;
      if (c.tag === 'head' || c.tag === 'script' || c.tag === 'style' || c.tag === 'template' || c.tag === 'svg') continue;
      let into = depth, land = false;
      if (LAND.has(c.tag) || named(c)) {
        const r = roleOf(c, A);
        out.push({ depth, label: r.text, line: c.line, conf: r.conf });
        into = depth + 1; land = true;
      } else {
        const leaf = notable(c);
        if (leaf) { out.push({ depth, label: leaf.label, conf: leaf.conf, line: c.line }); continue; }
      }
      visit(c, into);
      if (land && (c.tag === 'footer' || c.tag === 'aside')) {
        const ext = findAll(c, (x) => x.tag === 'a' && urlInfo(x.attrs.get('href')).kind === 'external', 500);
        if (ext.length) out.push({ depth: into, label: `外部サイトへのリンク（${ext.length} 件）`, line: ext[0].line, conf: 'confirmed' });
      }
    }
  };
  visit(root, 0);
  return out;
}

// ---- 入口: 行字幕・参照関係・構成要約・構造ツリーを作る ----
export function analyzeHtml(norm, lines, opts = {}) {
  const doc = parseHtml(norm);
  const A = buildIndex(doc, opts);
  const rows = lines.map(() => ({ items: [], ids: [], comment: false, raw: null, cont: null }));
  const dummy = { items: [], ids: [], comment: false, raw: null, cont: null };
  const row = (n) => rows[n - 1] || dummy;

  for (const ev of doc.events) {
    if (ev.type === 'open') {
      const el = ev.el, d = describe(el, A);
      const r = row(el.line);
      r.items.push({ type: 'open', conf: d.conf, text: d.main.join(''), sups: d.sups, jump: d.jump });
      const id = el.attrs.get('id');
      for (const x of (id ? [id] : []).concat(classes(el))) if (r.ids.length < 20 && !r.ids.includes(x)) r.ids.push(x);
      for (let l = el.line + 1; l <= el.tagEndLine; l++) row(l).cont = el;
      for (const [line, parts] of d.byLine) row(line).items.push({ type: 'attr', conf: 'confirmed', text: `（L${el.line} の <${el.tag}> の続き）${parts.join('')}`, sups: [], jump: [{ label: `開始タグ L${el.line}`, line: el.line }] });
    } else if (ev.type === 'close') {
      const el = ev.el;
      if (el.endLine === el.line) continue;
      const r = roleOf(el, A);
      const text = r.plain ? `${r.text}の終わりです。` : `${r.text}の終わりです。（L${el.line} から${r.conf === 'guess' ? `。名前は${r.why}の推測` : ''}）`;
      row(ev.line).items.push({ type: 'close', conf: r.conf, text, sups: [], jump: [{ label: `開始タグ L${el.line}`, line: el.line }] });
    } else if (ev.type === 'text') {
      if (ev.parent.folded && ev.parent.line === ev.line) continue;
      row(ev.line).items.push({ type: 'text', conf: 'confirmed', text: `「${clip(ev.text, 40)}」という文字を書きます。`, sups: [], jump: [] });
    } else if (ev.type === 'raw') {
      if (!row(ev.line).raw) row(ev.line).raw = ev.parent;
    } else if (ev.type === 'comment') {
      for (let l = ev.line; l <= ev.endLine; l++) row(l).comment = true;
    } else if (ev.type === 'doctype') {
      row(ev.line).items.push({ type: 'open', conf: 'confirmed', text: /^<!doctype\s+html\s*>/i.test(ev.text) ? 'この文書が HTML（現在の標準の書き方）で書かれていることを、最初に宣言します。' : 'この文書の種類（古い形式の HTML など）を最初に宣言します。', sups: [], jump: [] });
    } else if (ev.type === 'stray') {
      row(ev.line).items.push({ type: 'open', conf: 'confirmed', text: `閉じタグ </${clip(ev.tag, 20)}> がありますが、対応する開始タグが見つかりません（書き間違いの可能性があります）。`, sups: [], jump: [] });
    }
  }

  const BASE_EV = 'HTML 構造解析（開始タグと終了タグの対応付け・HTML 仕様上の要素と属性の意味・ファイル内の参照関係）に基づく';
  const MARK = { guess: '【推測】', unknown: '【不明】' };
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i], r = rows[i];
    let kind, sub, conf = null, ev = [], parts, jump;
    if (r.items.length) {
      const shown = r.items.slice(0, 8);
      sub = shown.map((x) => x.text + x.sups.map((s) => MARK[s.conf] + s.text).join('')).join(' ／ ');
      if (r.items.length > shown.length) sub += ` ／ …この行にはほかに ${r.items.length - shown.length} 個の部品があります（概要の「HTML 構造ツリー」で確認できます）`;
      conf = worst(r.items.map((x) => x.conf));
      kind = r.items.every((x) => x.type === 'close') ? 'close' : 'stmt';
      parts = [];
      jump = [];
      for (const x of r.items.slice(0, 20)) {
        parts.push({ conf: x.conf, text: x.text });
        for (const s of x.sups) parts.push({ conf: s.conf, text: s.text });
        for (const j of x.jump) if (jump.length < 12) jump.push(j);
      }
      ev = [BASE_EV];
      if (parts.some((p) => p.conf === 'guess')) ev.push('「推測」の部分はクラス名・ID・見出しの文章・名前の一致からの候補で、確定ではない');
      if (parts.some((p) => p.conf === 'unknown')) ev.push('「不明」の部分は辞書未収録、またはこのファイルだけでは決まらない内容（JavaScript・ページ自身の URL など）');
    } else if (!text.trim()) { kind = 'blank'; sub = ''; }
    else if (r.comment) { kind = 'comment'; sub = 'コメント（作った人のメモ。画面には表示されません）'; }
    else if (r.raw) { kind = 'cont'; sub = `↑ L${r.raw.line} の <${r.raw.tag}> の中身（${r.raw.tag === 'style' ? 'CSS' : 'JavaScript など'}。HTML ではないため、ここでは説明しません。実行もしません）`; }
    else if (r.cont) { kind = 'cont'; sub = `↑ L${r.cont.line} の <${r.cont.tag}> タグの続き`; }
    else { kind = 'other'; sub = '（この行の説明は未対応）'; conf = 'unknown'; ev = ['対応する説明規則がない']; }
    const line = { n: i + 1, text, sub, conf, kind, ev, ids: r.ids };
    if (parts) line.parts = parts;
    if (jump && jump.length) line.jump = jump;
    out.push(line);
  }

  const defs = [];
  for (const [id, list] of A.byId) for (const el of list) if (defs.length < 500) defs.push({ name: id, kind: 'block', line: el.line, endLine: el.endLine || el.line, container: null, depth: 0 });
  defs.sort((a, b) => a.line - b.line);
  const tree = doc.els.slice(0, 1500).map((el) => {
    const id = el.attrs.get('id'), c = classes(el)[0];
    const fpart = el.foreign && el.tag !== 'svg' && el.tag !== 'math';
    const noun = fpart ? SVG_PARTS[el.tag] || '' : TAGS[el.tag] ? TAGS[el.tag][0] : '';
    return { depth: el.depth, line: el.line, label: `<${clip(el.tag, 24)}>${id ? ' #' + clip(id, 20) : ''}${c ? ' .' + clip(c, 20) : ''}${noun ? ' ― ' + noun : ''}` };
  });
  const warnings = [
    'HTML は構造解析（タグの対応付けと参照関係の照合）で説明しています。読み込んだ HTML やスクリプトは実行せず、画像・CSS・JavaScript などの外部リソースも一切読み込みません。',
    '「確」は HTML の仕様とこのファイル内の参照関係から言える内容だけです。クラス名・ID・周辺の文章からの推測は【推測】と明記して分けています。',
  ];
  if (A.base) warnings.push(`L${A.base.line} の <base> が基準 URL を指定しています。相対リンクや「#…」のリンクの実際の宛先は基準 URL から解決されるため、ページ内移動・同じサイト内とは断定していません（ZIP 内のファイルとの照合も行いません）。`);
  if (A.issues.length) warnings.push(`参照関係・構造の確認で ${A.issues.length} 件の指摘があります（「概要」に一覧があります。最初は L${A.issues[0].line}）。`);
  if (doc.els.length > tree.length) warnings.push(`要素が多いため、構造ツリーは先頭 ${tree.length} 個までです。`);
  return { lines: out, defs, warnings, html: { outline: buildOutline(doc.root, A), issues: A.issues, resources: A.resources, tree, counts: A.counts } };
}
