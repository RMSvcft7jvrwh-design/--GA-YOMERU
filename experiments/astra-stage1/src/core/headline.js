// Stage1: 一次表示用の見出し（headline）を作る純粋関数。依存なし。
// 詳細字幕 sub は読むだけで変更しない。conf / defs / refs / ev にも触れない。
// 出所の分かる警告だけをまとめる。原文と同じ表記の警告は対象外。
const MAX = 100;
const ELEM = 'を要素とする';
const MARK = '…（中略・全文は詳細）…';
const INIT = ' で初期化する';

function len(s) {
  return Array.from(s).length;
}

// 文末の述語（操作）部分。最後の空白以降、なければ末尾 12 文字。
function tailOf(chars) {
  const start = Math.max(0, chars.length - 30);
  let sp = -1;
  for (let i = chars.length - 2; i >= start; i--) {
    if (chars[i] === ' ') { sp = i; break; }
  }
  return chars.slice(sp >= 0 ? sp : Math.max(0, chars.length - 12)).join('');
}

// 旧形式の単体呼び出しは、引用のない既知の定型文だけに対応。
const LEGACY = ['（型が未解決または辞書未収録のため具体的な動作は不明）', '（同じ警告）'];

export function headlineFor(sub, qualifiers) {
  if (typeof sub !== 'string' || !sub.trim()) return '';
  const phrases = qualifiers ?? (/["']/.test(sub) ? [] : LEGACY);
  let body = sub;
  const reasons = [];
  for (const phrase of phrases) {
    if (!phrase || !body.includes(phrase)) continue;
    body = body.replaceAll(phrase, '');
    if (phrase !== '（同じ警告）') reasons.push(phrase);
  }
  const labels = reasons.map(q => q.includes('型が未解決または') ? '型未解決または辞書未収録'
    : q.includes('型が未解決') ? '型未解決' : q.includes('辞書未収録') ? '辞書未収録'
    : q.includes('定義が見つからない') ? '定義不明' : q.includes('ファイルの外') ? '外部定義'
    : q.includes('実行時') ? '実行時に決定' : '候補複数');
  const summary = '（' + [...new Set(labels)].join('・') + '。詳細を参照）';
  const qual = reasons.length > 1
    ? len(summary) <= 40 && new Set(labels).size === reasons.length ? summary : `（異なる注意点が${reasons.length}種類・詳細を参照）`
    : reasons[0] || '';
  if (len(sub) <= MAX && body.length + qual.length === sub.length) return sub;
  if (len(body) + len(qual) <= MAX) return body + qual;

  const budget = MAX - len(qual);
  // 引用中の日本語をリストやメソッドの説明として再解釈しない。
  const decl = /["']/.test(body) ? '' : (/^(.{1,60}? を宣言し、)/.exec(body) || [])[1] || '';
  const isInit = /で初期化する。?$/.test(body);

  // 長いコレクション初期化: 要素の中身は詳細に任せる（個数は数えない）。
  const idx = body.indexOf(ELEM);
  if (decl && idx > decl.length && idx === body.lastIndexOf(ELEM)) {
    const cand = decl + '詳細欄の要素を持つ' + body.slice(idx + ELEM.length);
    if (len(cand) <= budget) return cand + qual;
  }

  // メソッド連鎖による初期化: 名前の並びだけを述べる（各メソッドの意味は断定しない）。
  if (decl && isInit) {
    const names = Array.from(body.matchAll(/([A-Za-z_$][\w$]*) メソッドを/g), (m) => m[1]);
    if (names.length >= 2) {
      const rm = /([A-Za-z_$][\w$.]*) の ([A-Za-z_$][\w$]*) メソッドを/.exec(body);
      if (rm && rm[2] === names[0]) names[0] = rm[1] + '.' + names[0];
      const variants = [names.join(' → ')];
      if (names.length > 3) variants.push(names[0] + ' → ' + names[1] + ' → … → ' + names[names.length - 1]);
      for (const v of variants) {
        const cand = decl + v + ' の結果' + INIT;
        if (len(cand) <= budget) return cand + qual;
      }
    }
  }

  // 最終手段: 先頭と文末の述語を残し、中略を明示する。
  const chars = Array.from(body);
  const tail = tailOf(chars);
  const headLen = Math.max(0, budget - len(MARK) - len(tail));
  return chars.slice(0, headLen).join('') + MARK + tail + qual;
}

// 行オブジェクトに headline だけを追加する。他のフィールドは変更しない。
export function addHeadlines(lines, caps = []) {
  if (!Array.isArray(lines)) return lines;
  for (const l of lines) {
    if (l && typeof l.sub === 'string' && l.sub.trim()) l.headline = headlineFor(l.sub, caps[l.n - 1]?.qualifiers ?? []);
  }
  return lines;
}
