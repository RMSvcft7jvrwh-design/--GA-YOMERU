// Stage1: 一次表示用の見出し（headline）を作る純粋関数。依存なし。
// 詳細字幕 sub は読むだけで変更しない。conf / defs / refs / ev にも触れない。
// 保証: 100 文字以内（但し書き込み）、不確実性の但し書きは 1 回、文末の操作（述語）を残す、要素数などを数えない。
const UNK = /（[^（）]*(?:不明|未解決|未収録|同じ警告)[^（）]*）/g;
const MAX = 100;
const ELEM = 'を要素とする';
const MARK = '…（中略・全文は詳細）…';
const INIT = ' で初期化する';

function tidy(s) {
  return s.replace(/ {2,}/g, ' ').replace(/ ([、。])/g, '$1').trim();
}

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

export function headlineFor(sub) {
  if (typeof sub !== 'string' || !sub.trim()) return '';
  const found = sub.match(UNK) || [];
  // 不確実性の但し書きは 1 回だけ残す（元の文言をそのまま使う）。
  let qual = found.find((p) => !p.includes('同じ警告')) || found[0] || '';
  if (len(qual) > 40) qual = '（不確実な点あり・詳細を参照）';
  const body = found.length ? tidy(sub.replace(UNK, '')) : sub;
  if (len(body) + len(qual) <= MAX) return body + qual;

  const budget = MAX - len(qual);
  const decl = (/^(.{1,60}? を宣言し、)/.exec(body) || [])[1] || '';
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
export function addHeadlines(lines) {
  if (!Array.isArray(lines)) return lines;
  for (const l of lines) {
    if (l && typeof l.sub === 'string' && l.sub.trim()) l.headline = headlineFor(l.sub);
  }
  return lines;
}
