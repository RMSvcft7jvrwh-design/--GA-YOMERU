import {analyze} from './tests/helpers.mjs';
const cases=[
['Demo.java',`import java.util.List;
class Demo {
  void run() {
    var active = List.of(1).stream().map(
      n -> {
        return n + 1;
      }
    ).toList();
  }
}`],
['Direct.java',`import java.util.function.Function;
class Demo {
  void run() {
    Function<Integer,Integer> f = x -> x + 1;
    int result = f.apply(2);
  }
}`],
['Nested.java',`class Demo {
  void run() {
    var result = outer(
      x -> inner(y -> y + x)
    );
  }
}`],
['Separate.java',`class Demo {
  void run() {
    Runnable action =
      () -> { System.out.println("go"); };
    action.run();
  }
}`],
['callback.js',`const total = xs.map(
  x => { return x + 1; }
);
const twice = x => x * 2;
twice(3);`],
['nested.js',`const outer = x => [
  y => y + x,
  function named(z) { return z + x; }
];
outer(5);`],
['callback.py',`items = list(map(
    lambda x: x + 1, data))
f = lambda y: y * 2
f(3)`],
['nested.py',`def wrap():
    fn = lambda x: (lambda y: y + x)
    return fn(1)
wrap()`]
];
for (const [path,code] of cases) {
 const r=await analyze(code,path);
 console.log(JSON.stringify({path,code,lines:r.lines.map(l=>({line:l.n,sub:l.sub,conf:l.conf,ev:l.ev,identifiers:l.identifiers})),calls:r.overview.calls,defs:r.defs}));
}
