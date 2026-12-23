// Python の言語別規則。
import { F, named, clip, idents } from './explain.js';
import { hasOwner } from './dict-api.js';

const LIT = { list: 'list', list_comprehension: 'list', dictionary: 'dict', dictionary_comprehension: 'dict', string: 'str', concatenated_string: 'str', set: 'set', set_comprehension: 'set' };
const CTORS = { list: 'list', dict: 'dict', set: 'set', str: 'str' };

export const python = {
  id: 'python',
  label: 'Python',
  plainKinds: ['function', 'class'],
  defKinds: { function_definition: 'function', class_definition: 'class' },
  literalType(n) {
    return LIT[n.type] || null;
  },
  ctorType(name, E) {
    return CTORS[name] && !E.bound.has(name) ? { owner: CTORS[name], rank: 0, why: '' } : null;
  },
  memberType(root, o, p, E) {
    if (o.type !== 'identifier') return null;
    const imp = E.importNames.get(o.text);
    if (!imp || imp.kind !== 'module' || E.lookup(o.text)) return null;
    const owner = `${imp.module}.${p.text}`;
    return hasOwner('python', owner) ? { owner, rank: 0, label: `${root} は L${imp.line} で import したモジュール ${imp.module} の一部` } : null;
  },
  handlers: {
    import_statement: (n, E) => {
      const line = n.startPosition.row + 1, mods = [];
      for (const c of named(n)) {
        let mod = null, local = null;
        if (c.type === 'dotted_name') { mod = c.text; local = mod.split('.')[0]; if (local !== mod) { E.importNames.set(local, { module: local, kind: 'module', line }); } }
        else if (c.type === 'aliased_import') { const nm = F(c, 'name'), al = F(c, 'alias'); if (nm && al) { mod = nm.text; local = al.text; } }
        if (!mod) continue;
        if (local === mod || c.type === 'aliased_import') E.importNames.set(local, { module: mod, kind: 'module', line });
        E.imports.push({ local, module: mod, member: '', line });
        mods.push(local === mod ? mod : `${mod}（${local} という名前で）`);
      }
      E.say(n, `モジュール ${clip(mods.join('、'), 50)} を取り込む（import）`);
    },
    import_from_statement: (n, E) => {
      const line = n.startPosition.row + 1;
      const m = F(n, 'module_name');
      const mod = m ? m.text : '?';
      const names = [];
      for (const c of named(n)) {
        if (m && c.startIndex === m.startIndex) continue;
        let member = null, local = null;
        if (c.type === 'dotted_name') { member = c.text; local = c.text; }
        else if (c.type === 'aliased_import') { const nm = F(c, 'name'), al = F(c, 'alias'); if (nm && al) { member = nm.text; local = al.text; } }
        else if (c.type === 'wildcard_import') { names.push('すべての公開名（*）'); E.imports.push({ local: '*', module: mod, member: '*', line }); continue; }
        if (!member) continue;
        E.importNames.set(local, { module: mod, member, kind: 'member', line });
        E.imports.push({ local, module: mod, member, line });
        names.push(local === member ? member : `${member}（${local} という名前で）`);
      }
      E.say(n, `モジュール ${mod} から ${clip(names.join('、'), 50)} を取り込む（import）`);
    },
    future_import_statement: (n, E) => E.say(n, `将来の言語機能を有効にする指定（${clip(n.text, 40)}）`),
    function_definition: 'hFunc',
    class_definition: 'hClass',
    decorated_definition: (n, E) => {
      for (const c of named(n)) {
        if (c.type !== 'decorator') continue;
        E.note(1, 'デコレータの効果は定義次第のため推測');
        E.sayRow(c.startPosition.row, `デコレータ ${clip(c.text, 30)} を下の定義に適用する（定義を包んで機能を加える。具体的な効果はデコレータ次第）`);
      }
      E.walk(F(n, 'definition'));
    },
    expression_statement: 'hExpr',
    if_statement: (n, E) => {
      const c = F(n, 'condition');
      const main = c && /^__name__\s*==\s*['"]__main__['"]$/.test(c.text.trim());
      E.hIf(n, false, main ? 'このファイルが直接実行された場合だけ、次を実行する（import されたときは実行しない）' : null);
    },
    for_statement: 'hForEach', while_statement: 'hWhile', try_statement: 'hTry',
    with_statement: (n, E) => {
      const clause = named(n).find((c) => c.type === 'with_clause');
      const parts = [];
      for (const it of named(clause)) {
        const v = F(it, 'value') || named(it)[0];
        if (v && v.type === 'as_pattern') {
          const x = named(v)[0], al = F(v, 'alias');
          for (const id of idents(al)) E.declVar(id, null, n.startPosition.row + 1, 'var');
          parts.push(`${E.ex(x)} を ${al ? clip(al.text, 20) : '?'} という名前で使う`);
        } else if (v) parts.push(`${E.ex(v)} を使う`);
      }
      E.say(n, `${parts.join('、') || clip(n.text.split('\n')[0], 40)}。このブロックを抜けるときに後始末（閉じる等）が自動で行われる（with）`);
      E.walk(F(n, 'body'));
    },
    return_statement: 'hReturn', break_statement: 'hBreak', continue_statement: 'hContinue', raise_statement: 'hThrow',
    pass_statement: (n, E) => E.say(n, '何もしない（文が必要な場所を埋めるための pass）'),
    assert_statement: (n, E) => E.say(n, `「${E.ex(named(n)[0])}」が成り立つことを確認する（成り立たなければ AssertionError）`),
    delete_statement: (n, E) => E.say(n, `${clip(n.text.replace(/^del\s+/, ''), 30)} を削除する（del）`),
    global_statement: (n, E) => E.say(n, `${clip(n.text.replace(/^global\s+/, ''), 30)} を関数の外（モジュール）の変数として扱うと宣言する`),
    nonlocal_statement: (n, E) => E.say(n, `${clip(n.text.replace(/^nonlocal\s+/, ''), 30)} を外側の関数の変数として扱うと宣言する`),
    else_clause: (n, E) => {
      E.sayRow(n.startPosition.row, '繰り返しが break で中断されずに終わった場合に実行する処理（else）', n.endPosition.row);
      E.walk(F(n, 'body') || named(n)[0]);
    },
  },
};
