import { analyze } from './tests/helpers.mjs';
const cases=[
['nested.js','function calculate() { return 4; }\nfunction wrap() {\n  function calculate() { return 9; }\n  return calculate();\n}\ncalculate();'],
['siblings.js','function left() {\n  function value() { return 5; }\n  return value();\n}\nfunction right() {\n  function value() { return 8; }\n  return value();\n}'],
['param.js','function calc() { return 1; }\nfunction run(calc) {\n  return calc();\n}\ncalc();'],
['rebound.js','function saved() { return 1; }\nsaved = null;\nsaved();'],
['nested.py','def score():\n    return 1\ndef outer():\n    def score():\n        return 2\n    return score()\nscore()'],
['rebound.py','def handler():\n    return 1\nhandler = 42\nhandler()'],
['param.py','def calc():\n    return 1\ndef run(calc):\n    return calc()\ncalc()'],
['class.java','class A { int get() { return 1; } }\nclass B { int get() { return 2; } }\nclass Main {\n  void use() {\n    B b = new B();\n    b.get();\n  }\n}']
];
for(const [path,text] of cases){const r=await analyze(text,path); console.log(JSON.stringify({path,lines:r.lines.map(l=>({line:l.n,sub:l.sub,conf:l.conf,ev:l.ev})),calls:r.overview.calls,defs:r.defs}));}
