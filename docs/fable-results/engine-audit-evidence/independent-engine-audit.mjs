import {analyze} from './tests/helpers.mjs';
const cases=[
['arity_inherited.java',`class Base {
  void add(int a, int b) {}
}
class Child extends Base {
  void add(int a) {}
  void run() {
    add(1, 2);
  }
}`],
['receiver_overload.java',`class Cart {
  void add(int a) {}
  void add(int a, int b) {}
}
class Demo {
  void run() {
    Cart c = new Cart();
    c.add(1, 2);
  }
}`],
['main_int.java',`class Demo {
  public static void main(int x) {
    System.out.println(x);
  }
}`],
['record_accessor.java',`record Item(String name) {}
class Demo {
  void run(Item item) {
    String n = item.name();
  }
}`],
['stream_chain.java',`import java.util.List;
class Demo {
  void run() {
    var result = List.of("a", "bc").stream()
      .filter(x -> x.length() > 1)
      .map(String::toUpperCase)
      .toList();
  }
}`],
['unknown_declared.java',`class Demo {
  void run(MissingType service) {
    service.getValue();
  }
}`]
];
for(const [name, code] of cases){const r=await analyze(code,name);console.log(JSON.stringify({name,code,lines:r.lines.map(l=>({n:l.n,sub:l.sub,conf:l.conf,ev:l.ev})),defs:r.defs,calls:r.overview.calls}))}
