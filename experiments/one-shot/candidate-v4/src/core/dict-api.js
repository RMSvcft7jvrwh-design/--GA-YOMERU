// API 辞書。1 行 = 所有者|メンバー(シグネチャ)|説明。
// 説明が "=" で始まるものは「値を表す名詞句」、それ以外は「動作を表す文」。
// {r}=レシーバ、{a}=全引数、{0} {1}=個別引数。公式仕様を独自に要約したもので、原文の転載ではない。
export const API_META = {
  java: { label: 'Java', version: 'Java SE 17', source: 'Java SE API 仕様（java.lang / java.util）の要約' },
  javascript: { label: 'JavaScript', version: 'ECMAScript 2023', source: 'ECMAScript 仕様と主要ブラウザ API の要約' },
  python: { label: 'Python', version: 'Python 3.12', source: 'Python 標準ライブラリ リファレンスの要約' },
};

const RAW = {
  java: `
System.out|println(x)|{a} を標準出力に表示して改行する
System.out|print(x)|{a} を標準出力に表示する（改行なし）
System.out|printf(format, args)|書式 {0} に従って値を標準出力に表示する
String|length()|={r} の文字数
String|charAt(i)|={r} の {0} 番目（0 始まり）の文字
String|equals(o)|={r} と {0} の内容が等しいかどうか
String|equalsIgnoreCase(s)|={r} と {0} が大文字小文字を無視して等しいかどうか
String|isEmpty()|={r} が空文字列かどうか
String|isBlank()|={r} が空または空白だけかどうか
String|substring(begin, end)|={r} の部分文字列（位置 {a}）
String|indexOf(s)|={r} の中で {0} が最初に現れる位置（なければ -1）
String|contains(s)|={r} が {0} を含むかどうか
String|startsWith(s)|={r} が {0} で始まるかどうか
String|endsWith(s)|={r} が {0} で終わるかどうか
String|toUpperCase()|={r} を大文字にした文字列
String|toLowerCase()|={r} を小文字にした文字列
String|trim()|={r} の前後の空白を除いた文字列
String|split(regex)|={r} を {0} で区切った文字列の配列
String|replace(a, b)|={r} の中の {0} を {1} に置き換えた文字列
String|compareTo(s)|={r} と {0} を辞書順で比べた結果（負・0・正）
String|concat(s)|={r} の後ろに {0} を連結した文字列
String|format(format, args)|=書式 {0} に値を埋め込んだ文字列
String|valueOf(x)|={0} を文字列にした値
String|join(sep, items)|=区切り {0} で要素を連結した文字列
String|toCharArray()|={r} を 1 文字ずつに分けた配列
StringBuilder|append(x)|{r} の末尾に {0} を追加する
StringBuilder|toString()|={r} の内容を文字列にした値
StringBuilder|length()|={r} の現在の文字数
StringBuilder|reverse()|{r} の文字の並びを逆にする
StringBuilder|insert(i, x)|{r} の位置 {0} に {1} を挿入する
List|add(e)|{r} に {a} を追加する（引数 1 つなら末尾、2 つなら指定位置）
List|get(i)|={r} の {0} 番目（0 始まり）の要素
List|set(i, e)|{r} の {0} 番目の要素を {1} に置き換える
List|remove(x)|{r} から {0}（位置または要素）を削除する
List|size()|={r} の要素数
List|isEmpty()|={r} が空かどうか
List|clear()|{r} の要素をすべて削除する
List|contains(o)|={r} が {0} を含むかどうか
List|indexOf(o)|={r} の中で {0} が最初に現れる位置（なければ -1）
List|addAll(c)|{r} に {0} の全要素を追加する
List|sort(c)|{r} を {0} の順序で並べ替える
List|forEach(action)|{r} の各要素に対して {0} を順に実行する
List|stream()|={r} の要素を順に流すストリーム
List|iterator()|={r} の要素を順にたどる反復子
List|of(items)|={a} を要素とする変更不可のリスト
Map|put(k, v)|{r} にキー {0}・値 {1} の対応を登録する（同じキーがあれば上書き）
Map|get(k)|={r} でキー {0} に対応する値（なければ null）
Map|getOrDefault(k, d)|={r} でキー {0} に対応する値（なければ {1}）
Map|containsKey(k)|={r} にキー {0} があるかどうか
Map|containsValue(v)|={r} に値 {0} があるかどうか
Map|remove(k)|{r} からキー {0} の対応を削除する
Map|size()|={r} の対応の件数
Map|isEmpty()|={r} が空かどうか
Map|clear()|{r} の対応をすべて削除する
Map|keySet()|={r} の全キーの集合
Map|values()|={r} の全値の集まり
Map|entrySet()|={r} の（キー, 値）の組の集合
Map|putIfAbsent(k, v)|{r} にキー {0} がなければ値 {1} を登録する
Set|add(e)|{r} に {0} を追加する（既にあれば何もしない）
Set|contains(o)|={r} が {0} を含むかどうか
Set|remove(o)|{r} から {0} を削除する
Set|size()|={r} の要素数
Set|isEmpty()|={r} が空かどうか
Set|clear()|{r} の要素をすべて削除する
Math|max(a, b)|={0} と {1} の大きい方
Math|min(a, b)|={0} と {1} の小さい方
Math|abs(x)|={0} の絶対値
Math|sqrt(x)|={0} の平方根
Math|pow(a, b)|={0} の {1} 乗
Math|random()|=0 以上 1 未満の乱数
Math|round(x)|={0} を四捨五入した整数
Math|floor(x)|={0} 以下の最大の整数値
Math|ceil(x)|={0} 以上の最小の整数値
Integer|parseInt(s)|=文字列 {0} を整数に変換した値（変換できなければ例外）
Integer|valueOf(x)|={0} を Integer にした値
Integer|toString(x)|={0} を文字列にした値
Double|parseDouble(s)|=文字列 {0} を小数に変換した値（変換できなければ例外）
Arrays|asList(items)|={a} を要素とする固定長のリスト
Arrays|sort(a)|配列 {0} を昇順に並べ替える
Arrays|toString(a)|=配列 {0} の内容を表す文字列
Arrays|fill(a, v)|配列 {0} の全要素を {1} にする
Arrays|copyOf(a, n)|=配列 {0} を長さ {1} で複製した新しい配列
Collections|sort(list)|リスト {0} を昇順に並べ替える
Collections|reverse(list)|リスト {0} の並びを逆にする
Collections|shuffle(list)|リスト {0} の並びを無作為に入れ替える
Collections|max(c)|={0} の最大の要素
Collections|min(c)|={0} の最小の要素
Objects|equals(a, b)|={0} と {1} が等しいかどうか（null でも安全に比較）
Objects|requireNonNull(x)|{0} が null なら例外を投げ、そうでなければそのまま返す
Objects|isNull(x)|={0} が null かどうか
Scanner|nextLine()|={r} から 1 行読み取った文字列
Scanner|nextInt()|={r} から読み取った次の整数
Scanner|next()|={r} から読み取った次の単語
Scanner|hasNext()|={r} にまだ入力が残っているかどうか
Scanner|hasNextLine()|={r} に次の行があるかどうか
Scanner|close()|{r} を閉じる
Thread|sleep(ms)|{0} ミリ秒のあいだ現在のスレッドを止める
`,
  javascript: `
console|log(items)|{a} をコンソールに出力する
console|error(items)|{a} をエラーとしてコンソールに出力する
console|warn(items)|{a} を警告としてコンソールに出力する
console|info(items)|{a} を情報としてコンソールに出力する
console|table(data)|{0} を表形式でコンソールに出力する
Math|max(items)|={a} のうち最大の値
Math|min(items)|={a} のうち最小の値
Math|floor(x)|={0} の小数点以下を切り捨てた値
Math|ceil(x)|={0} の小数点以下を切り上げた値
Math|round(x)|={0} を四捨五入した値
Math|trunc(x)|={0} の小数部分を取り除いた値
Math|abs(x)|={0} の絶対値
Math|sqrt(x)|={0} の平方根
Math|pow(a, b)|={0} の {1} 乗
Math|random()|=0 以上 1 未満の乱数
JSON|parse(text)|=JSON 文字列 {0} を解析して得た値
JSON|stringify(value)|={0} を JSON 文字列にした値
Object|keys(o)|={0} のキー（プロパティ名）の配列
Object|values(o)|={0} の値の配列
Object|entries(o)|={0} の [キー, 値] の組の配列
Object|assign(target, sources)|{0} に残りの引数のプロパティを上書きコピーする
Object|freeze(o)|{0} を変更できないよう凍結する
ArrayStatic|isArray(x)|={0} が配列かどうか
ArrayStatic|from(x)|={0} から作った新しい配列
ArrayStatic|of(items)|={a} を要素とする新しい配列
Number|isInteger(x)|={0} が整数かどうか
Number|isNaN(x)|={0} が NaN かどうか
Number|parseFloat(s)|=文字列 {0} を小数として解釈した値
Promise|all(list)|={0} のすべてが完了したときに結果の配列で完了する Promise
Promise|resolve(v)|={0} で完了済みの Promise
Promise|reject(e)|={0} を理由に失敗した Promise
Array|push(items)|{r} の末尾に {a} を追加する
Array|pop()|{r} の末尾の要素を取り除く（取り除いた要素が結果になる）
Array|shift()|{r} の先頭の要素を取り除く（取り除いた要素が結果になる）
Array|unshift(items)|{r} の先頭に {a} を追加する
Array|map(fn)|={r} の各要素に {0} を適用した結果を集めた新しい配列
Array|filter(fn)|={r} のうち {0} が真を返す要素だけを集めた新しい配列
Array|forEach(fn)|{r} の各要素に対して {0} を順に実行する
Array|reduce(fn, init)|={r} の要素を {0} で順にまとめた 1 つの値（引数: {a}）
Array|find(fn)|={r} のうち {0} が真を返す最初の要素（なければ undefined）
Array|findIndex(fn)|={r} のうち {0} が真を返す最初の要素の位置（なければ -1）
Array|some(fn)|={r} に {0} が真を返す要素が 1 つでもあるかどうか
Array|every(fn)|={r} のすべての要素で {0} が真を返すかどうか
Array|includes(x)|={r} が {0} を含むかどうか
Array|indexOf(x)|={r} の中で {0} が最初に現れる位置（なければ -1）
Array|join(sep)|={r} の要素を区切り（{a}）で連結した文字列
Array|slice(begin, end)|={r} の一部（位置 {a}）を取り出した新しい配列
Array|splice(start, count)|{r} の位置 {0} から要素を削除・挿入する（配列自体を変更）
Array|concat(items)|={r} と {a} をつなげた新しい配列
Array|sort(compare)|{r} を並べ替える（配列自体を変更）
Array|reverse()|{r} の並びを逆にする（配列自体を変更）
Array|flat()|={r} の入れ子を 1 段ほどいた新しい配列
String|toUpperCase()|={r} を大文字にした文字列
String|toLowerCase()|={r} を小文字にした文字列
String|trim()|={r} の前後の空白を除いた文字列
String|split(sep)|={r} を {0} で区切った配列
String|includes(s)|={r} が {0} を含むかどうか
String|startsWith(s)|={r} が {0} で始まるかどうか
String|endsWith(s)|={r} が {0} で終わるかどうか
String|indexOf(s)|={r} の中で {0} が最初に現れる位置（なければ -1）
String|slice(begin, end)|={r} の一部（位置 {a}）を取り出した文字列
String|substring(begin, end)|={r} の一部（位置 {a}）を取り出した文字列
String|replace(a, b)|={r} の中で最初に一致した {0} を {1} に置き換えた文字列
String|replaceAll(a, b)|={r} の中の {0} をすべて {1} に置き換えた文字列
String|padStart(n, s)|={r} の先頭を埋めて長さ {0} にした文字列
String|charAt(i)|={r} の {0} 番目（0 始まり）の文字
String|repeat(n)|={r} を {0} 回くり返した文字列
Map|set(k, v)|{r} にキー {0}・値 {1} の対応を登録する（同じキーがあれば上書き）
Map|get(k)|={r} でキー {0} に対応する値（なければ undefined）
Map|has(k)|={r} にキー {0} があるかどうか
Map|delete(k)|{r} からキー {0} の対応を削除する
Map|clear()|{r} の対応をすべて削除する
Map|forEach(fn)|{r} の各対応に対して {0} を順に実行する
Map|keys()|={r} の全キーの並び
Map|values()|={r} の全値の並び
Map|entries()|={r} の [キー, 値] の組の並び
Set|add(x)|{r} に {0} を追加する（既にあれば何もしない）
Set|has(x)|={r} が {0} を含むかどうか
Set|delete(x)|{r} から {0} を削除する
Set|clear()|{r} の要素をすべて削除する
Set|forEach(fn)|{r} の各要素に対して {0} を順に実行する
document|getElementById(id)|=id が {0} の要素（なければ null）
document|querySelector(sel)|=セレクタ {0} に合う最初の要素（なければ null）
document|querySelectorAll(sel)|=セレクタ {0} に合うすべての要素の一覧
document|createElement(tag)|={0} 要素を新しく作ったもの（まだ画面には追加されない）
document|addEventListener(type, fn)|文書で {0} イベントが起きたら {1} を実行するよう登録する
|parseInt(s)|=文字列 {0} を整数として解釈した値（解釈できなければ NaN）
|parseFloat(s)|=文字列 {0} を小数として解釈した値（解釈できなければ NaN）
|isNaN(x)|={0} が数値でない（NaN になる）かどうか
|setTimeout(fn, ms)|{1} ミリ秒後に {0} を 1 回実行するよう予約する
|setInterval(fn, ms)|{1} ミリ秒ごとに {0} をくり返し実行するよう予約する
|clearTimeout(id)|{0} の予約（setTimeout）を取り消す
|clearInterval(id)|{0} のくり返し予約（setInterval）を取り消す
|alert(msg)|{0} を警告ダイアログで表示する（ブラウザ環境）
|String(x)|={0} を文字列に変換した値
|Number(x)|={0} を数値に変換した値
|Boolean(x)|={0} を真偽値に変換した値
|require(id)|=モジュール {0} を読み込んだ結果（CommonJS 環境）
`,
  python: `
|print(items)|{a} を標準出力に表示する
|len(x)|={0} の要素数（長さ）
|range(args)|=range({a}) が表す整数の並び（終了値は含まない）
|int(x)|={0} を整数に変換した値
|float(x)|={0} を小数に変換した値
|str(x)|={0} を文字列に変換した値
|bool(x)|={0} を真偽値に変換した値
|list(x)|={a} から作った新しいリスト
|dict(x)|={a} から作った新しい辞書
|set(x)|={a} から作った新しい集合
|tuple(x)|={a} から作ったタプル
|input(prompt)|=キーボードから 1 行読み取った文字列（表示メッセージ: {a}）
|sum(xs)|={0} の要素の合計
|max(args)|={a} のうち最大の値
|min(args)|={a} のうち最小の値
|abs(x)|={0} の絶対値
|round(x)|={a} を丸めた値
|sorted(xs)|={0} を並べ替えた新しいリスト（元は変更しない）
|reversed(xs)|={0} を逆順にたどる並び
|enumerate(xs)|={0} の（番号, 要素）の組の並び
|zip(args)|={a} の同じ位置の要素を組にした並び
|map(fn, xs)|={1} の各要素に {0} を適用した結果の並び
|filter(fn, xs)|={1} のうち {0} が真を返す要素の並び
|open(path, mode)|=ファイル {0} を開いたファイルオブジェクト（引数: {a}）
|isinstance(x, t)|={0} が {1} 型（またはその派生型）かどうか
|type(x)|={0} の型
|any(xs)|={0} に真の要素が 1 つでもあるかどうか
|all(xs)|={0} の要素がすべて真かどうか
|super()|=親クラスとして扱った自身（親のメソッドを呼ぶためのもの）
list|append(x)|{r} の末尾に {0} を追加する
list|extend(xs)|{r} の末尾に {0} の全要素を追加する
list|insert(i, x)|{r} の位置 {0} に {1} を挿入する
list|remove(x)|{r} から最初に見つかった {0} を削除する
list|pop(i)|{r} から要素を取り除く（引数なしなら末尾。取り除いた要素が結果になる）
list|clear()|{r} の要素をすべて削除する
list|sort()|{r} を並べ替える（リスト自体を変更）
list|reverse()|{r} の並びを逆にする（リスト自体を変更）
list|index(x)|={r} の中で {0} が最初に現れる位置（なければ例外）
list|count(x)|={r} の中の {0} の個数
list|copy()|={r} の浅い複製
dict|get(k, d)|={r} でキー {0} に対応する値（なければ既定値。引数: {a}）
dict|keys()|={r} の全キーの並び
dict|values()|={r} の全値の並び
dict|items()|={r} の（キー, 値）の組の並び
dict|pop(k)|{r} からキー {0} の対応を取り除く（その値が結果になる）
dict|update(other)|{r} に {0} の対応を上書きで取り込む
dict|setdefault(k, d)|{r} にキー {0} がなければ既定値を登録し、その値を得る
dict|clear()|{r} の対応をすべて削除する
str|upper()|={r} を大文字にした文字列
str|lower()|={r} を小文字にした文字列
str|strip()|={r} の前後の空白を除いた文字列
str|split(sep)|={r} を区切り（{a}）で分けたリスト
str|join(xs)|={0} の要素を {r} を区切りとして連結した文字列
str|replace(a, b)|={r} の中の {0} を {1} に置き換えた文字列
str|startswith(s)|={r} が {0} で始まるかどうか
str|endswith(s)|={r} が {0} で終わるかどうか
str|format(args)|={r} の波括弧の部分に {a} を埋め込んだ文字列
str|find(s)|={r} の中で {0} が最初に現れる位置（なければ -1）
str|isdigit()|={r} が数字だけでできているかどうか
str|count(s)|={r} の中の {0} の出現回数
set|add(x)|{r} に {0} を追加する（既にあれば何もしない）
set|remove(x)|{r} から {0} を削除する（なければ例外）
set|discard(x)|{r} から {0} を削除する（なくても何もしない）
set|clear()|{r} の要素をすべて削除する
set|union(other)|={r} と {0} を合わせた新しい集合
math|sqrt(x)|={0} の平方根
math|floor(x)|={0} 以下の最大の整数
math|ceil(x)|={0} 以上の最小の整数
math|pow(a, b)|={0} の {1} 乗
math|fabs(x)|={0} の絶対値
os|getcwd()|=現在の作業ディレクトリのパス
os|listdir(p)|=ディレクトリ {a} の中の名前のリスト
os|makedirs(p)|ディレクトリ {0} を（途中の階層も含めて）作成する
os|remove(p)|ファイル {0} を削除する
os|getenv(k)|=環境変数 {0} の値（なければ None）
os.path|join(parts)|={a} をパス区切りでつないだパス文字列
os.path|exists(p)|=パス {0} が存在するかどうか
os.path|basename(p)|=パス {0} の最後の名前部分
os.path|dirname(p)|=パス {0} のディレクトリ部分
os.path|isfile(p)|=パス {0} がファイルかどうか
os.path|isdir(p)|=パス {0} がディレクトリかどうか
json|loads(s)|=JSON 文字列 {0} を解析して得た値
json|dumps(o)|={0} を JSON 文字列にした値
json|load(f)|=ファイル {0} から JSON を読み込んで得た値
json|dump(o, f)|{0} を JSON としてファイル {1} に書き出す
random|random()|=0 以上 1 未満の乱数
random|randint(a, b)|={0} 以上 {1} 以下の整数の乱数
random|choice(xs)|={0} から無作為に選んだ 1 要素
random|shuffle(xs)|{0} の並びを無作為に入れ替える（リスト自体を変更）
sys|exit(code)|プログラムを終了する（終了コード: {a}）
time|sleep(s)|{0} 秒のあいだ処理を止める
time|time()|=現在時刻（1970 年 1 月 1 日からの秒数）
re|match(p, s)|=文字列 {1} の先頭がパターン {0} に一致した結果（一致しなければ None）
re|search(p, s)|=文字列 {1} の中でパターン {0} に最初に一致した結果（なければ None）
re|sub(p, r, s)|=文字列 {2} の中でパターン {0} に一致した部分を {1} に置き換えた文字列
re|findall(p, s)|=文字列 {1} の中でパターン {0} に一致した部分すべてのリスト
re|compile(p)|=パターン {0} をコンパイルした正規表現オブジェクト
`,
};

const ENTRIES = [];
const BY_KEY = new Map();
const BY_NAME = new Map();
const OWNERS = new Set();

for (const [lang, raw] of Object.entries(RAW)) {
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    const p = line.split('|');
    if (p.length < 3) continue;
    const m = /^([\w$]+)(\(.*\))$/.exec(p[1]);
    if (!m) continue;
    let desc = p.slice(2).join('|');
    const noun = desc.startsWith('=');
    if (noun) desc = desc.slice(1);
    const e = { lang, owner: p[0], name: m[1], sig: m[2], desc, noun };
    ENTRIES.push(e);
    BY_KEY.set(`${lang}:${e.owner}.${e.name}`, e);
    const nk = `${lang}:${e.name}`;
    if (!BY_NAME.has(nk)) BY_NAME.set(nk, []);
    BY_NAME.get(nk).push(e);
    OWNERS.add(`${lang}:${e.owner}`);
  }
}

export function lookupApi(lang, owner, name) {
  return BY_KEY.get(`${lang}:${owner}.${name}`) || null;
}

export function hasOwner(lang, owner) {
  return OWNERS.has(`${lang}:${owner}`);
}

export function candidatesByName(lang, name) {
  return BY_NAME.get(`${lang}:${name}`) || [];
}

export function apiLabel(e) {
  const meta = API_META[e.lang];
  return `${e.owner ? e.owner + '.' : ''}${e.name}${e.sig}（${meta.version}・${meta.source}）`;
}

export function fill(desc, recv, args) {
  const a = args || [];
  return desc
    .replace(/\{r\}/g, recv || '対象')
    .replace(/\{a\}/g, a.length ? a.join('、') : '引数なし')
    .replace(/\{(\d)\}/g, (_, i) => (a[Number(i)] !== undefined ? a[Number(i)] : '（省略）'));
}

export function searchApi(query, lang, limit = 40) {
  const q = String(query || '').trim().toLowerCase();
  const out = [];
  if (!q) return out;
  const exact = [], partial = [];
  for (const e of ENTRIES) {
    if (lang && e.lang !== lang) continue;
    const full = `${e.owner}.${e.name}`.toLowerCase();
    if (e.name.toLowerCase() === q || full === q) exact.push(e);
    else if (q.length >= 2 && (full.includes(q) || e.desc.includes(query.trim()))) partial.push(e);
  }
  for (const e of exact.concat(partial)) {
    if (out.length >= limit) break;
    out.push({ ...e, label: apiLabel(e), text: fill(e.desc, 'レシーバ', []).replace(/引数なし/g, '引数') });
  }
  return out;
}

export function apiCount() {
  const c = {};
  for (const e of ENTRIES) c[e.lang] = (c[e.lang] || 0) + 1;
  return c;
}
