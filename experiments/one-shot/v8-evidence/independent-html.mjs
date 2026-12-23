import {analyze} from './tests/helpers.mjs';
import {readFile} from 'node:fs/promises';
const cases={
menu:`<nav class="desktop-nav" aria-label="ページ内メニュー">
  <a href="#how">体験の流れ</a>
  <a href="#access">アクセス</a>
</nav>
<section id="how"><h2>体験の流れ</h2></section>
<section id="access"><h2>アクセス</h2></section>`,
meta:'<meta charset="UTF-8">',
faq:`<section id="faq">
<h2>FAQ</h2>
<details>
  <summary>予約は必要ですか？</summary>
  <p>予約なしでも利用できます。</p>
</details>
</section>`,
form:`<form id="contact" action="/send" method="post">
  <label for="email">メール</label>
  <input id="email" type="email" name="mail" required placeholder="例@example.com">
  <label for="missing">連絡先</label>
  <button type="submit" disabled>送信</button>
</form>
<button type="submit" form="contact">外部の送信ボタン</button>`,
product:`<main><h1>商品一覧</h1>
<article class="product-card">
<figure><picture><source srcset="images/small.webp" media="(max-width: 640px)"><img alt="黒いケース" src="images/large.webp"></picture>
<figcaption>ケース</figcaption></figure>
<a href="details.html">詳細</a></article>
<aside>注意</aside></main>`,
multi:`<!-- comment with <fake> -->
<section
 id="top"
 class="hero"
 data-slide="1" aria-label="案内">
  <div><span>内容</span><br><img src="x.png" alt="写真"></div>
</section>`,
compact:'<main><h1>題名</h1><p>A<strong>B</strong>C</p><hr><footer>終わり</footer></main>',
malformed:`<ul>
<li>一
<li>二
</ul>
<div><p>未閉じ
<section id="last">終端`,
broken:`<a href="#same">重複</a>
<a href="#none">不明</a>
<div id="same">A</div>
<p id="same">B</p>
<label for="nope">未定義</label>
<button form="none" type="submit">送信</button>`,
standard:`<dialog aria-labelledby="dlgtitle"><h2 id="dlgtitle">案内</h2></dialog>
<template id="item"><p>未表示</p></template>
<canvas width="100" height="100">代替</canvas>
<svg viewBox="0 0 10 10"><circle r="4"/></svg>
<video controls src="x.mp4"></video>
<audio src="x.mp3" controls></audio>
<iframe src="https://example.invalid"></iframe>`,
hostile:`<script>window.__xss=1; const s = "<div>"; fetch("https://example.invalid/hit");</script>
<img src="https://example.invalid/trap" onerror="window.__xss=2">
<iframe srcdoc="<script>window.__xss=3</script>"></iframe>
<a href="javascript:alert(1)">危険</a>`,
};
cases.actualLP=await readFile('./actual-lp.html','utf8');
for(const [name,code] of Object.entries(cases)){
 try{
 const r=await analyze(code,name+'.html');
 console.log(JSON.stringify({name,expected:code.replace(/\r\n?/g,'\n').split('\n').length-(code.endsWith('\n')?1:0),result:r}));
 }catch(e){console.log(JSON.stringify({name,error:String(e)}))}
}
