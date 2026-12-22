import {Parser, Language} from './vendor/web-tree-sitter.js';
import {explainJava} from './java-rules.mjs';
let parser;
const maxBytes=1024*1024, maxLines=20000;
async function getParser(){
 if (!parser){
  await Parser.init({locateFile:()=>new URL('./vendor/web-tree-sitter.wasm',import.meta.url).href});
  const language=await Language.load(new URL('./vendor/tree-sitter-java.wasm',import.meta.url).href);
  parser=new Parser();parser.setLanguage(language);
 }
 return parser;
}
self.onmessage=async ({data})=>{
 const {id,text}=data;let tree;
 try{
  if(typeof text!=='string'||new TextEncoder().encode(text).length>maxBytes||text.split('\n').length>maxLines) throw Error('入力上限（1MB・20,000行）を超えています。');
  const p=await getParser();
  const normalized=text.replace(/\r\n?/g,'\n');tree=p.parse(normalized);
  if(!tree)throw Error('構文解析できませんでした。');
  const result=explainJava(tree.rootNode,normalized);
  self.postMessage({id,result});
 }catch(e){self.postMessage({id,error:String(e.message||e).slice(0,200)});}
 finally{tree?.delete();}
};
