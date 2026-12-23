// JavaScript の言語別規則（TypeScript の近似解析にも使用）。
import { F, named, kids, clip } from './explain.js';

const GLOBALS = { console: 'console', Math: 'Math', JSON: 'JSON', Object: 'Object', Array: 'ArrayStatic', Number: 'Number', Promise: 'Promise' };
const CTORS = { Map: 'Map', Set: 'Set', Array: 'Array', String: 'String' };

export const javascript = {
  id: 'javascript',
  label: 'JavaScript',
  plainKinds: ['function', 'class'],
  defKinds: { function_declaration: 'function', generator_function_declaration: 'function', class_declaration: 'class', method_definition: 'method' },
  literalType(n) {
    if (n.type === 'array') return 'Array';
    if (n.type === 'string' || n.type === 'template_string') return 'String';
    return null;
  },
  ctorType(name, E) {
    return CTORS[name] && !E.bound.has(name) ? { owner: CTORS[name], rank: 0, why: '' } : null;
  },
  globalType(name) {
    if (GLOBALS[name]) return { owner: GLOBALS[name], rank: 0, label: `${name} は JavaScript の組み込みオブジェクト（このファイル内で再定義されていない）` };
    if (name === 'document') return { owner: 'document', rank: 1, label: 'document はブラウザ環境の組み込みと推測（実行環境に依存）' };
    return null;
  },
  handlers: {
    import_statement: (n, E) => {
      const srcN = F(n, 'source');
      const mod = srcN ? srcN.text.replace(/^['"`]|['"`]$/g, '') : '?';
      const line = n.startPosition.row + 1;
      const names = [];
      const add = (local, member, kind) => {
        names.push(local);
        E.importNames.set(local, { module: mod, member, kind, line });
        E.imports.push({ local, module: mod, member, line });
      };
      const clause = named(n).find((c) => c.type === 'import_clause');
      for (const c of named(clause)) {
        if (c.type === 'identifier') add(c.text, 'default', 'default');
        else if (c.type === 'namespace_import') { const id = named(c).find((x) => x.type === 'identifier'); if (id) add(id.text, '*', 'namespace'); }
        else if (c.type === 'named_imports') {
          for (const s of named(c)) {
            if (s.type !== 'import_specifier') continue;
            const nm = F(s, 'name'), al = F(s, 'alias');
            if (nm) add((al || nm).text, nm.text, 'named');
          }
        }
      }
      if (!names.length) E.imports.push({ local: '', module: mod, member: '', line });
      E.say(n, names.length ? `モジュール ${mod} から ${clip(names.join('、'), 40)} を取り込む（import）` : `モジュール ${mod} を読み込む（import。名前は取り込まない）`);
    },
    export_statement: (n, E) => {
      const decl = F(n, 'declaration'), val = F(n, 'value');
      const row = n.startPosition.row;
      if (decl) {
        E.walk(decl);
        const c = E.caps[row];
        if (c && c.parts.length) c.parts[0] = `【export: 他のファイルから使えるよう公開】${c.parts[0]}`;
        else E.sayRow(row, '次の宣言を他のファイルから使えるよう公開する（export）');
      } else if (val) E.say(n, `${E.ex(val)} をこのモジュールの既定の公開値にする（export default）`);
      else E.say(n, `${clip(n.text.replace(/^export\s*/, ''), 40)} を他のファイルから使えるよう公開する（export）`);
    },
    lexical_declaration: 'hVarDecl', variable_declaration: 'hVarDecl',
    function_declaration: 'hFunc', generator_function_declaration: 'hFunc', method_definition: 'hFunc',
    class_declaration: 'hClass',
    field_definition: (n, E) => {
      const p = F(n, 'property') || named(n)[0], v = F(n, 'value');
      E.say(n, `クラスのフィールド ${p ? p.text : '?'} を${v ? ` ${E.ex(v)} で初期化して` : ''}用意する`);
    },
    expression_statement: 'hExpr',
    if_statement: 'hIf', for_statement: 'hFor', for_in_statement: 'hForEach', while_statement: 'hWhile', do_statement: 'hDo',
    return_statement: 'hReturn', break_statement: 'hBreak', continue_statement: 'hContinue', throw_statement: 'hThrow',
    try_statement: 'hTry', switch_statement: 'hSwitch',
    empty_statement: () => {},
    debugger_statement: (n, E) => E.say(n, 'デバッガが接続されていれば、ここで実行を一時停止する'),
    labeled_statement: (n, E) => { for (const c of named(n)) E.walk(c); },
  },
};

// kids は将来の拡張（修飾子トークンの判定）用に再輸出しておく。
export const _tokens = (n) => kids(n).map((c) => c.type);
