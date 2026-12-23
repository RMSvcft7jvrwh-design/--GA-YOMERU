// 共通エンジン: 構文木から行字幕を作る。式の日本語化、スコープ、呼び出し解決、確度（確定/推測/不明）を扱う。
// 入力コードは一切実行しない。構文木のノード種別とテキストだけを読む。
import { lookupApi, candidatesByName, fill, apiLabel } from './dict-api.js';

export const CONF = ['confirmed', 'guess', 'unknown'];
export const F = (n, name) => (n ? n.childForFieldName(name) : null);
export const kids = (n) => (n ? n.children.filter(Boolean) : []);
const COMMENT = new Set(['comment', 'line_comment', 'block_comment']);
export const named = (n) => (n ? n.namedChildren.filter((c) => c && !COMMENT.has(c.type)) : []);
const flag = (n, k) => (typeof n[k] === 'function' ? n[k]() : !!n[k]);
export const hasErr = (n) => flag(n, 'hasError');
export const clip = (s, max = 40) => {
  const t = String(s).replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
};

const IDENT = new Set(['identifier', 'type_identifier', 'property_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern', 'field_identifier']);
const MEMBER = new Set(['member_expression', 'field_access', 'attribute']);
const SUBSCRIPT = new Set(['subscript_expression', 'array_access', 'subscript']);
const CALLS = new Set(['call_expression', 'call', 'method_invocation']);
const NEW = new Set(['new_expression', 'object_creation_expression']);
const FUNCS = new Set(['arrow_function', 'function_expression', 'function', 'generator_function', 'lambda_expression', 'method_definition']);
const BLOCKS = new Set(['statement_block', 'block', 'constructor_body']);
const CLASSK = ['class', 'interface', 'enum'];
const STR = new Set(['string', 'string_literal', 'template_string', 'concatenated_string', 'character_literal']);
const COLL = { array: '配列', list: 'リスト', tuple: 'タプル', set: '集合', array_initializer: '配列' };
// 名前のスコープを作る節（関数・クラス）。JavaScript ではブロックも別に扱う。
const FNSCOPE = new Set(['function_declaration', 'generator_function_declaration', 'function_expression', 'function', 'generator_function', 'arrow_function',
  'method_definition', 'function_definition', 'lambda', 'method_declaration', 'constructor_declaration', 'lambda_expression', 'class_declaration', 'class_definition', 'class']);
const JSBLOCK = new Set(['statement_block', 'for_statement', 'for_in_statement', 'catch_clause', 'switch_statement']);
const parentOf = (n) => { try { return n.parent || null; } catch { return null; } };

export function idents(n, out = [], depth = 0) {
  if (!n || depth > 6) return out;
  if (n.type === 'identifier' || n.type === 'shorthand_property_identifier_pattern') { out.push(n.text); return out; }
  for (const c of named(n)) idents(c, out, depth + 1);
  return out;
}
function firstIdent(n) { const l = idents(n); return l.length ? l[0] : null; }

export class Engine {
  constructor(spec, text, root, lineCount) {
    this.spec = spec; this.text = text; this.root = root; this.lineCount = lineCount;
    this.caps = new Array(lineCount); this.contOf = new Array(lineCount); this.closeOf = new Array(lineCount);
    this.scopes = [new Map()]; this.fnStack = []; this.classStack = [];
    this.defs = []; this.defsByName = new Map();
    this.calls = []; this.imports = []; this.importNames = new Map(); this.unresolved = []; this.order = [];
    this.declLog = []; this.memberTypes = new Map(); this.javaImports = new Set();
    this.bound = new Set(); this.assigns = new Map();
    this.rebinds = new Map(); this.globalNames = new Set();
    this.rowRefs = new Array(lineCount); this.rowAmb = new Array(lineCount);
    this.commentRows = new Set(); this.errRows = new Set(); this.errors = [];
    this.idRows = new Array(lineCount); this.pairs = []; this.chains = [];
    this.cur = { rank: 0, ev: [] }; this.pending = []; this.seenFn = new Set(); this.counts = {};
    this.late = false; this.pendingName = null;
  }

  run() {
    this.prepass();
    this.walk(this.root);
    this.drain();
    this.latePass();
    return this;
  }

  // ---- 事前走査: コメント・構文エラー・識別子出現・定義名・束縛名・代入回数・スコープ別の再束縛 ----
  prepass() {
    const S = this.spec, root = this.root, lines = this.text.split('\n');
    const py = S.id === 'python', js = S.id === 'javascript';
    const bind = (x) => { if (!x) return; if (x.type === 'identifier' || IDENT.has(x.type)) this.bound.add(x.text); else for (const id of idents(x)) this.bound.add(id); };
    const assign = (x) => {
      if (!x || MEMBER.has(x.type) || SUBSCRIPT.has(x.type)) return;
      const names = x.type === 'identifier' ? [x.text] : idents(x);
      for (const id of names) { this.bound.add(id); this.assigns.set(id, (this.assigns.get(id) || 0) + 1); }
    };
    const addRb = (name, scope, any, line) => {
      if (!this.rebinds.has(name)) this.rebinds.set(name, []);
      const l = this.rebinds.get(name);
      if (l.length < 200) l.push({ scope: scope || null, any: !!any, line });
    };
    const rb = (x, scope, any) => {
      if (!x || MEMBER.has(x.type) || SUBSCRIPT.has(x.type)) return;
      const names = x.type === 'identifier' || IDENT.has(x.type) ? [x.text] : idents(x);
      for (const id of names) addRb(id, scope, any, x.startPosition.row + 1);
    };
    const visit = (n, cls, depth, fs, bs) => {
      const t = n.type, sr = n.startPosition.row, er = n.endPosition.row;
      if (COMMENT.has(t)) {
        const before = (lines[sr] || '').slice(0, n.startPosition.column);
        if (!before.trim()) for (let r = sr; r <= er; r++) this.commentRows.add(r);
        else for (let r = sr + 1; r <= er; r++) this.commentRows.add(r);
        return;
      }
      if (t === 'ERROR' || flag(n, 'isMissing')) {
        for (let r = sr; r <= Math.min(er, this.lineCount - 1); r++) this.errRows.add(r);
        if (this.errors.length < 200) this.errors.push({ line: sr + 1, endLine: er + 1 });
      }
      if (IDENT.has(t)) {
        if (sr < this.lineCount) (this.idRows[sr] || (this.idRows[sr] = new Set())).add(n.text);
        return;
      }
      if (n !== root && er > sr && flag(n, 'isNamed') && this.closeOf[er] === undefined) this.closeOf[er] = sr;
      const par = parentOf(n);
      // 子に渡すスコープ
      let cfs = fs, cbs = bs;
      if (FNSCOPE.has(t) && flag(n, 'isNamed')) cfs = cbs = { s: n.startIndex, e: n.endIndex };
      else if (js && JSBLOCK.has(t) && !(t === 'statement_block' && par && FNSCOPE.has(par.type))) cbs = { s: n.startIndex, e: n.endIndex };
      const isVarKw = t === 'variable_declarator' && par && par.type === 'variable_declaration';
      let childCls = cls;
      let kind = S.defKinds[t];
      let nameN = kind ? F(n, 'name') : null;
      // 変数の初期化式そのものが関数式・ラムダの場合だけ、その変数名を関数値の定義として索引に載せる（assigned: true）。
      // 呼び出しの引数の中にある無名関数は、ここには載らない。
      if (t === 'variable_declarator') { const v = F(n, 'value'); if (v && FUNCS.has(v.type) && F(n, 'name') && F(n, 'name').type === 'identifier') { kind = 'function'; nameN = F(n, 'name'); } }
      if (kind && nameN) {
        if (kind === 'function' && cls && t !== 'variable_declarator') kind = 'method';
        const pN = F(n, 'parameters');
        let dscope = bs;
        if (t === 'variable_declarator') dscope = isVarKw ? fs : bs;
        else if (js && kind === 'function' && bs !== fs) addRb(nameN.text, fs, false, nameN.startPosition.row + 1); // ブロック内の関数宣言は外側から見えるか環境次第
        const d = { name: nameN.text, kind, line: nameN.startPosition.row + 1, endLine: er + 1, container: kind === 'function' ? null : cls || null, depth: cls ? 1 : 0, scope: dscope || null, arity: pN ? named(pN).length : null };
        if (t === 'variable_declarator') d.assigned = true;
        this.defs.push(d);
        if (!this.defsByName.has(d.name)) this.defsByName.set(d.name, []);
        this.defsByName.get(d.name).push(d);
        childCls = CLASSK.includes(kind) ? d.name : null;
      }
      switch (t) {
        case 'variable_declarator': case 'formal_parameter': case 'catch_formal_parameter': case 'enhanced_for_statement':
        case 'default_parameter': case 'typed_default_parameter': case 'function_declaration': case 'generator_function_declaration':
        case 'class_declaration': case 'method_declaration': case 'function_definition': case 'class_definition':
        case 'interface_declaration': case 'enum_declaration': case 'import_specifier': case 'aliased_import': case 'resource':
          bind(F(n, 'alias') || F(n, 'name')); break;
        case 'assignment': case 'augmented_assignment': case 'assignment_expression': case 'augmented_assignment_expression': case 'for_in_statement':
          assign(F(n, 'left')); break;
        case 'for_statement': if (S.id === 'python') assign(F(n, 'left')); break;
        case 'update_expression': assign(F(n, 'argument') || named(n)[0]); break;
        case 'formal_parameters': case 'parameters': case 'lambda_parameters': case 'typed_parameter': case 'import_clause':
        case 'inferred_parameters': case 'as_pattern_target': case 'namespace_import': case 'list_splat_pattern': case 'dictionary_splat_pattern':
        case 'rest_pattern': case 'object_pattern': case 'array_pattern': case 'catch_clause':
          for (const c of named(n)) if (c.type === 'identifier' || c.type === 'shorthand_property_identifier_pattern') this.bound.add(c.text);
          break;
        case 'arrow_function': bind(F(n, 'parameter')); break;
        case 'import_statement':
          if (S.id === 'python') for (const c of named(n)) if (c.type === 'dotted_name') this.bound.add(c.text.split('.')[0]);
          break;
        case 'import_from_statement': {
          const m = F(n, 'module_name');
          for (const c of named(n)) if (c.type === 'dotted_name' && !(m && c.startIndex === m.startIndex)) this.bound.add(c.text);
          break;
        }
        case 'import_declaration': { const seg = n.text.replace(/;\s*$/, '').split('.'); this.bound.add(seg[seg.length - 1].trim()); break; }
        case 'pair': if (this.pairs.length < 3000) this.pairs.push(n); break;
        default: break;
      }
      // 関数定義以外による名前の束縛（再束縛）をスコープ付きで記録する。呼び出し先を断定してよいかの判断に使う。
      if (py || js) {
        switch (t) {
          case 'variable_declarator': if (kind !== 'function') rb(F(n, 'name'), isVarKw ? fs : bs); break;
          case 'default_parameter': case 'typed_default_parameter': case 'import_specifier': case 'aliased_import':
            rb(F(n, 'alias') || F(n, 'name'), bs); break;
          case 'assignment_pattern': rb(F(n, 'left'), bs); break;
          case 'named_expression': rb(F(n, 'name'), fs); break;
          case 'assignment': case 'augmented_assignment': case 'assignment_expression': case 'augmented_assignment_expression':
            rb(F(n, 'left'), py ? fs : null, js); break;
          case 'for_in_statement': if (F(n, 'kind')) rb(F(n, 'left'), cbs); else rb(F(n, 'left'), null, true); break;
          case 'for_statement': if (py) rb(F(n, 'left'), fs); break;
          case 'update_expression': rb(F(n, 'argument') || named(n)[0], null, true); break;
          case 'formal_parameters': case 'parameters': case 'lambda_parameters': case 'typed_parameter': case 'import_clause':
          case 'as_pattern_target': case 'namespace_import': case 'list_splat_pattern': case 'dictionary_splat_pattern':
          case 'rest_pattern': case 'object_pattern': case 'array_pattern': case 'catch_clause':
            for (const c of named(n)) if (c.type === 'identifier' || c.type === 'shorthand_property_identifier_pattern') rb(c, t === 'catch_clause' ? cbs : bs);
            break;
          case 'arrow_function': rb(F(n, 'parameter'), cfs); break;
          case 'import_statement':
            if (py) for (const c of named(n)) if (c.type === 'dotted_name') addRb(c.text.split('.')[0], bs, false, sr + 1);
            break;
          case 'import_from_statement': {
            const m = F(n, 'module_name');
            for (const c of named(n)) if (c.type === 'dotted_name' && !(m && c.startIndex === m.startIndex)) rb(c, bs);
            break;
          }
          case 'global_statement': case 'nonlocal_statement':
            for (const c of named(n)) if (c.type === 'identifier') this.globalNames.add(c.text);
            break;
          default: break;
        }
      }
      if (CALLS.has(t)) {
        const fn = F(n, 'function');
        const prop = t === 'method_invocation' ? (F(n, 'object') ? F(n, 'name') : null) : fn && MEMBER.has(fn.type) ? F(fn, 'property') || F(fn, 'attribute') : null;
        if (prop && prop.startPosition.row > sr && this.chains.length < 3000) this.chains.push({ n, prop });
      }
      if (depth > 900) return;
      for (const c of kids(n)) visit(c, childCls === undefined ? cls : childCls, depth + 1, cfs, cbs);
    };
    visit(root, null, 0, null, null);
  }

  // ---- 確度・スコープ ----
  note(rank, ev) {
    if (rank > this.cur.rank) this.cur.rank = rank;
    if (ev && this.cur.ev.length < 8 && !this.cur.ev.includes(ev)) this.cur.ev.push(ev);
  }
  count(k) { this.counts[k] = (this.counts[k] || 0) + 1; }
  lookup(name) {
    for (let i = this.scopes.length - 1; i >= 0; i--) if (this.scopes[i].has(name)) return this.scopes[i].get(name);
    return null;
  }
  declVar(name, ty, line, kind, reassigned, silent) {
    let t = ty || null;
    if (t && reassigned) t = { ...t, rank: Math.max(t.rank, 1), label: t.label + '（別の箇所で再代入があるため推測）' };
    this.scopes[this.scopes.length - 1].set(name, { line, ty: t, kind });
    if (!silent && this.declLog.length < 5000) this.declLog.push({ name, line, kind, type: t ? t.label : null, conf: t ? CONF[t.rank] : null });
  }
  findDef(name, kinds, container) {
    const l = (this.defsByName.get(name) || []).filter((d) => kinds.includes(d.kind));
    if (container !== undefined) return l.find((d) => d.container === container) || null;
    return l[0] || null;
  }
  // レシーバなしの名前（JavaScript / Python）を、位置 pos から見える最も内側の定義に結び付ける。
  // 同じスコープの重複定義や、見える範囲での再束縛（代入・変数・引数・import）があれば断定しない。
  resolvePlain(name, kinds, pos) {
    const within = (sc) => !sc || (sc.s <= pos && pos < sc.e);
    const size = (sc) => (sc ? sc.e - sc.s : Infinity);
    const all = (this.defsByName.get(name) || []).filter((d) => kinds.includes(d.kind));
    const vis = all.filter((d) => within(d.scope));
    if (!vis.length) return { def: null, amb: null, cands: [] };
    let best = vis[0];
    for (const d of vis) if (size(d.scope) < size(best.scope)) best = d;
    const same = vis.filter((d) => size(d.scope) === size(best.scope));
    if (same.length > 1) return { def: null, amb: `${name} の定義が同じスコープに複数ある（${same.slice(0, 4).map((d) => 'L' + d.line).join('、')}）ため、どれが使われるか断定できない`, cands: same };
    const g = this.globalNames.has(name);
    const rbs = (this.rebinds.get(name) || []).filter((r) => r.any || g || (within(r.scope) && size(r.scope) <= size(best.scope)));
    if (rbs.length) return { def: null, amb: `${name} は L${rbs[0].line} などで代入・変数宣言・引数・import により束縛し直されている可能性があるため、L${best.line} の定義が呼ばれるとは断定できない`, cands: [best] };
    return { def: best, amb: null, cands: [best] };
  }
  isSelf(o) {
    return !!o && (o.type === 'this' || (this.spec.id === 'python' && o.type === 'identifier' && o.text === 'self' && this.classStack.length > 0));
  }
  unres(name, reason, line) {
    if (this.unresolved.length < 500) this.unresolved.push({ name, line, reason });
  }

  // 値（初期化式）から型を求める。分からなければ null。
  valueType(v) {
    if (!v) return null;
    const S = this.spec;
    const lit = S.literalType(v);
    if (lit) return { owner: lit, rank: 0, label: `${lit} のリテラルで初期化` };
    let cname = null;
    if (NEW.has(v.type)) { const c = F(v, 'constructor') || F(v, 'type'); cname = c ? c.text.replace(/<[\s\S]*$/, '') : null; }
    else if (S.id === 'python' && v.type === 'call' && F(v, 'function') && F(v, 'function').type === 'identifier') cname = F(v, 'function').text;
    if (!cname) return null;
    if (this.findDef(cname, CLASSK)) {
      if (S.id !== 'java') {
        const r = this.resolvePlain(cname, S.plainKinds, v.startIndex);
        if (!r.def || !CLASSK.includes(r.def.kind)) return null;
      }
      return { owner: cname, user: true, rank: 0, label: `クラス ${cname} のインスタンスで初期化` };
    }
    if (this.findDef(cname, ['function', 'method']) || this.lookup(cname) || this.importNames.has(cname)) return null;
    const o = S.ctorType(cname, this);
    return o ? { owner: o.owner, rank: o.rank, label: `${cname} の生成で初期化${o.why ? '（' + o.why + '）' : ''}` } : null;
  }

  // レシーバの型を求める。{owner, rank, user, ev} または null。
  typeOf(r) {
    if (!r) return null;
    const S = this.spec, t = r.type;
    if (t === 'parenthesized_expression') return this.typeOf(named(r)[0]);
    if (t === 'identifier') {
      if (this.late) return null;
      const name = r.text;
      const v = this.lookup(name);
      if (v) return v.ty ? { ...v.ty, ev: `${name} は L${v.line} で ${v.ty.label}` } : null;
      const imp = this.importNames.get(name);
      if (imp && imp.kind === 'module') return { owner: imp.module, rank: 0, ev: `${name} は L${imp.line} で import したモジュール ${imp.module}` };
      if (imp) return null;
      const cls = this.findDef(name, CLASSK);
      if (cls) return { owner: name, user: true, rank: 0, ev: `${name} は L${cls.line} で定義された型` };
      if (this.bound.has(name)) return null;
      const g = S.globalType ? S.globalType(name, this) : null;
      return g ? { ...g, ev: g.label } : null;
    }
    if (MEMBER.has(t)) {
      const o = F(r, 'object'), p = F(r, 'property') || F(r, 'field') || F(r, 'attribute');
      if (!o || !p || this.late) return null;
      if (this.isSelf(o)) {
        if (S.id === 'java') { const v = this.lookup(p.text); return v && v.ty && v.kind === 'field' ? { ...v.ty, ev: `フィールド ${p.text} は L${v.line} で ${v.ty.label}` } : null; }
        const m = this.memberTypes.get(p.text);
        return m ? { ...m, rank: Math.max(m.rank, 1), ev: `自身の ${p.text} への代入（L${m.line}）から推測` } : null;
      }
      const g = S.memberType ? S.memberType(r.text.replace(/\s+/g, ''), o, p, this) : null;
      return g ? { ...g, ev: g.label } : null;
    }
    const vt = this.valueType(r);
    return vt ? { ...vt, ev: vt.label } : null;
  }

  // ---- 式の日本語化 ----
  raw(n) {
    if (!this.late && n.endPosition.row > n.startPosition.row) this.queueFuncs(n, 0);
    return clip(n.text, 40);
  }
  queueFuncs(n, depth) {
    if (depth > 12) return;
    for (const c of named(n)) {
      if (FUNCS.has(c.type)) { const nm = F(c, 'name') ? F(c, 'name').text : null; this.queue(c, nm, nm ? 'named' : 'anon'); }
      else if (c.endPosition.row > c.startPosition.row) this.queueFuncs(c, depth + 1);
    }
  }
  // how: 'assigned'＝変数に直接代入された関数値、'named'＝その関数式・メソッド自身が名前を持つ、'anon'＝無名（コールバック等）。
  queue(node, name, how) {
    const body = F(node, 'body');
    if (this.late || !body || !BLOCKS.has(body.type) || this.seenFn.has(node.id)) return;
    this.seenFn.add(node.id);
    this.pending.push({ node, name: name || null, how: how || (name ? 'named' : 'anon') });
  }
  // 無名関数が呼び出しの引数として直接書かれている場合、その渡し先を構文から述べる。分からなければ null。
  passedTo(node) {
    const p = parentOf(node);
    if (!p || (p.type !== 'arguments' && p.type !== 'argument_list')) return null;
    const c = parentOf(p);
    if (!c) return null;
    if (NEW.has(c.type)) { const t = F(c, 'constructor') || F(c, 'type'); return t ? `${clip(t.text, 24)} の生成時に引数として渡される` : null; }
    if (!CALLS.has(c.type)) return null;
    let nm = null;
    if (c.type === 'method_invocation') nm = F(c, 'name') ? F(c, 'name').text : null;
    else {
      const fn = F(c, 'function');
      if (fn && MEMBER.has(fn.type)) { const pr = F(fn, 'property') || F(fn, 'attribute') || F(fn, 'field'); nm = pr ? pr.text : null; }
      else if (fn && fn.type === 'identifier') nm = fn.text;
    }
    return nm ? `${nm} の呼び出しに引数として渡される` : '呼び出しの引数として渡される';
  }
  cond(c) {
    if (!c) return '（条件なし）';
    if (c.type === 'parenthesized_expression' || c.type === 'expression_statement') { const i = named(c)[0]; return i ? this.cond(i) : clip(c.text); }
    return this.ex(c);
  }
  binText(op, a, b, ln, rn) {
    const strish = (x) => x && STR.has(x.type);
    switch (op) {
      case '+': return strish(ln) || strish(rn) ? `${a} と ${b} を連結した文字列` : `${a} と ${b} を足した値（文字列などの場合は連結）`;
      case '-': return `${a} から ${b} を引いた値`;
      case '*': return `${a} と ${b} を掛けた値`;
      case '/': return `${a} を ${b} で割った値`;
      case '//': return `${a} を ${b} で割って小数点以下を切り捨てた値`;
      case '%': return strish(ln) ? `${a} に ${b} を埋め込んだ文字列（% 書式）` : `${a} を ${b} で割った余り`;
      case '**': return `${a} の ${b} 乗`;
      case '==': return `${a} が ${b} と等しい`;
      case '===': return `${a} が ${b} と厳密に等しい（型も同じ）`;
      case '!=': return `${a} が ${b} と等しくない`;
      case '!==': return `${a} が ${b} と厳密には等しくない`;
      case '<': return `${a} が ${b} より小さい`;
      case '<=': return `${a} が ${b} 以下`;
      case '>': return `${a} が ${b} より大きい`;
      case '>=': return `${a} が ${b} 以上`;
      case '&&': case 'and': return `${a} かつ ${b}`;
      case '||': case 'or': return `${a} または ${b}`;
      case '??': return `${a}（null や undefined の場合は ${b}）`;
      case 'in': return this.spec.id === 'python' ? `${a} が ${b} に含まれる` : `${b} に ${a} というプロパティがある`;
      case 'not in': return `${a} が ${b} に含まれない`;
      case 'is': return `${a} が ${b} と同一である`;
      case 'is not': return `${a} が ${b} と同一でない`;
      case 'instanceof': return `${a} が ${b} のインスタンスである`;
      default: return `${a} ${op} ${b}（演算 ${op} の結果）`;
    }
  }
  ex(n, d = 0) {
    if (!n) return '（なし）';
    if (d > 5) return this.raw(n);
    const t = n.type;
    if (t === 'ERROR' || (hasErr(n) && d === 0 && named(n).length === 0)) { this.note(1, '構文エラーを含む式のため推測'); return this.raw(n); }
    switch (t) {
      case 'identifier':
        return this.spec.id === 'python' && n.text === 'self' ? '自身(self)' : n.text;
      case 'property_identifier': case 'shorthand_property_identifier': case 'type_identifier': case 'field_identifier': case 'private_property_identifier':
      case 'number': case 'integer': case 'float': case 'decimal_integer_literal': case 'decimal_floating_point_literal': case 'hex_integer_literal': case 'character_literal':
        return n.text;
      case 'this': return '自身(this)';
      case 'super': return '親クラス(super)';
      case 'true': return '真(true)';
      case 'false': return '偽(false)';
      case 'null': case 'null_literal': return 'null（値なし）';
      case 'none': return 'None（値なし）';
      case 'undefined': return 'undefined（未定義）';
      case 'string': case 'string_literal': case 'template_string': case 'concatenated_string': {
        const emb = named(n).some((c) => c.type === 'template_substitution' || c.type === 'interpolation');
        return `${emb ? '値を埋め込んだ文字列' : '文字列'} ${clip(n.text, 28)}`;
      }
      case 'parenthesized_expression': { const c = named(n)[0]; return c ? `（${this.ex(c, d + 1)}）` : this.raw(n); }
      case 'binary_expression': case 'binary_operator': case 'boolean_operator': {
        const l = F(n, 'left'), r = F(n, 'right'), o = F(n, 'operator');
        if (!l || !r) return this.raw(n);
        const op = o ? o.text : (kids(n).find((c) => !flag(c, 'isNamed')) || { text: '?' }).text;
        return this.binText(op, this.ex(l, d + 1), this.ex(r, d + 1), l, r);
      }
      case 'comparison_operator': {
        const ops = named(n);
        const syms = kids(n).filter((c) => !flag(c, 'isNamed')).map((c) => c.text);
        return ops.length === 2 ? this.binText(syms.join(' '), this.ex(ops[0], d + 1), this.ex(ops[1], d + 1), ops[0], ops[1]) : this.raw(n);
      }
      case 'instanceof_expression': { const l = F(n, 'left'), r = F(n, 'right'); return l && r ? `${this.ex(l, d + 1)} が ${clip(r.text, 24)} 型である` : this.raw(n); }
      case 'not_operator': return `「${this.ex(F(n, 'argument') || named(n)[0], d + 1)}」でない`;
      case 'unary_expression': case 'unary_operator': {
        const a = F(n, 'argument') || F(n, 'operand') || named(n)[0];
        const op = (F(n, 'operator') || kids(n)[0] || { text: '' }).text;
        if (!a) return this.raw(n);
        const x = this.ex(a, d + 1);
        if (op === '!' || op === 'not') return `「${x}」でない`;
        if (op === '-') return `${x} の符号を反転した値`;
        if (op === 'typeof') return `${x} の型名（文字列）`;
        if (op === '+') return `${x}（数値として扱う）`;
        return this.raw(n);
      }
      case 'update_expression': { const a = F(n, 'argument') || named(n)[0]; return `${a ? this.ex(a, d + 1) : '?'} を 1 ${n.text.includes('++') ? '増やす' : '減らす'}`; }
      case 'member_expression': case 'field_access': case 'attribute': {
        const o = F(n, 'object'), p = F(n, 'property') || F(n, 'field') || F(n, 'attribute');
        if (!o || !p) return this.raw(n);
        if (this.isSelf(o)) return `自身の ${p.text}`;
        const ot = this.ex(o, d + 1);
        if (p.text === 'length' && this.spec.id !== 'python') return `${ot} の長さ（length）`;
        return `${ot} の ${p.text}`;
      }
      case 'subscript_expression': case 'array_access': case 'subscript': {
        const o = F(n, 'object') || F(n, 'array') || F(n, 'value'), i = F(n, 'index') || F(n, 'subscript');
        return o && i ? `${this.ex(o, d + 1)} の [${this.ex(i, d + 1)}] の位置（またはキー）の要素` : this.raw(n);
      }
      case 'ternary_expression': {
        const c = F(n, 'condition'), a = F(n, 'consequence'), b = F(n, 'alternative');
        return c && a && b ? `「${this.cond(c)}」なら ${this.ex(a, d + 1)}、そうでなければ ${this.ex(b, d + 1)}` : this.raw(n);
      }
      case 'conditional_expression': {
        const c = named(n);
        return c.length === 3 ? `「${this.ex(c[1], d + 1)}」なら ${this.ex(c[0], d + 1)}、そうでなければ ${this.ex(c[2], d + 1)}` : this.raw(n);
      }
      case 'arrow_function': case 'function_expression': case 'function': case 'generator_function': case 'lambda_expression': case 'lambda': {
        const pn = F(n, 'parameters') || F(n, 'parameter');
        const pl = this.paramList(pn).map((p) => p.name);
        const body = F(n, 'body');
        const ps = pl.length ? pl.join('、') : 'なし';
        // pendingName は「この関数式そのものが変数へ直接代入される」場合にだけ呼び出し側が設定する。
        const assignedTo = this.pendingName; this.pendingName = null;
        const own = !assignedTo && F(n, 'name') ? F(n, 'name').text : null;
        if (body && BLOCKS.has(body.type)) { this.queue(n, assignedTo || own, assignedTo ? 'assigned' : own ? 'named' : 'anon'); return `無名関数（引数: ${ps}）`; }
        if (!body) return `無名関数（引数: ${ps}）`;
        this.scopes.push(new Map());
        for (const p of pl) this.declVar(p, null, n.startPosition.row + 1, 'param', false, true);
        const bt = this.ex(body, d + 1);
        this.scopes.pop();
        return `無名関数（引数: ${ps} → ${bt} を返す）`;
      }
      case 'array': case 'list': case 'tuple': case 'set': case 'array_initializer': {
        const c = named(n), nm = COLL[t];
        if (!c.length) return `空の${nm}`;
        if (c.length <= 4 && n.text.length <= 30 && n.endPosition.row === n.startPosition.row) return `${nm} ${clip(n.text, 30)}`;
        this.queueFuncs(n, 0);
        return `${c.length} 個の要素を持つ${nm}`;
      }
      case 'object': case 'dictionary': {
        const c = named(n), nm = t === 'object' ? 'オブジェクト' : '辞書';
        if (!c.length) return `空の${nm}`;
        this.queueFuncs(n, 0);
        return `${c.length} 個の項目を持つ${nm}`;
      }
      case 'list_comprehension': return `内包表記で作るリスト（${clip(n.text, 36)}）`;
      case 'dictionary_comprehension': return `内包表記で作る辞書（${clip(n.text, 36)}）`;
      case 'set_comprehension': return `内包表記で作る集合（${clip(n.text, 36)}）`;
      case 'generator_expression': return `要素を順に生み出す式（${clip(n.text, 36)}）`;
      case 'await_expression': case 'await': return `${this.ex(named(n)[0], d + 1)} の完了を待って得た値`;
      case 'cast_expression': { const ty = F(n, 'type'), v = F(n, 'value'); return ty && v ? `${this.ex(v, d + 1)} を ${ty.text} 型として扱った値` : this.raw(n); }
      case 'spread_element': case 'list_splat': return `${this.ex(named(n)[0], d + 1)} の全要素を展開したもの`;
      case 'keyword_argument': { const k = F(n, 'name'), v = F(n, 'value'); return k && v ? `${k.text}=${this.ex(v, d + 1)}` : this.raw(n); }
      case 'call_expression': case 'call': case 'method_invocation': case 'new_expression': case 'object_creation_expression':
        return this.call(n, d).noun;
      default:
        return this.raw(n);
    }
  }

  paramList(p) {
    if (!p) return [];
    if (p.type === 'identifier') return [{ name: p.text }];
    const out = [];
    for (const c of named(p)) {
      if (c.type === 'identifier') { out.push({ name: c.text }); continue; }
      const nm = F(c, 'name') || F(c, 'left') || F(c, 'pattern');
      const id = nm && nm.type === 'identifier' ? nm.text : firstIdent(nm || c);
      if (id) out.push({ name: id, typeNode: F(c, 'type') });
    }
    return out;
  }

  // ---- 呼び出しの解決 ----
  call(n, d = 0) {
    const S = this.spec, L = S.id, line = n.startPosition.row + 1, row = n.startPosition.row;
    const argsN = F(n, 'arguments');
    const args = !argsN ? [] : argsN.type === 'generator_expression' ? [this.ex(argsN, d + 1)] : named(argsN).map((a) => this.ex(a, d + 1));
    const A = args.length ? `引数 ${args.join('、')} で` : '';
    const from = this.fnStack.length ? this.fnStack[this.fnStack.length - 1] : '（トップレベル）';
    const edge = (to, defLine, nm) => {
      if (this.calls.length < 3000) this.calls.push({ from, to, line, defLine: defLine || null });
      if (defLine && nm && row < this.lineCount) (this.rowRefs[row] || (this.rowRefs[row] = {}))[nm] = defLine;
    };
    const ambMark = (nm) => { if (row < this.lineCount) (this.rowAmb[row] || (this.rowAmb[row] = new Set())).add(nm); };
    const mk = (base, tail = '') => {
      if (tail) this.recordQualifier(tail);
      return { verb: `${base}を${A}呼び出す${tail}`, noun: `${base}を${A}呼び出した結果${tail}` };
    };
    const viaApi = (api, recvText, rank, ev) => {
      this.note(rank, ev);
      this.note(0, `辞書: ${apiLabel(api)}`);
      const text = fill(api.desc, recvText, args);
      return api.noun ? { verb: `${text} を求める（結果は使われない）`, noun: text } : { verb: text, noun: `「${text}」処理の結果` };
    };
    const cands = (name) => {
      for (const c of candidatesByName(L, name).slice(0, 3)) this.note(this.cur.rank, `候補（推測）: ${apiLabel(c)} — ${fill(c.desc, 'レシーバ', [])}`);
    };

    if (NEW.has(n.type)) {
      const c = F(n, 'constructor') || F(n, 'type');
      const name = c ? c.text.replace(/<[\s\S]*$/, '') : '?';
      let def = this.findDef(name, CLASSK);
      let ambNew = null;
      if (def && L !== 'java') {
        const r = this.resolvePlain(name, S.plainKinds, n.startIndex);
        if (r.def && CLASSK.includes(r.def.kind)) def = r.def; else { ambNew = r.amb || `${name} はこの位置から見えるクラス定義に結び付けられない`; def = null; }
      }
      if (def) { this.note(0, `クラス ${name} は L${def.line} で定義`); edge(name, def.line, name); }
      else if (ambNew) { this.note(2, ambNew); ambMark(name); this.unres(name, '同名の定義・再束縛があり生成する型を特定できない', line); }
      else {
        const o = this.bound.has(name) || this.importNames.has(name) ? null : S.ctorType(name, this);
        if (o) this.note(o.rank, `${name} は ${S.label} の標準の型${o.why ? '（' + o.why + '）' : ''}`);
        else { this.note(0, `型 ${name} の定義はこのファイル内に見つからない（構文上は生成）`); this.unres(name, '型の定義がこのファイル内にない', line); }
      }
      const a2 = args.length ? `（引数: ${args.join('、')}）` : '';
      return { verb: `${name} の新しいインスタンスを作る${a2}`, noun: `${name} の新しいインスタンス${a2}` };
    }

    let recv = null, name = null;
    const fn = F(n, 'function');
    if (n.type === 'method_invocation') { recv = F(n, 'object'); name = F(n, 'name') ? F(n, 'name').text : null; }
    else if (fn && MEMBER.has(fn.type)) { recv = F(fn, 'object'); const p = F(fn, 'property') || F(fn, 'attribute') || F(fn, 'field'); name = p ? p.text : null; }
    else if (fn && fn.type === 'identifier') name = fn.text;

    if (!name) {
      this.note(2, '呼び出し先が式のため特定できない');
      return mk(`${fn ? this.ex(fn, d + 1) : '式'} `, '（呼び出し先は実行時に決まるため動作は不明）');
    }

    if (!recv) {
      const local = this.late ? null : this.lookup(name);
      let def = null, amb = null, ambCands = [], rank = 0, why = '';
      if (L === 'java') {
        // Java: レシーバなしの呼び出しは自クラス（または外側のクラス）のメソッドだけを確定とする。
        const all = (this.defsByName.get(name) || []).filter((x) => S.plainKinds.includes(x.kind));
        for (let i = this.classStack.length - 1; i >= 0 && !def; i--) {
          const own = all.filter((x) => x.container === this.classStack[i]);
          if (!own.length) continue;
          const m = own.filter((x) => x.arity === args.length);
          def = m[0] || own[0];
          if (own.length > 1 && m.length !== 1) { rank = 1; why = `同名のメソッド ${name} が複数ある（オーバーロード。引数の数だけでは特定できない）`; }
        }
        if (!def && all.length) { def = all[0]; rank = 1; why = `同名のメソッド ${name} は別のクラス ${def.container || '?'} にある（継承関係は未確認のため推測）`; }
      } else if (!(local && local.kind === 'param')) {
        const r = this.resolvePlain(name, S.plainKinds, n.startIndex);
        def = r.def; amb = r.amb; ambCands = r.cands || [];
      }
      if (amb) {
        this.note(2, amb);
        for (const c of ambCands.slice(0, 4)) this.note(2, `候補: L${c.line} の ${name} の定義（確定ではない）`);
        this.unres(name, '同名の定義・再束縛があり呼び出し先を特定できない', line);
        ambMark(name);
        return mk(`${name} `, '（同名の再定義・再代入・引数などがあるため、どの定義が呼ばれるかは断定できない）');
      }
      if (def && rank > 0) {
        this.note(rank, why);
        this.note(rank, `候補: メソッド ${name} は L${def.line} で定義`);
        ambMark(name);
        edge(`${name}（推測: L${def.line}）`, null);
        return mk(`メソッド ${name}（L${def.line} の定義と推測）`);
      }
      if (def) {
        const isClass = CLASSK.includes(def.kind);
        if (def.assigned) this.note(0, `変数 ${name} は L${def.line} で関数式を直接代入して宣言され、見える範囲に再代入・再束縛がない`);
        else this.note(0, `${isClass ? 'クラス' : def.kind === 'method' ? 'メソッド' : '関数'} ${name} は L${def.line} で定義`);
        edge(def.container ? `${def.container}.${name}` : def.scope ? `${name}（L${def.line}）` : name, def.line, name);
        if (isClass) { const a2 = args.length ? `（引数: ${args.join('、')}）` : ''; return { verb: `クラス ${name}（L${def.line} で定義）のインスタンスを作る${a2}`, noun: `クラス ${name}（L${def.line} で定義）の新しいインスタンス${a2}` }; }
        if (def.assigned) return mk(`変数 ${name} に直接代入された関数（L${def.line} で定義）`);
        return mk(`${def.kind === 'method' ? 'メソッド' : '関数'} ${name}（L${def.line} で定義）`);
      }
      if (local) {
        this.note(2, `${name} は L${local.line} で宣言された変数・引数（中身の関数は特定できない）`);
        ambMark(name);
        return mk(`${name} に入っている関数`, '（中身は実行時に決まるため動作は不明）');
      }
      const imp = this.importNames.get(name);
      if (imp) {
        const api = imp.kind !== 'module' && imp.member ? lookupApi(L, imp.module, imp.member) : null;
        if (api) return viaApi(api, '', 0, `${name} は L${imp.line} で ${imp.module} から import`);
        this.note(2, `${name} は L${imp.line} で ${imp.module} から import（定義はこのファイルの外）`);
        this.unres(name, `import 元 ${imp.module} の定義が必要`, line);
        edge(`${name}（${imp.module} から import）`, null);
        return mk(`import された ${name} `, '（定義がこのファイルの外にあるため動作は不明）');
      }
      const api = this.bound.has(name) ? null : lookupApi(L, '', name);
      if (api) return viaApi(api, '', 0, `${name} は ${S.label} の組み込み（このファイル内で再定義されていない）`);
      this.note(2, `${name} の定義がこのファイル内に見つからない`);
      this.unres(name, '定義が見つからない', line);
      ambMark(name);
      cands(name);
      return mk(`${name} `, '（定義が見つからないため動作は不明）');
    }

    // レシーバ付き
    if (this.isSelf(recv)) {
      const cls = this.classStack.length ? this.classStack[this.classStack.length - 1] : null;
      const own = this.findDef(name, ['method', 'function'], cls);
      const any = own || this.findDef(name, ['method']);
      if (own) { this.note(0, `メソッド ${name} は L${own.line} で定義（クラス ${cls}）`); edge(`${cls}.${name}`, own.line, name); return mk(`自身のメソッド ${name}（L${own.line} で定義）`); }
      if (any) { this.note(1, `同名のメソッド ${name} が L${any.line} にある（同じクラスかは未確認）`); ambMark(name); edge(`${name}（推測: L${any.line}）`, null); return mk(`自身のメソッド ${name}（L${any.line} の定義と推測）`); }
      this.note(2, `メソッド ${name} の定義がこのファイル内に見つからない（継承元などの可能性）`);
      this.unres(`${cls || 'this'}.${name}`, '自身のメソッドの定義が見つからない', line);
      return mk(`自身のメソッド ${name} `, '（定義が見つからないため動作は不明）');
    }
    const rt = this.ex(recv, d + 1);
    const ty = this.typeOf(recv);
    if (ty && ty.user) {
      const def = this.findDef(name, ['method', 'function', 'constructor'], ty.owner);
      if (def) {
        this.note(ty.rank, ty.ev); this.note(ty.rank, `メソッド ${name} は L${def.line} で定義（${ty.owner}）`);
        if (ty.rank === 0) edge(`${ty.owner}.${name}`, def.line, name); else { ambMark(name); edge(`${ty.owner}.${name}（推測: L${def.line}）`, null); }
        return mk(`${rt} のメソッド ${name}（${ty.owner}、L${def.line} ${ty.rank === 0 ? 'で定義' : 'の定義と推測'}）`);
      }
      this.note(2, `${ty.owner} の中にメソッド ${name} の定義が見つからない（継承元などの可能性）`);
      this.unres(`${ty.owner}.${name}`, '型の中に定義が見つからない', line);
      ambMark(name);
      return mk(`${rt}（${ty.owner}）の ${name} メソッド`, '（定義が見つからないため動作は不明）');
    }
    if (ty) {
      const api = lookupApi(L, ty.owner, name);
      if (api) return viaApi(api, rt, ty.rank, ty.ev);
      this.note(2, ty.ev); this.note(2, `辞書に ${ty.owner}.${name} が未収録`);
      this.unres(`${ty.owner}.${name}`, '辞書未収録', line);
      ambMark(name);
      return mk(`${rt}（${ty.owner}）の ${name} メソッド`, '（辞書未収録のため具体的な動作は不明）');
    }
    this.note(2, `${clip(recv.text, 24)} の型が解決できない`);
    this.unres(`${clip(recv.text, 24)}.${name}`, 'レシーバの型が未解決', line);
    ambMark(name);
    cands(name);
    return mk(`${rt} の ${name} メソッド`, '（型が未解決または辞書未収録のため具体的な動作は不明）');
  }

  // Only generated qualifiers may be folded. If the source itself contains
  // the exact phrase, keep it verbatim rather than guessing its origin.
  recordQualifier(tail) {
    if (this.spec.id !== 'java') return;
    this.safeQualifiers ??= new Map();
    if (!this.safeQualifiers.has(tail)) this.safeQualifiers.set(tail, !this.text.includes(tail));
    if (this.safeQualifiers.get(tail)) (this.cur.qualifiers ??= new Set()).add(tail);
  }

  // ---- 字幕の記録 ----
  say(n, text) { this.sayRow(n.startPosition.row, text, n.endPosition.row); }
  sayRow(row, text, endRow = row) {
    if (row >= 0 && row < this.lineCount) {
      let c = this.caps[row];
      if (!c) c = this.caps[row] = { parts: [], rank: 0, ev: [] };
      if (c.parts.length < 4) {
        c.parts.push(text);
        for (const q of this.cur.qualifiers || []) {
          if (text.includes(q)) (c.qualifiers ??= new Set()).add(q);
        }
      }
      let rank = this.cur.rank;
      const ev = this.cur.ev.slice();
      if (this.errRows.has(row)) { rank = Math.max(rank, 1); ev.push('構文エラーの範囲またはその近くのため推測'); }
      if (rank > c.rank) c.rank = rank;
      for (const e of ev) if (c.ev.length < 12 && !c.ev.includes(e)) c.ev.push(e);
      const last = Math.min(endRow, this.lineCount - 1);
      for (let r = row + 1; r <= last; r++) this.contOf[r] = row;
      if (!this.fnStack.length && !this.late && this.order.length < 80) this.order.push({ line: row + 1, text: clip(text, 90) });
    }
    this.cur = { rank: 0, ev: [] };
    this.drain();
  }
  drain() {
    while (this.pending.length) {
      const p = this.pending.shift();
      const row = p.node.startPosition.row;
      if (!this.caps[row]) {
        const pl = this.paramList(F(p.node, 'parameters') || F(p.node, 'parameter')).map((x) => x.name).join('、') || 'なし';
        let text;
        if (p.how === 'assigned' && p.name) {
          this.note(0, `構文: 変数 ${p.name} の初期化式・代入の右辺そのものが関数式（ラムダ）`);
          text = `変数 ${p.name} に直接代入される関数値（無名関数）の定義（引数: ${pl}）`;
        } else if (p.how === 'named' && p.name) {
          this.note(0, `構文: この関数式・メソッド自身が ${p.name} という名前を持つ`);
          text = `関数（メソッド） ${p.name} の定義（引数: ${pl}）`;
        } else {
          const via = this.passedTo(p.node);
          this.note(0, `構文: 名前を持たない関数式（ラムダ）${via ? '。' + via : ''}`);
          this.note(0, 'この行より前にある変数名は式全体の結果を受け取るもので、この関数の名前ではない');
          text = `無名関数（ラムダ）の定義（引数: ${pl}）${via ? `。${via}（渡した先でいつ・何回呼ばれるかはこの行からは断定しない）` : ''}`;
        }
        this.sayRow(row, text, p.node.endPosition.row);
      }
      this.fnBody(p.node, p.name, p.how);
    }
  }
  fnBody(n, name, how) {
    const body = F(n, 'body');
    if (!body) return;
    const line = n.startPosition.row + 1;
    const pl = this.paramList(F(n, 'parameters') || F(n, 'parameter'));
    const cls = this.classStack.length ? this.classStack[this.classStack.length - 1] : null;
    this.scopes.push(new Map());
    let label;
    if (!name) label = `無名関数（L${line}）`;
    else if (how === 'assigned') label = `${name}（L${line} で変数に代入された関数値）`;
    else label = cls && !this.fnStack.length ? `${cls}.${name}` : name;
    this.fnStack.push(label);
    for (const p of pl) this.declVar(p.name, p.typeNode && this.spec.resolveType ? this.spec.resolveType(p.typeNode.text, this) : null, line, 'param');
    if (BLOCKS.has(body.type)) this.walk(body);
    this.fnStack.pop();
    this.scopes.pop();
  }

  walk(n) {
    if (!n) return;
    if (n.type === 'ERROR') { for (const c of named(n)) this.walk(c); return; }
    const h = this.spec.handlers[n.type];
    if (h) {
      this.cur = { rank: 0, ev: [] };
      if (typeof h === 'string') this[h](n); else h(n, this);
      this.drain();
      return;
    }
    if (/_statement$|_declaration$|_definition$/.test(n.type)) {
      this.note(2, `構文 ${n.type} の説明規則が未収録`);
      this.say(n, `（この構文の説明は未対応: ${n.type}）`);
    }
    for (const c of named(n)) this.walk(c);
  }

  // ---- 文の説明（言語共通の部品）----
  annots(n, nameRow) {
    const mods = named(n).find((c) => c.type === 'modifiers');
    if (!mods) return;
    for (const a of named(mods)) {
      if ((a.type === 'marker_annotation' || a.type === 'annotation') && a.startPosition.row < nameRow) {
        this.sayRow(a.startPosition.row, `アノテーション ${clip(a.text, 30)}（下の宣言への付加情報${a.text === '@Override' ? '。親の型のメソッドを上書きしている印' : ''}）`);
      }
    }
  }
  hClass(n) {
    const nameN = F(n, 'name'), name = nameN ? nameN.text : '（無名）';
    const kind = { interface_declaration: 'インターフェース', enum_declaration: '列挙型', record_declaration: 'レコード' }[n.type] || 'クラス';
    const sup = F(n, 'superclass') || F(n, 'superclasses') || named(n).find((c) => c.type === 'class_heritage');
    const itf = F(n, 'interfaces');
    let text = `${kind} ${name} の定義`;
    if (sup) text += `（継承元: ${clip(sup.text.replace(/^\s*extends\s+/, '').replace(/^\(|\)$/g, ''), 30)}）`;
    if (itf) text += `（${clip(itf.text, 30)}）`;
    const row = (nameN || n).startPosition.row;
    this.annots(n, row);
    this.count('class');
    this.sayRow(row, text, n.endPosition.row);
    this.classStack.push(name);
    this.scopes.push(new Map());
    const saveFn = this.fnStack; this.fnStack = [];
    if (this.spec.preClass) this.spec.preClass(n, this);
    this.walk(F(n, 'body'));
    this.fnStack = saveFn;
    this.scopes.pop();
    this.classStack.pop();
  }
  hFunc(n) {
    const S = this.spec, nameN = F(n, 'name'), name = nameN ? nameN.text : '（無名）';
    const row = (nameN || n).startPosition.row;
    const cls = this.classStack.length ? this.classStack[this.classStack.length - 1] : null;
    const def = (this.defsByName.get(name) || []).find((d) => d.line === row + 1);
    const kind = def ? def.kind : cls ? 'method' : 'function';
    const pl = this.paramList(F(n, 'parameters'));
    const pTxt = pl.length ? pl.map((p) => p.name + (p.typeNode ? `（${clip(p.typeNode.text, 20)}）` : '')).join('、') : 'なし';
    const head = n.text.slice(0, Math.max(0, (nameN ? nameN.startIndex : n.startIndex) - n.startIndex));
    let label;
    if (n.type === 'constructor_declaration' || (kind !== 'function' && (name === 'constructor' || name === '__init__'))) label = `クラス ${cls || ''} のコンストラクタ（インスタンス生成時に実行される初期化処理）の定義`;
    else if (S.id === 'java' && name === 'main' && /\bstatic\b/.test(head)) label = 'メソッド main の定義（プログラムの開始点）';
    else label = `${/\basync\b/.test(head) ? '非同期' : ''}${kind === 'function' ? '関数' : 'メソッド'} ${name} の定義${/\bstatic\b/.test(head) ? '（static: インスタンスなしで呼べる）' : ''}`;
    const ret = S.id === 'java' ? F(n, 'type') : F(n, 'return_type');
    this.annots(n, row);
    this.count('function');
    this.sayRow(row, `${label}（引数: ${pTxt}${ret ? `、戻り値の型: ${clip(ret.text, 24)}` : ''}）`, n.endPosition.row);
    this.fnBody(n, name);
  }
  hVarDecl(n) {
    const row = (F(n, 'type') || named(n).find((c) => c.type === 'variable_declarator') || n).startPosition.row;
    this.annots(n, row);
    const text = this.declText(n);
    this.sayRow(row, text, n.endPosition.row);
  }
  declText(n) {
    const S = this.spec, out = [];
    const tyN = F(n, 'type');
    const isField = n.type === 'field_declaration';
    const mods = named(n).find((c) => c.type === 'modifiers');
    const modT = mods ? mods.text : '';
    const kw = kids(n)[0] ? kids(n)[0].text : 'var';
    for (const dcl of named(n)) {
      if (dcl.type !== 'variable_declarator') continue;
      const nm = F(dcl, 'name'), v = F(dcl, 'value');
      if (!nm) continue;
      const name = nm.text, line = dcl.startPosition.row + 1;
      let ty = null, head, reassigned = false;
      if (tyN) {
        const tt = tyN.text;
        ty = tt === 'var' ? this.valueType(v) : S.resolveType ? S.resolveType(tt, this) : null;
        head = `${isField ? 'フィールド' : '変数'} ${name}（${tt === 'var' ? '型は右辺から決まる' : clip(tt, 28) + ' 型'}${/\bfinal\b/.test(modT) ? '、final: 再代入不可' : ''}${/\bstatic\b/.test(modT) ? '、static: クラスで共有' : ''}）`;
      } else {
        ty = this.valueType(v);
        head = `${kw === 'const' ? '定数（再代入不可の変数）' : '変数'} ${clip(name, 30)}`;
        reassigned = kw !== 'const' && (this.assigns.get(name) || 0) > 0;
        if (v && v.type === 'call_expression' && F(v, 'function') && F(v, 'function').text === 'require' && nm.type === 'identifier') {
          const a = named(F(v, 'arguments'))[0];
          if (a) { const mod = a.text.replace(/^['"`]|['"`]$/g, ''); this.importNames.set(name, { module: mod, member: '*', kind: 'namespace', line }); this.imports.push({ local: name, module: mod, member: '*', line }); }
        }
      }
      if (nm.type === 'identifier') this.declVar(name, ty, line, isField ? 'field' : 'var', reassigned);
      else for (const id of idents(nm)) this.declVar(id, null, line, 'var');
      if (v) {
        // 右辺そのものが関数式のときだけ、変数名を関数値の名前として渡す。呼び出し式などの内側にある無名関数へは渡さない。
        this.pendingName = nm.type === 'identifier' && FUNCS.has(v.type) ? name : null;
        const vt = this.ex(v); this.pendingName = null;
        out.push(`${head} を宣言し、${vt} で初期化する`);
      } else out.push(`${head} を宣言する（初期値の指定なし）`);
    }
    return out.join('。') || clip(n.text, 60);
  }
  assignText(c) {
    const S = this.spec, left = F(c, 'left'), right = F(c, 'right');
    const op = F(c, 'operator') ? F(c, 'operator').text : '=';
    if (!left) return clip(c.text, 60);
    if (!right) { const ty = F(c, 'type'); return `${this.ex(left)} の型を ${ty ? clip(ty.text, 24) : '?'} と注記する（値は代入しない）`; }
    const line = c.startPosition.row + 1;
    if (op === '=') {
      if (left.type === 'identifier' && S.id === 'python' && !this.late) {
        const scope = this.scopes[this.scopes.length - 1];
        if (!scope.has(left.text)) this.declVar(left.text, this.valueType(right), line, 'var', (this.assigns.get(left.text) || 0) > 1);
      } else if (MEMBER.has(left.type) && this.isSelf(F(left, 'object'))) {
        const p = F(left, 'property') || F(left, 'attribute') || F(left, 'field');
        if (p && S.id !== 'java') {
          const vt = this.valueType(right);
          if (this.memberTypes.has(p.text)) { const old = this.memberTypes.get(p.text); if (!old || !vt || old.owner !== vt.owner) this.memberTypes.set(p.text, null); }
          else this.memberTypes.set(p.text, vt ? { ...vt, line } : null);
        }
      }
      const lt = left.type === 'identifier' ? `変数 ${left.text}` : this.ex(left);
      this.pendingName = left.type === 'identifier' && FUNCS.has(right.type) ? left.text : null;
      const rt = this.ex(right); this.pendingName = null;
      return `${lt} に ${rt} を代入する`;
    }
    const lt = this.ex(left), rt = this.ex(right);
    switch (op) {
      case '+=': return `${lt} に ${rt} を加える（足した結果を入れ直す。文字列やリストなら連結）`;
      case '-=': return `${lt} から ${rt} を引く（結果を入れ直す）`;
      case '*=': return `${lt} に ${rt} を掛ける（結果を入れ直す）`;
      case '/=': return `${lt} を ${rt} で割る（結果を入れ直す）`;
      case '%=': return `${lt} を ${rt} で割った余りにする`;
      default: return `${lt} を演算 ${op} で更新する（右辺: ${rt}）`;
    }
  }
  stmtText(c) {
    if (!c) return '（空の文）';
    switch (c.type) {
      case 'assignment_expression': case 'augmented_assignment_expression': case 'assignment': case 'augmented_assignment':
        return this.assignText(c);
      case 'update_expression': return this.ex(c);
      case 'call_expression': case 'call': case 'method_invocation': case 'new_expression': case 'object_creation_expression':
        return this.call(c).verb;
      case 'await_expression': case 'await': {
        const x = named(c)[0];
        return x && CALLS.has(x.type) ? `${this.call(x).verb}。その完了を待つ（await）` : `${this.ex(x)} の完了を待つ（await）`;
      }
      case 'yield': case 'yield_expression': { const x = named(c)[0]; return `${x ? this.ex(x) : '値なし'} を呼び出し元へ 1 つ渡して一時停止する（yield）`; }
      case 'string': case 'concatenated_string':
        if (this.spec.id === 'python') return 'ドキュメント文字列などの文字列だけの文（説明文。処理には影響しない）';
        return /use strict/.test(c.text) ? '厳格モード（strict mode）を有効にする指定' : `文字列 ${clip(c.text, 24)} だけの文（処理には影響しない）`;
      case 'parenthesized_expression': return this.stmtText(named(c)[0]);
      default: return `式 ${this.ex(c)} を評価する（結果は使われない）`;
    }
  }
  inline(n) {
    if (!n || n.type === 'empty_statement') return '';
    if (/declaration$/.test(n.type)) return this.declText(n);
    if (n.type === 'expression_statement') return this.stmtText(named(n)[0]);
    return this.stmtText(n);
  }
  hExpr(n) {
    const c = named(n)[0];
    if (c && this.spec.handlers[c.type]) { this.walk(c); return; }
    this.say(n, this.stmtText(c));
  }
  hIf(n, elif, custom) {
    this.count('if');
    const cq = F(n, 'consequence');
    const txt = custom || `${elif ? 'そうでなく、もし' : 'もし'}「${this.cond(F(n, 'condition'))}」なら、次を実行する`;
    this.sayRow(n.startPosition.row, txt, (cq || n).endPosition.row);
    this.walk(cq);
    for (const a of kids(n)) {
      if (a.type === 'elif_clause') {
        this.sayRow(a.startPosition.row, `そうでなく、もし「${this.cond(F(a, 'condition'))}」なら、次を実行する`, a.endPosition.row);
        this.walk(F(a, 'consequence'));
      } else if (a.type === 'else_clause') this.elseOf(a.startPosition.row, F(a, 'body') || named(a)[0], n);
    }
    const alt = F(n, 'alternative');
    if (alt && alt.type !== 'else_clause' && alt.type !== 'elif_clause') {
      const tok = kids(n).find((k) => k.type === 'else');
      this.elseOf((tok || alt).startPosition.row, alt, n);
    }
  }
  elseOf(row, inner, n) {
    if (inner && inner.type === 'if_statement') { this.hIf(inner, true); return; }
    this.sayRow(row, `そうでなければ（L${n.startPosition.row + 1} の条件が成り立たない場合）、次を実行する`, inner ? inner.endPosition.row : row);
    this.walk(inner);
  }
  hFor(n) {
    const init = F(n, 'init') || F(n, 'initializer'), c = F(n, 'condition'), u = F(n, 'update') || F(n, 'increment');
    const it = this.inline(init);
    const hasC = c && c.type !== 'empty_statement';
    const ct = hasC ? this.cond(c) : '';
    const ut = u ? this.inline(u) : '';
    this.count('loop');
    this.say(n, `繰り返し（for）: ${it ? `最初に「${it}」。` : ''}${hasC ? `「${ct}」が成り立つ間くり返す` : '終了条件なしでくり返す'}${ut ? `。各回の終わりに「${ut}」` : ''}`);
    this.walk(F(n, 'body'));
  }
  hForEach(n) {
    const left = F(n, 'left') || F(n, 'name'), right = F(n, 'right') || F(n, 'value');
    const isIn = this.spec.id === 'javascript' && F(n, 'operator') && F(n, 'operator').text === 'in';
    const r = this.ex(right);
    const line = n.startPosition.row + 1;
    for (const id of left && left.type === 'identifier' ? [left.text] : idents(left)) this.declVar(id, null, line, 'var');
    this.count('loop');
    const lt = left ? clip(left.text, 24) : '?';
    this.say(n, isIn ? `${r} のキー（プロパティ名）を 1 つずつ ${lt} に取り出して繰り返す` : `${r} の要素を先頭から 1 つずつ ${lt} に取り出して繰り返す`);
    this.walk(F(n, 'body'));
    const alt = F(n, 'alternative');
    if (alt) this.walk(alt);
  }
  hWhile(n) {
    this.count('loop');
    this.say(n, `「${this.cond(F(n, 'condition'))}」が成り立つ間、次をくり返す`);
    this.walk(F(n, 'body'));
    const alt = F(n, 'alternative');
    if (alt) this.walk(alt);
  }
  hDo(n) {
    this.count('loop');
    const c = F(n, 'condition');
    const ct = this.cond(c);
    this.say(n, `まず 1 回実行し、その後は「${ct}」が成り立つ間くり返す（do-while）`);
    this.walk(F(n, 'body'));
    if (c && c.startPosition.row !== n.startPosition.row && !this.caps[c.startPosition.row]) this.sayRow(c.startPosition.row, `「${ct}」が成り立てば L${n.startPosition.row + 1} に戻ってくり返す`);
  }
  hReturn(n) {
    const v = named(n)[0];
    this.say(n, v ? `${this.ex(v)} を呼び出し元に返して、この関数の処理を終える` : 'この関数の処理を終えて呼び出し元に戻る（戻り値なし）');
  }
  hBreak(n) { this.say(n, '今の繰り返し（または switch）をここで抜ける'); }
  hContinue(n) { this.say(n, '今の回の残りを飛ばして、繰り返しの次の回へ進む'); }
  hThrow(n) {
    const v = named(n)[0];
    this.say(n, v ? `例外 ${this.ex(v)} を投げる（ここで処理を中断し、呼び出し元の例外処理へ移る）` : '捕まえている例外をそのまま投げ直す');
  }
  hTry(n) {
    this.count('try');
    const res = F(n, 'resources');
    const body = F(n, 'body');
    this.sayRow(n.startPosition.row, res ? `リソース ${clip(res.text, 40)} を用意して次を試す（終了時に自動で閉じる。例外が起きたら catch へ）` : '次の処理を試す（例外が起きたら下の catch / except の処理へ移る）', (body || n).endPosition.row);
    this.walk(body);
    for (const c of kids(n)) {
      if (c.type === 'catch_clause') {
        const p = F(c, 'parameter') || named(c).find((x) => x.type === 'catch_formal_parameter');
        const pn = p ? (F(p, 'name') ? F(p, 'name').text : firstIdent(p)) : null;
        this.sayRow(c.startPosition.row, `上の処理で例外が起きた場合の処理${p ? `（例外を ${clip(p.text, 30)} として受け取る）` : ''}`, c.endPosition.row);
        this.scopes.push(new Map());
        if (pn) this.declVar(pn, null, c.startPosition.row + 1, 'param');
        this.walk(F(c, 'body') || named(c).find((x) => BLOCKS.has(x.type)));
        this.scopes.pop();
      } else if (c.type === 'except_clause') {
        const hdr = clip((c.text.split('\n')[0] || '').replace(/^except\s*/, '').replace(/:\s*(#.*)?$/, ''), 40);
        this.sayRow(c.startPosition.row, hdr ? `上の処理で例外 ${hdr} が起きた場合の処理` : '上の処理でどの例外が起きた場合にも行う処理', c.endPosition.row);
        for (const b of named(c)) if (b.type === 'block') this.walk(b);
      } else if (c.type === 'finally_clause') {
        this.sayRow(c.startPosition.row, '例外の有無にかかわらず、最後に必ず実行する処理（finally）', c.endPosition.row);
        for (const b of named(c)) this.walk(b);
      } else if (c.type === 'else_clause') {
        this.sayRow(c.startPosition.row, '例外が起きなかった場合に実行する処理（else）', c.endPosition.row);
        this.walk(F(c, 'body') || named(c)[0]);
      }
    }
  }
  hSwitch(n) {
    this.count('switch');
    const v = F(n, 'value') || F(n, 'condition');
    this.say(n, `${this.cond(v)} の値によって処理を分ける（switch）`);
    for (const c of named(F(n, 'body'))) {
      let label, rest;
      if (c.type === 'switch_case') { const val = F(c, 'value'); label = `値が ${this.ex(val)} の場合`; rest = named(c).filter((x) => !val || x.startIndex !== val.startIndex); }
      else if (c.type === 'switch_default') { label = 'どの場合にも当てはまらないとき（default）'; rest = named(c); }
      else if (c.type === 'switch_block_statement_group' || c.type === 'switch_rule') {
        const labs = named(c).filter((x) => x.type === 'switch_label');
        const lt = labs.map((x) => x.text).join(' ');
        label = /\bdefault\b/.test(lt) ? 'どの場合にも当てはまらないとき（default）' : `値が ${clip(lt.replace(/\bcase\b/g, '').replace(/[:>\-\s]+$/, ''), 30)} の場合`;
        rest = named(c).filter((x) => x.type !== 'switch_label');
      } else { this.walk(c); continue; }
      this.sayRow(c.startPosition.row, label);
      for (const s of rest) this.walk(s);
    }
  }

  // ---- 後段: オブジェクトの項目行・メソッドチェーンの継続行（スコープ外なので推測以下）----
  latePass() {
    this.late = true;
    for (const p of this.pairs) {
      const row = p.startPosition.row;
      if (this.caps[row] || row >= this.lineCount) continue;
      const k = F(p, 'key'), v = F(p, 'value');
      if (!k || !v) continue;
      this.cur = { rank: 0, ev: [] };
      const vt = FUNCS.has(v.type) ? '関数' : this.ex(v);
      this.note(1, '周囲の文脈（スコープ）を使わずに解釈したため推測');
      this.sayRow(row, `項目 ${clip(k.text, 24)} に ${vt} を設定する`, v.endPosition.row);
    }
    for (const { n, prop } of this.chains) {
      const row = prop.startPosition.row;
      if (this.caps[row] || row >= this.lineCount) continue;
      this.cur = { rank: 0, ev: [] };
      const args = named(F(n, 'arguments')).map((a) => this.ex(a, 2));
      const cs = candidatesByName(this.spec.id, prop.text);
      this.note(cs.length ? 1 : 2, '直前の結果の型が未解決');
      for (const c of cs.slice(0, 3)) this.note(1, `候補（推測）: ${apiLabel(c)} — ${fill(c.desc, '直前の結果', args)}`);
      if (!cs.length) this.recordQualifier('（型が未解決のため具体的な動作は不明）');
      this.sayRow(row, `続けて、直前の結果の ${prop.text} メソッドを${args.length ? `引数 ${args.join('、')} で` : ''}呼び出す${cs.length ? `（候補: ${fill(cs[0].desc, '直前の結果', args)}。型未解決のため推測）` : '（型が未解決のため具体的な動作は不明）'}`);
    }
    this.late = false;
  }

  // ---- 行の後処理: すべての行に必ず 1 つの字幕エントリを対応させる ----
  finishLines(lines) {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i], cap = this.caps[i];
      const ids = this.idRows[i] ? Array.from(this.idRows[i]).slice(0, 20) : [];
      let kind, sub, conf = null, ev = [];
      if (cap) { kind = 'stmt'; sub = cap.parts.join(' ／ '); conf = CONF[cap.rank]; ev = cap.ev; }
      else if (!text.trim()) { kind = 'blank'; sub = ''; }
      else if (this.commentRows.has(i)) { kind = 'comment'; sub = 'コメント（人が読むための説明。実行されない）'; }
      else if (this.errRows.has(i)) { kind = 'err'; sub = '構文エラーの範囲のため、この行は解析できません'; conf = 'unknown'; ev = ['構文解析器がこの範囲を解釈できなかった']; }
      else if (/^[\s)\]};,]*$/.test(text)) { kind = 'close'; sub = this.closeOf[i] !== undefined ? `↑ L${this.closeOf[i] + 1} から始まるまとまりの終わり` : '（閉じ括弧）'; }
      else if (this.contOf[i] !== undefined) { kind = 'cont'; sub = `↑ L${this.contOf[i] + 1} の続き`; }
      else { kind = 'other'; sub = '（この行の説明は未対応）'; conf = 'unknown'; ev = ['対応する説明規則がない']; }
      // refs: この行で確定できた「名前 → 定義行」。amb: この行で呼び出し先を断定しなかった名前。
      out.push({ n: i + 1, text, sub, conf, kind, ev, ids, refs: this.rowRefs[i] || null, amb: this.rowAmb[i] ? Array.from(this.rowAmb[i]) : [] });
    }
    return out;
  }
}
