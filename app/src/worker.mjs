import {Parser, Language} from './vendor/web-tree-sitter.js';
import {explainJava} from './java-rules.mjs';
import {explainMulti} from './multi-rules.mjs';
import {collectIndex} from './indexer.mjs';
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
 const {id,text,language,filename,project}=data;let tree,p;
 try{
  if(Array.isArray(project)){
   if(project.length>64)throw Error('プロジェクト件数上限');
   const records=[];let truncated=false,skipped=0;
   for(const f of project){
    if(!Object.hasOwn(engines,f.language)){skipped++;continue;}
    if(typeof f.text!=='string'||new TextEncoder().encode(f.text).length>maxBytes||f.text.split(/\r\n?|\n/).length>maxLines)throw Error('プロジェクト内のファイル容量上限');
    p=await getParser(f.language);
    tree=p.parse(f.text.replace(/\r\n?/g,'\n'));
    if(tree){const index=collectIndex(tree.rootNode,f.language,f.name);records.push(...index.records.slice(0,20000-records.length));truncated ||= index.truncated||records.length>=20000;}
    tree?.delete();tree=null;p.delete();p=null;
    if(records.length>=20000)break;
   }
   self.postMessage({id,index:{records,truncated,skipped}});return;
  }
  if(typeof text!=='string'||new TextEncoder().encode(text).length>maxBytes||text.split('\n').length>maxLines)throw Error('入力上限（1MB・20,000行）を超えています。');
  p=await getParser(language);
  const normalized=text.replace(/\r\n?/g,'\n');tree=p.parse(normalized);
  if(!tree)throw Error('構文解析できませんでした。');
  const result=language==='java'?explainJava(tree.rootNode,normalized):explainMulti(tree.rootNode,normalized,language);
  self.postMessage({id,result:{...result,language,index:collectIndex(tree.rootNode,language,filename)}});
 }catch(e){self.postMessage({id,error:String(e.message||e).slice(0,200)});}
 finally{tree?.delete();p?.delete();}
};
