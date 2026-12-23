import assert from 'node:assert/strict';
import {Parser,Language} from 'web-tree-sitter';
import {detectLanguage,selectLanguage} from '../src/language.mjs';
import {explainMulti} from '../src/multi-rules.mjs';
const cases=[['public class Main { }','','java'],['const x = () => 2;','','javascript'],['interface User { name: string }','','typescript'],['def add(x, y):\n    return x+y','','python'],['SELECT * FROM t;','','sql'],['<!DOCTYPE html><html></html>','','html'],['.box { color: red; }','','css'],['x = 1','',null],['print(1)','other.java','java'],['# comment','x.PY','python'],['const x = 2;','x.js','javascript']];
for(const [text,name,language] of cases)assert.equal(detectLanguage(text,name).language,language);
assert.equal(selectLanguage({text:'public class X {}',manual:'python',supported:['java','python']}).language,'python');
assert.equal(selectLanguage({text:'def f():\n pass',supported:['java']}).detected,'python');
console.log('Language detection: 13 assertions PASS');
await Parser.init();
const samples={
 javascript:'import x from "x";\nconst tax = 0.1;\nfunction total(cost) {\n let result = cost*tax;\n if(result>0){result += 2;}\n for(let i=0;i<3;i++){foo(i)}\n return result;\n}\nclass A { run(){return 1;} }\n',
 python:'from math import sqrt\nclass A:\n def total(self, cost):\n  result = cost * 2\n  if result > 0:\n   result += 2\n  for i in range(3):\n   foo(i)\n  return result\n'
};
for(const [lang,source] of Object.entries(samples)){
 const parser=new Parser;parser.setLanguage(await Language.load('node_modules/tree-sitter-'+lang+'/tree-sitter-'+lang+'.wasm'));
 const tree=parser.parse(source);
 assert.equal(tree.rootNode.hasError,false);
 const result=explainMulti(tree.rootNode,source,lang);
 assert.deepEqual(result.rows.map(r=>r.source),source.split('\n'));
 assert.deepEqual(result.rows.map(r=>r.line),source.split('\n').map((_,i)=>i+1));
 assert(result.rows.some(r=>r.subtitle.includes('foo')&&r.subtitle.includes('不明')));
 assert(result.rows.some(r=>r.subtitle.includes('result')&&r.subtitle.includes('代入')));
 assert(result.rows.some(r=>r.subtitle.includes('result')&&r.subtitle.includes('返')));
 assert(result.symbols.some(s=>s.name==='total'));
 assert(result.calls.some(c=>c.name==='foo'));
 assert.equal(result.rows.at(-1).subtitle,'');
 const bad=lang==='python'?'def x(:\n':'const = ;\n';
 const err=parser.parse(bad);
 assert(err.rootNode.hasError);
 assert(explainMulti(err.rootNode,bad,lang).rows.some(r=>r.subtitle.includes('構文エラー')));
 err.delete();tree.delete();parser.delete();
 console.log(lang+': AST, line mapping, symbols, unknown call, return, error PASS');
}
