// Tsumugi: shared AST walker & per-language structural details.
// Small Fable phrase catalog is data only, reviewed and tested by Tsumugi.
import {PHRASES} from './phrases.mjs';
const UNKNOWN='不明';
const field=(n,k)=>n?.childForFieldName(k);
const clip=n=>String(n?.text??'').replace(/\s+/g,' ').trim().slice(0,100);
const nm=(n,k)=>clip(field(n,k));
const line=n=>n.startPosition.row+1;
function declared(n,kind){
 const name=nm(n,'name');
 return name?[kind,name]:null;
}
function details(n,lang){
 switch(n.type){
  case 'function_declaration':case 'function_definition':case 'method_definition':
   return {text:`${nm(n,'name')||UNKNOWN} ${nm(n,'parameters')||'()'} を定義。実際の呼出・効果は別途確認。`,symbol:declared(n,n.type==='method_definition'?'method':'function')};
  case 'class_definition':case 'class_declaration':
   return {text:`${nm(n,'name')||UNKNOWN} をクラスとして定義。`,symbol:declared(n,'class')};
  case 'variable_declarator':
   return {text:`${nm(n,'name')||UNKNOWN} を宣言し${field(n,'value')?'初期化式 '+nm(n,'value')+' の結果を設定。':'初期化式なし。'}`,symbol:declared(n,'variable')};
  case 'assignment':case 'assignment_expression':case 'augmented_assignment':case 'augmented_assignment_expression':
   return {text:`${nm(n,'left')||UNKNOWN} に右辺 ${nm(n,'right')||UNKNOWN} の値${/augmented/.test(n.type)?'を演算して代入する。':'を代入する。'}`};
  case 'call':case 'call_expression':
   return {text:`${nm(n,'function')||UNKNOWN}${nm(n,'arguments')} を呼び出す。具体的な動作・戻り値は不明。`,call:nm(n,'function')||UNKNOWN};
  case 'if_statement':case 'elif_clause':
   return {text:`条件 ${nm(n,'condition')||UNKNOWN} が真のとき対応する分岐を実行。`};
  case 'while_statement':
   return {text:`条件 ${nm(n,'condition')||UNKNOWN} が真の間繰り返す。`};
  case 'for_statement':
   return {text:lang==='python'?`${nm(n,'right')||UNKNOWN} を反復し、各値を ${nm(n,'left')||UNKNOWN} に割り当て本体を実行。`:`for 文：初期化・条件・更新に従って本体を反復する。`};
  case 'for_in_statement':
   return {text:'for-in / for-of 文：対象に応じて反復する。'};
  case 'return_statement':
   return {text:n.namedChildren.length?`式 ${clip(n.namedChildren[0])} の値を呼出元へ返して終了。 `:'値を明示せず、関数を終了。'};
  case 'import_statement':case 'import_from_statement':
   return {text:`取り込み宣言：${clip(n)}。対象モジュールの実際の内容・副作用は不明。`};
  case 'comment':
   return {text:'コメント（通常の実行処理ではない）。'};
  case 'new_expression':
   return {text:`${nm(n,'constructor')||UNKNOWN} でオブジェクト生成を試みる。具体的効果は不明。`};
  default:return null;
 }
}
export function explainMulti(root,text,lang){
 if(!Object.hasOwn(PHRASES,lang))throw Error('未対応言語');
 const normalized=String(text).replace(/\r\n?/g,'\n');
 const rows=normalized.split('\n').map((source,i)=>({line:i+1,source,subtitle:'',confidence:0}));
 const symbols=[],calls=[],locked=new Set(),parts=new Map(),stack=[root];
 let visited=0,errors=0,truncated=false;
 const counts=Object.create(null);
 while(stack.length){
  if(++visited>200000){truncated=true;break;}
  const n=stack.pop(); if(!n)continue;
  const r=line(n)-1,end=Math.min(n.endPosition.row,rows.length-1);
  if(n.type==='ERROR'||n.isMissing){
   errors++;
   for(let j=r;j<=end;j++){locked.add(j);rows[j].subtitle='不明（構文エラー・欠落）';rows[j].confidence=0}
   continue;
  }
  const d=details(n,lang), phrase=Object.hasOwn(PHRASES[lang],n.type)?PHRASES[lang][n.type]:null;
  const description=d?.text||phrase;
  if(description){
   counts[n.type]=(counts[n.type]||0)+1;
   if(d?.symbol && symbols.length<10000)symbols.push({kind:d.symbol[0],name:d.symbol[1],line:r+1});
   if(d?.call && calls.length<10000)calls.push({name:d.call,line:r+1});
   if(r>=0&&r<rows.length&&!locked.has(r)){
    const p=parts.get(r)||[];
    if(p.length<4&&!p.includes(description)){p.push(description);parts.set(r,p)}
    rows[r].subtitle=p.join(' / ')+(p.length===4?'（ほかの構文を省略する場合あり）':'');
    rows[r].confidence=rows[r].subtitle.includes(UNKNOWN)?0.4:0.85;
   }
   if(n.type==='comment')for(let j=r+1;j<=end;j++){if(!locked.has(j)&&!rows[j].subtitle){rows[j].subtitle='コメント（続き）';rows[j].confidence=0.85;}}
  }
  for(let j=n.childCount-1;j>=0;j--)stack.push(n.child(j));
 }
 for(const r of rows)if(!r.subtitle){
  if(!r.source.trim())r.confidence=1;
  else if(/^[\s{}();,]+$/.test(r.source)){r.subtitle='構文の区切り。';r.confidence=0.8}
  else r.subtitle=truncated?'不明（解析上限）':'不明（続き・未対応構文を含む）';
 }
 return {rows,symbols,calls,summary:[
  `${lang==='python'?'Python':'JavaScript'} の静的構文解析`,
  `定義候補 ${symbols.length}件、関数呼出候補 ${calls.length}件、構文エラー ${errors}件`,
  ...(truncated?['解析上限に達したため一部は未解析。']:[]),
  '呼出関係の解決、実行時の値、設計意図は未確定。'
 ]};
}
