import {Parser, Language} from './vendor/web-tree-sitter.js';
import {explainJava} from './java-rules.mjs';
import {explainMulti} from './multi-rules.mjs';
const maxBytes=1024*1024,maxLines=20000;
const engines=Object.freeze({java:'tree-sitter-java.wasm',javascript:'tree-sitter-javascript.wasm',python:'tree-sitter-python.wasm'});
let initialized=false;
async function getParser(lang){
 if(!Object.hasOwn(engines,lang))throw Error('対応していない言語です。');
 if(!initialized){await Parser.init({locateFile:()=>new URL('./vendor/web-tree-sitter.wasm',import.meta.url).href});initialized=true}
 const language=await Language.load(new URL('./vendor/'+engines[lang],import.meta.url).href);
 const p=new Parser();p.setLanguage(language);return p;
}
self.onmessage=async ({data})=>{
 const {id,text,language}=data;let tree,p;
 try{
  if(typeof text!=='string'||new TextEncoder().encode(text).length>maxBytes||text.split('\n').length>maxLines)throw Error('入力上限（1MB・20,000行）を超えています。');
  p=await getParser(language);
  const normalized=text.replace(/\r\n?/g,'\n');tree=p.parse(normalized);
  if(!tree)throw Error('構文解析できませんでした。');
  const result=language==='java'?explainJava(tree.rootNode,normalized):explainMulti(tree.rootNode,normalized,language);
  self.postMessage({id,result:{...result,language}});
 }catch(e){self.postMessage({id,error:String(e.message||e).slice(0,200)});}
 finally{tree?.delete();p?.delete();}
};
