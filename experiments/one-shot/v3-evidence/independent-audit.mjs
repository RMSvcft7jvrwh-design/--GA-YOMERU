import { analyze } from './tests/helpers.mjs';
const cases=[
['scope.js','function repeat() { return 1; }\nfunction outer() {\n  function repeat() { return 2; }\n  return repeat();\n}\nrepeat();'],
['scope.py','def use():\n    len = lambda x: 99\n    return len([1,2])\nprint(len([1,2]))'],
['shadow.java','class Custom { void clear() {} }\nclass Sample {\n  void f() {\n    Custom items = new Custom();\n    items.clear();\n  }\n}'],
['reassign.js','let items = [];\nitems = makeCustom();\nitems.push(5);'],
['reassign.py','items = []\nitems = make_custom()\nitems.append(5)'],
['dynamic.py','def f():\n    return 1\nf = None\nf()'],
['compare.js','let a = 1;\nif (a === "1") {\n  a++;\n}'],
];
for(const [path,text] of cases){const r=await analyze(text,path); console.log(JSON.stringify({path,lines:r.lines.map(l=>({line:l.n,sub:l.sub,conf:l.conf,ev:l.ev})),calls:r.overview.calls,defs:r.defs}));}
