import { analyze } from './tests/helpers.mjs';
const fixtures=[
['Receipt.java', 'import java.util.HashMap;\nclass Receipt {\n  HashMap<String,Integer> prices = new HashMap<>();\n  void check(String item) {\n    prices.put(item, 100);\n    if (prices.containsKey(item)) {\n      System.out.println(prices.get(item));\n    }\n    mystery.erase(item);\n  }\n}'],
['cash.js', 'const prices = [2, 4, 6];\nconst total = prices.reduce((a, b) => a + b, 0);\nconst order = prices.filter(n => n > 3);\nfunction priceWithTax(n) {\n  return n * 1.1;\n}\nconsole.log(priceWithTax(total));\nthirdParty.erase(total);\n\n'],
['cash.py','from collections import Counter\ncounts = Counter(["a", "b", "a"])\nfor item, n in counts.items():\n    if n > 1:\n        print(item, n)\nresult = [n * 2 for n in range(4)]\nthird_party.erase(result)\n'],
['broken.py','def foo(:\n  return 1\n\n'],
['long.js','const message = "'+'x'.repeat(220)+'";\nconst next = message.length;']
];
for(const [path,text] of fixtures){
 const r=await analyze(text,path);
 console.log(JSON.stringify({path,language:r.lang,match:r.lines.map(l=>l.text).join('\n')===text.replace(/\n$/,''),lines:r.lines.map(l=>({n:l.n,conf:l.conf,sub:l.sub})),warnings:r.warnings,defs:r.defs}));
}
