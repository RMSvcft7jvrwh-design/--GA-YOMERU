// Java の言語別規則。共通エンジン（explain.js）の部品を節の種類に対応付ける。
import { F, named, clip } from './explain.js';

// 型名 → [辞書上の所有者, パッケージ]
const TYPES = {
  List: ['List', 'java.util'], ArrayList: ['List', 'java.util'], LinkedList: ['List', 'java.util'],
  Map: ['Map', 'java.util'], HashMap: ['Map', 'java.util'], TreeMap: ['Map', 'java.util'], LinkedHashMap: ['Map', 'java.util'],
  Set: ['Set', 'java.util'], HashSet: ['Set', 'java.util'], TreeSet: ['Set', 'java.util'], LinkedHashSet: ['Set', 'java.util'],
  Scanner: ['Scanner', 'java.util'], Arrays: ['Arrays', 'java.util'], Collections: ['Collections', 'java.util'], Objects: ['Objects', 'java.util'],
  String: ['String', 'java.lang'], StringBuilder: ['StringBuilder', 'java.lang'], Math: ['Math', 'java.lang'],
  Integer: ['Integer', 'java.lang'], Double: ['Double', 'java.lang'], Thread: ['Thread', 'java.lang'],
};

function resolveType(typeText, E) {
  const base = String(typeText).replace(/<[\s\S]*$/, '').trim();
  if (/\[\]\s*$/.test(typeText)) return null;
  if (E.findDef(base, ['class', 'interface', 'enum'])) return { owner: base, user: true, rank: 0, label: `${clip(typeText, 28)} 型（このファイルで定義）と宣言` };
  const T = TYPES[base];
  if (!T) return null;
  if (T[1] === 'java.lang') return { owner: T[0], rank: 0, label: `${clip(typeText, 28)} 型（java.lang）と宣言` };
  if (E.javaImports.has(`${T[1]}.${base}`) || E.javaImports.has(`${T[1]}.*`)) return { owner: T[0], rank: 0, label: `${clip(typeText, 28)} 型と宣言（${T[1]}.${base} の import を確認）` };
  return { owner: T[0], rank: 1, label: `${clip(typeText, 28)} 型と宣言（${T[1]} の import が見つからないため推測）` };
}

export const java = {
  id: 'java',
  label: 'Java',
  plainKinds: ['method'],
  defKinds: {
    class_declaration: 'class', interface_declaration: 'interface', enum_declaration: 'enum', record_declaration: 'class',
    method_declaration: 'method', constructor_declaration: 'constructor',
  },
  literalType(n) {
    return n.type === 'string_literal' ? 'String' : null;
  },
  ctorType(name, E) {
    const r = resolveType(name, E);
    return r && !r.user ? { owner: r.owner, rank: r.rank, why: r.rank ? 'import が見つからないため推測' : '' } : null;
  },
  resolveType,
  globalType(name, E) {
    const r = resolveType(name, E);
    return r && !r.user ? { owner: r.owner, rank: r.rank, label: `${name} は標準クラス（${TYPES[name][1]}）${r.rank ? '。import が見つからないため推測' : ''}` } : null;
  },
  memberType(root, o, p, E) {
    if ((root === 'System.out' || root === 'System.err') && !E.bound.has('System')) return { owner: 'System.out', rank: 0, label: `${root} は java.lang.System の標準${root.endsWith('err') ? 'エラー' : ''}出力` };
    return null;
  },
  // フィールドは宣言位置より前のメソッドからも見えるので、クラスに入る時点で先に登録する。
  preClass(n, E) {
    for (const m of named(F(n, 'body'))) {
      if (m.type !== 'field_declaration') continue;
      const ty = F(m, 'type');
      for (const d of named(m)) {
        if (d.type !== 'variable_declarator' || !F(d, 'name')) continue;
        E.declVar(F(d, 'name').text, ty ? resolveType(ty.text, E) : null, d.startPosition.row + 1, 'field', false, true);
      }
    }
  },
  handlers: {
    package_declaration: (n, E) => E.say(n, `このファイルが属するパッケージを ${clip(n.text.replace(/^package\s+|;\s*$/g, ''), 40)} と宣言する`),
    import_declaration: (n, E) => {
      const path = n.text.replace(/^import\s+(static\s+)?/, '').replace(/;\s*$/, '').trim();
      const local = path.split('.').pop();
      E.javaImports.add(path);
      E.imports.push({ local, module: path, member: local, line: n.startPosition.row + 1 });
      if (local !== '*' && !TYPES[local]) E.importNames.set(local, { module: path, member: local, kind: 'class', line: n.startPosition.row + 1 });
      E.say(n, local === '*' ? `パッケージ ${path.replace(/\.\*$/, '')} の型をまとめて使えるようにする（import）` : `${path} を ${local} という短い名前で使えるようにする（import）`);
    },
    class_declaration: 'hClass', interface_declaration: 'hClass', enum_declaration: 'hClass', record_declaration: 'hClass',
    method_declaration: 'hFunc', constructor_declaration: 'hFunc',
    field_declaration: 'hVarDecl', local_variable_declaration: 'hVarDecl',
    expression_statement: 'hExpr',
    if_statement: 'hIf', for_statement: 'hFor', enhanced_for_statement: 'hForEach', while_statement: 'hWhile', do_statement: 'hDo',
    return_statement: 'hReturn', break_statement: 'hBreak', continue_statement: 'hContinue', throw_statement: 'hThrow',
    try_statement: 'hTry', try_with_resources_statement: 'hTry', switch_expression: 'hSwitch', switch_statement: 'hSwitch',
    enum_constant: (n, E) => E.say(n, `列挙定数 ${F(n, 'name') ? F(n, 'name').text : clip(n.text, 20)}`),
    explicit_constructor_invocation: (n, E) => E.say(n, `${/^\s*super/.test(n.text) ? '親クラス' : '同じクラスの別'}のコンストラクタを呼び出す（${clip(n.text, 30)}）`),
    assert_statement: (n, E) => E.say(n, `「${E.cond(named(n)[0])}」が成り立つことを確認する（成り立たなければエラー。assert が有効な場合のみ）`),
    yield_statement: (n, E) => E.say(n, `switch 式の値として ${E.ex(named(n)[0])} を返す（yield）`),
    labeled_statement: (n, E) => { for (const c of named(n)) E.walk(c); },
    synchronized_statement: (n, E) => { E.say(n, `${clip(named(n)[0] ? named(n)[0].text : '', 24)} をロックして、同時に 1 スレッドだけが次を実行できるようにする`); E.walk(F(n, 'body')); },
  },
};
