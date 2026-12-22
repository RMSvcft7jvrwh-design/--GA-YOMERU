// G3: conservative language detection. Filename is a hint, never proof.
export const LANGUAGES = Object.freeze({java:'Java',javascript:'JavaScript',typescript:'TypeScript',python:'Python',sql:'SQL',html:'HTML',css:'CSS'});
export const EXTENSIONS = Object.freeze({java:'java',js:'javascript',mjs:'javascript',cjs:'javascript',ts:'typescript',py:'python',sql:'sql',html:'html',htm:'html',css:'css'});
export function detectLanguage(text,filename=''){
 const suffix=String(filename).toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
 if(suffix && Object.hasOwn(EXTENSIONS,suffix))return {language:EXTENSIONS[suffix],basis:'拡張子',certain:false};
 const sample=String(text).slice(0,32768), lines=sample.split(/\r?\n/).slice(0,300).join('\n');
 const patterns={
  java:[[/^\s*package\s+[\w.]+\s*;/m,5],[/^\s*import\s+java(?:x)?\./m,6],[/\b(?:public|private|protected)\s+(?:static\s+)?(?:void|int|boolean|String|class)\s+\w+/,5],[/\bSystem\.out\.println\s*\(/,6]],
  javascript:[[/^\s*(?:const|let|var)\s+[$\w]+\s*=/m,3],[/\b(?:export\s+)?(?:async\s+)?function\s+[$\w]+\s*\(/,5],[/\b(?:const|let)\s+[$\w]+\s*=\s*(?:async\s+)?(?:\([^)]*\)|[$\w]+)\s*=>/,5],[/\bconsole\.(?:log|warn|error)\s*\(/,3]],
  typescript:[[/^\s*(?:export\s+)?interface\s+[$\w]+\s*(?:extends\s+[$\w]+\s*)?\{/m,6],[/^\s*(?:export\s+)?type\s+[$\w]+\s*=/m,5],[/\b(?:let|const)\s+[$\w]+\s*:\s*(?:string|number|boolean)\b/,6]],
  python:[[/^#![^\n]*\bpython(?:3(?:\.\d+)?)?\b/m,9],[/^\s*(?:async\s+)?def\s+\w+\([^)]*\)\s*(?:->[^:]+)?\s*:/m,7],[/^\s*from\s+[\w.]+\s+import\s+/m,5],[/^\s*(?:elif\s+.+|except(?:\s+[^:]+)?)\s*:/m,4]],
  sql:[[/^\s*SELECT\s+[\s\S]{1,100}?\bFROM\b/im,7],[/^\s*(?:CREATE\s+TABLE|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/im,7]],
  html:[[/^\s*<!DOCTYPE\s+html\b/im,9],[/<(?:html|head|body|div|p|section|script)\b[^>]*>/i,5],[/<\/(?:html|head|body|div|p|section|script)\s*>/i,3]],
  css:[[/^\s*[@.#][\w-]+[^{\n]*\{[^}]*:\s*[^;}]+[;}]/m,7],[/^\s*(?:body|html|:root)\s*\{[^}]*:/m,5]]
 };
 const ranked=Object.entries(patterns).map(([language,rules])=>[language,rules.reduce((n,[re,w])=>n+(re.test(lines)?w:0),0)]).sort((a,b)=>b[1]-a[1]);
 if(ranked[0][1]<5||ranked[0][1]-ranked[1][1]<2)return {language:null,basis:'判別不能・複数候補',certain:false};
 return {language:ranked[0][0],basis:'構文パターン候補',certain:false};
}
export function selectLanguage({text,filename,manual,supported}){
 if(manual && manual!=='auto')return supported.includes(manual)?{language:manual,basis:'手動指定',certain:false}:{language:null,basis:'未対応言語',certain:false,detected:manual};
 const found=detectLanguage(text,filename);
 return found.language&&!supported.includes(found.language)?{language:null,basis:'検出言語は未対応',certain:false,detected:found.language}:found;
}

