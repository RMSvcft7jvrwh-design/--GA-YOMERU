// AST-only occurrence index. Name similarity is not proof of a binding.
// The three languages share conservative labels; no type or dispatch inference.
const MAX_NODES=200000,MAX_RECORDS=5000;
const identifierTypes=new Set(['identifier','property_identifier','type_identifier','field_identifier','shorthand_property_identifier','shorthand_property_identifier_pattern']);
const defs={
 class_declaration:'クラス宣言',class_definition:'クラス定義',interface_declaration:'インターフェース宣言',enum_declaration:'列挙型宣言',record_declaration:'レコード宣言',
 function_declaration:'関数宣言',function_definition:'関数定義',method_declaration:'メソッド宣言',method_definition:'メソッド定義',constructor_declaration:'コンストラクタ宣言',
 variable_declarator:'変数宣言',formal_parameter:'引数宣言',spread_parameter:'引数宣言',catch_formal_parameter:'引数宣言'
};
const names=new Set(Object.keys(defs));
const fld=(n,k)=>n.childForFieldName(k);
const fieldText=(n,k)=>fld(n,k)?.text;
const shortName=(s)=>typeof s==='string'&&s.length<=128?s:null;
function callInfo(n,language){
 if(language==='java'&&n.type==='method_invocation'){
  const name=shortName(fieldText(n,'name'));const object=fieldText(n,'object');
  return name?{name,display:object?String(object).slice(0,128)+'.'+name:name}:null;
 }
 if((language==='javascript'&&n.type==='call_expression')||(language==='python'&&n.type==='call')){
  const f=fld(n,'function');if(!f)return null;
  const name=f.type==='identifier'?shortName(f.text):shortName(fieldText(f,'property')||fieldText(f,'attribute'));
  return name?{name,display:f.text.slice(0,256)}:null;
 }
 return null;
}
export function collectIndex(root,language,filename='（貼り付け）'){
 const records=[],seen=new Set(),stack=[root];let visited=0,truncated=false;
 const add=(n,name,kind,role,display=name)=>{
  if(!name||records.length>=MAX_RECORDS){if(records.length>=MAX_RECORDS)truncated=true;return;}
  const key=[n.startIndex,n.endIndex,name,role].join(':');
  if(seen.has(key))return;seen.add(key);
  records.push({name,kind,role,display,line:n.startPosition.row+1,column:n.startPosition.column+1,file:filename,language});
 };
 while(stack.length){
  if(++visited>MAX_NODES||records.length>=MAX_RECORDS){truncated=true;break}
  const n=stack.pop();if(!n||n.type==='ERROR'||n.isMissing)continue;
  if(names.has(n.type)){
   const name=fld(n,'name');
   if(name&&identifierTypes.has(name.type))add(name,shortName(name.text),defs[n.type],'definition');
  }
  // Python assignments and params: syntactic target only; assignment may rebind.
  if(language==='python'&&n.type==='assignment'){
   const target=fld(n,'left');if(target?.type==='identifier')add(target,shortName(target.text),'代入先（再代入の可能性）','target');
  }
  const c=callInfo(n,language);
  if(c)add(n,c.name,'呼び出し（解決未確定）','call',c.display);
  if(identifierTypes.has(n.type)){
   const name=shortName(n.text),parent=n.parent,decl=parent&&names.has(parent.type)&&fld(parent,'name')?.startIndex===n.startIndex&&fld(parent,'name')?.endIndex===n.endIndex;
   if(!decl)add(n,name,'識別子の出現（参照先未確定）','occurrence');
  }
  // Named traversal avoids comment/string text by AST shape, not substring matching.
  for(let i=n.namedChildCount-1;i>=0;i--)stack.push(n.namedChild(i));
 }
 return {records,truncated};
}
export function searchIndex(records,query,language=null){
 const q=String(query??'').trim().toLowerCase();
 if(!q||q.length>128)return [];
 return records.filter(r=>(!language||r.language===language)&&r.name.toLowerCase().includes(q))
  .sort((a,b)=>Number(b.name.toLowerCase()===q)-Number(a.name.toLowerCase()===q)||Number(b.role==='definition')-Number(a.role==='definition')).slice(0,200);
}
export function possibleDefinitions(records,call){
 if(call.role!=='call')return [];
 return records.filter(r=>r.role==='definition'&&r.name===call.name&&r.language===call.language).slice(0,20);
}
const glossary=Object.freeze({id:'識別子',user:'利用者',count:'個数・件数',total:'合計',qty:'数量（quantity の略称候補）',num:'数値（number の略称候補）',idx:'添字（index の略称候補）',req:'要求（request の略称候補）',res:'応答・結果（response/result の略称候補）',src:'元データ・ソース',dest:'宛先',db:'データベース',ctx:'文脈・コンテキスト',tmp:'一時的な値',max:'最大',min:'最小',len:'長さ',calc:'計算',price:'価格',amount:'金額・量',status:'状態',error:'エラー',date:'日付',time:'時刻・時間',list:'一覧',data:'データ',cache:'キャッシュ'});
export function identifierHints(name){
 const tokens=String(name??'').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2').replace(/([a-z0-9])([A-Z])/g,'$1 $2').split(/[_\s\d.-]+/).filter(Boolean).slice(0,12);
 return tokens.map(token=>({token,meaning:Object.hasOwn(glossary,token.toLowerCase())?glossary[token.toLowerCase()]:'不明',certainty:'命名からの推測'}));
}
