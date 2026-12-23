// v7〜v8: HTML 構造解析のテスト（構文解析器は不要）。期待値は実装を机上で追って書いたもの。
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeText } from '../src/core/analyze.js';
import { parseHtml } from '../src/core/html.js';

const html = (text, extra = {}) => analyzeText({ path: 'index.html', text, ...extra });
function aligned(r, src) {
  const lines = src.replace(/\n$/, '').split('\n');
  assert.equal(r.lines.length, lines.length);
  r.lines.forEach((l, i) => {
    assert.equal(l.n, i + 1);
    assert.equal(l.text, lines[i]);
    if (lines[i].trim()) assert.ok(l.sub.length > 0, `L${i + 1} に字幕がない`);
  });
}

test('字幕の品質基準: ページ内メニュー（仕様 3 章の例）', async () => {
  const src = [
    '<nav class="desktop-nav" aria-label="ページ内メニュー">',
    '  <a href="#how">体験の流れ</a>',
    '  <a href="#access">アクセス</a>',
    '</nav>',
  ].join('\n');
  const r = await html(src);
  assert.equal(r.lang, 'html');
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(1).sub, /^ページ内を移動するためのメニューを作ります。/);
  assert.equal(L(1).conf, 'confirmed');
  assert.match(L(2).sub, /^「体験の流れ」というリンクを作り、IDがhowの場所を移動先に指定します。/);
  assert.match(L(3).sub, /^「アクセス」というリンクを作り、IDがaccessの場所を移動先に指定します。/);
  assert.match(L(4).sub, /^ページ内メニューの終わりです。/);
  assert.equal(L(4).kind, 'close');
  // 属性の羅列（name="value"）をそのまま字幕にしない
  assert.doesNotMatch(L(1).sub, /class="/);
  // クラス名からの推測は主文と分けて表示する
  assert.match(L(1).sub, /【推測】/);
  assert.ok(L(1).parts.some((p) => p.conf === 'guess'));
  assert.ok(L(1).parts.some((p) => p.conf === 'confirmed'));
});

test('字幕の品質基準: meta charset と details', async () => {
  const r1 = await html('<meta charset="UTF-8">');
  assert.equal(r1.lines[0].sub, 'このページの文字コードをUTF-8に指定しています。日本語などを正しく表示するための設定です。');
  assert.equal(r1.lines[0].conf, 'confirmed');
  const src = ['<details>', '  <summary>予約は必要ですか？</summary>', '  <p>予約なしでも利用できます。</p>', '</details>'].join('\n');
  const r2 = await html(src);
  aligned(r2, src);
  assert.match(r2.lines[0].sub, /^クリックすると回答を開いたり閉じたりできる、折りたたみ式の領域を作ります。/);
  assert.match(r2.lines[1].sub, /「予約は必要ですか？」という折りたたみの見出し/);
  assert.match(r2.lines[2].sub, /^「予約なしでも利用できます。」という段落を作ります。/);
  assert.match(r2.lines[3].sub, /予約は必要ですか？.*の終わりです。/);
});

const LP = [
  '<!DOCTYPE html>',                                                   // 1
  '<html lang="ja">',                                                  // 2
  '<head>',                                                            // 3
  '  <meta charset="UTF-8">',                                          // 4
  '  <meta name="viewport" content="width=device-width, initial-scale=1">', // 5
  '  <title>カフェ体験</title>',                                        // 6
  '  <link rel="stylesheet" href="style.css">',                        // 7
  '</head>',                                                           // 8
  '<body>',                                                            // 9
  '  <!-- ヘッダー -->',                                                // 10
  '  <header class="site-header">',                                    // 11
  '    <a class="logo" href="/">Cafe</a>',                             // 12
  '    <nav class="desktop-nav" aria-label="ページ内メニュー">',         // 13
  '      <a href="#how">体験の流れ</a>',                                // 14
  '      <a href="#access">アクセス</a>',                               // 15
  '    </nav>',                                                        // 16
  '    <a class="btn"',                                                // 17
  '       href="#reserve"',                                            // 18
  '       data-track="header-cta">予約する</a>',                        // 19
  '  </header>',                                                       // 20
  '  <main>',                                                          // 21
  '    <section id="how">',                                            // 22
  '      <h2>体験の流れ</h2>',                                          // 23
  '      <img src="img/flow.png" alt="体験の流れの図">',                 // 24
  '      <br>',                                                        // 25
  '    </section>',                                                    // 26
  '    <section id="access">',                                         // 27
  '      <h2>アクセス</h2>',                                            // 28
  '      <iframe src="https://maps.example.com/embed" title="地図"></iframe>', // 29
  '    </section>',                                                    // 30
  '    <section id="reserve">',                                        // 31
  '      <h2>ご予約</h2>',                                              // 32
  '      <p>お電話でどうぞ。</p>',                                       // 33
  '    </section>',                                                    // 34
  '  </main>',                                                         // 35
  '',                                                                  // 36
  '  <footer>',                                                        // 37
  '    <a href="https://sns.example.com/cafe" target="_blank" rel="noopener">SNS</a>', // 38
  '    <p><small>&copy; 2026 Cafe</small></p>',                        // 39
  '  </footer>',                                                       // 40
  '  <script src="app.js"></script>',                                  // 41
  '</body>',                                                           // 42
  '</html>',                                                           // 43
].join('\n');

test('実際の LP 風: 行対応・複数行タグ・コメント・空要素・確度', async () => {
  const r = await html(LP);
  aligned(r, LP);
  const L = (n) => r.lines[n - 1];
  assert.ok(!r.lines.some((l) => l.kind === 'other'), '説明未対応の行がある');
  assert.equal(r.stats.unknown, 0);
  assert.ok(r.stats.confirmed >= 20);
  assert.match(L(1).sub, /HTML/);
  assert.match(L(2).sub, /日本語/);
  assert.match(L(5).sub, /画面幅/);
  assert.match(L(6).sub, /題名を「カフェ体験」に/);
  assert.match(L(7).sub, /CSS ファイル/);
  assert.equal(L(10).kind, 'comment');
  assert.equal(L(36).kind, 'blank');
  // 複数行にまたがる開始タグ
  assert.match(L(17).sub, /「予約する」というリンクを作り、IDがreserveの場所を移動先に指定します。（移動先は L31）/);
  assert.equal(L(18).kind, 'cont');
  assert.match(L(18).sub, /L17/);
  assert.match(L(19).sub, /独自データ「track」/);
  // 参照関係: 移動先の id の行に、参照元の行が出る
  assert.match(L(22).sub, /L14 のリンクがこの ID を移動先に指定/);
  assert.ok(L(14).jump.some((j) => j.line === 22));
  assert.match(L(24).sub, /体験の流れの図/);
  assert.match(L(25).sub, /改行/);
  assert.match(L(29).sub, /外部サイト（maps\.example\.com）/);
  assert.match(L(38).sub, /外部サイト（sns\.example\.com）/);
  assert.match(L(38).sub, /新しいタブ/);
  assert.match(L(39).sub, /© 2026 Cafe/);
  assert.match(L(41).sub, /実行もしません/);
  // 終了タグは開始タグの役割を引き継ぐ
  assert.match(L(16).sub, /^ページ内メニューの終わりです。/);
  assert.match(L(20).sub, /^ヘッダーの終わりです。/);
  assert.match(L(35).sub, /^メインコンテンツの終わりです。/);
  assert.match(L(26).sub, /体験の流れ/);
  assert.equal(L(26).conf, 'guess');
  // 存在するリンク先には指摘を出さない
  assert.ok(!r.overview.html.issues.some((x) => /移動先/.test(x.text)));
});

test('ページ全体の構成要約: 入れ子と該当行', async () => {
  const r = await html(LP);
  const o = r.overview.html.outline;
  const src = LP.split('\n');
  const item = (re) => o.find((x) => re.test(x.label));
  for (const re of [/^ヘッダー$/, /^ロゴ$/, /^ページ内メニュー$/, /^メインコンテンツ$/, /体験の流れ/, /アクセス/, /^フッター$/, /外部サイトへのリンク（1 件）/]) assert.ok(item(re), String(re));
  assert.equal(item(/^ヘッダー$/).depth, 0);
  assert.equal(item(/^ロゴ$/).depth, 1);
  assert.equal(item(/^ロゴ$/).conf, 'guess');
  assert.equal(item(/^ページ内メニュー$/).depth, 1);
  assert.equal(item(/体験の流れ/).depth, 1);
  assert.match(src[item(/^ヘッダー$/).line - 1], /<header/);
  assert.match(src[item(/^メインコンテンツ$/).line - 1], /<main/);
  assert.match(src[item(/^フッター$/).line - 1], /<footer/);
  for (const x of o) assert.ok(x.line >= 1 && x.line <= src.length);
  // 構造ツリーと ID 一覧
  assert.ok(r.overview.html.tree.some((t) => /<nav>/.test(t.label) && t.line === 13));
  assert.deepEqual(r.defs.map((d) => d.name), ['how', 'access', 'reserve']);
  assert.equal(r.overview.html.resources.length, 3);
});

test('問い合わせフォーム: label と入力欄、送信ボタンとフォーム', async () => {
  const src = [
    '<form id="reserve-form" action="/reserve" method="post">',
    '  <label for="name">お名前</label>',
    '  <input type="text" id="name" name="name" placeholder="山田 太郎" required>',
    '  <label>メール <input type="email" name="email" disabled></label>',
    '  <label for="nothing">宛先なし</label>',
    '  <button type="submit">予約する</button>',
    '</form>',
    '<button type="button">開く</button>',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(1).sub, /フォームを作ります/);
  assert.match(L(1).sub, /POST/);
  assert.match(L(1).sub, /送信ボタンは L6/);
  assert.match(L(2).sub, /「お名前」という入力欄の見出し（ラベル）を作り、id「name」の入力欄（L3）に結び付けます。/);
  assert.match(L(3).sub, /1 行の文字入力欄を作ります。/);
  assert.match(L(3).sub, /L2 のラベル「お名前」/);
  assert.match(L(3).sub, /入力例として「山田 太郎」/);
  assert.match(L(3).sub, /入力必須/);
  assert.match(L(3).sub, /送信時の項目名は「name」/);
  assert.match(L(4).sub, /中にある入力欄（L4）/);
  assert.match(L(4).sub, /メールアドレスの入力欄/);
  assert.match(L(4).sub, /無効/);
  assert.match(L(5).sub, /見つかりません/);
  // 有効な送信ボタンでも、送信は「試みる」（入力チェックや JavaScript で止まり得る）
  assert.match(L(6).sub, /「予約する」という送信ボタンを作ります。押すと L1 のフォームの送信を試みます/);
  assert.ok(L(6).jump.some((j) => j.line === 1));
  assert.match(L(7).sub, /^予約フォームの終わりです。/);
  assert.equal(L(7).conf, 'guess');
  assert.match(L(8).sub, /JavaScript で決まる/);
  assert.ok(r.overview.html.issues.some((x) => /for="nothing"/.test(x.text)));
});

test('商品一覧・複雑な入れ子: 終了タグの役割の引き継ぎ（推測と確定の区別）', async () => {
  const src = [
    '<header>',
    '  <nav>',
    '    <a href="list.html">一覧</a>',
    '  </nav>',
    '</header>',
    '<div>',
    '  <p>a</p>',
    '</div>',
    '<ul class="product-list">',
    '  <li class="product-card">',
    '    <img src="a.png">',
    '    <span>りんご</span>',
    '  </li>',
    '</ul>',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(2).sub, /ほかのページやページ内の場所へ移動するためのメニュー/);
  assert.match(L(4).sub, /^ヘッダー内のメニューの終わりです。/);
  assert.equal(L(4).conf, 'confirmed');
  assert.match(L(5).sub, /^ヘッダーの終わりです。/);
  // 役割が特定できない div は推測せず、開始行だけを述べる
  assert.equal(L(8).sub, 'L6 から始まったグループの終わりです。');
  assert.equal(L(8).conf, 'confirmed');
  // クラス名からの役割名は「推」
  assert.match(L(13).sub, /^商品カードの終わりです。/);
  assert.equal(L(13).conf, 'guess');
  assert.match(L(14).sub, /^商品一覧一覧の終わりです。|^商品一覧の終わりです。/);
  assert.equal(L(14).conf, 'guess');
  assert.match(L(11).sub, /alt）がありません/);
  assert.ok(r.overview.html.issues.some((x) => /alt/.test(x.text) && x.line === 11));
  assert.match(L(12).sub, /「りんご」という/);
});

test('FAQ ページ: 折りたたみが構成要約に並ぶ', async () => {
  const src = [
    '<main>',
    '<section class="faq">',
    '<h2>よくある質問</h2>',
    '<details><summary>駐車場はありますか？</summary><p>あります。</p></details>',
    '<details open><summary>営業時間</summary><p>10時から。</p></details>',
    '</section>',
    '</main>',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  assert.match(r.lines[3].sub, /回答を開いたり閉じたり/);
  assert.match(r.lines[4].sub, /中身を開いたり閉じたり/);
  assert.match(r.lines[4].sub, /最初から開いた状態/);
  const o = r.overview.html.outline;
  assert.ok(o.some((x) => /よくある質問/.test(x.label)));
  assert.equal(o.filter((x) => /^折りたたみ/.test(x.label)).length, 2);
  assert.ok(o.some((x) => /駐車場はありますか？/.test(x.label) && x.line === 4));
});

test('1 行に圧縮された HTML: 1 行のまま構成と参照関係を読み取る', async () => {
  const src = '<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>T</title></head><body><header><nav><a href="#a">A</a></nav></header><main id="a"><h1>見出し</h1></main></body></html>';
  const r = await html(src);
  assert.equal(r.lines.length, 1);
  assert.equal(r.lines[0].text, src);
  assert.equal(r.lines[0].kind, 'stmt');
  assert.match(r.lines[0].sub, /ほかに 3 個の部品/);
  const o = r.overview.html.outline;
  assert.ok(o.some((x) => x.label === 'ヘッダー'));
  assert.ok(o.some((x) => x.label === 'ヘッダー内のページ内メニュー' && x.depth === 1));
  assert.ok(o.some((x) => x.label === 'メインコンテンツ'));
  assert.ok(o.some((x) => /h1 見出し「見出し」/.test(x.label)));
  assert.equal(r.overview.html.issues.length, 0);
  assert.equal(r.overview.html.tree.length, 10);
  assert.equal(r.overview.html.counts.elements, 10);
});

test('閉じタグが不足した HTML: 省略可能なものは指摘せず、閉じ忘れだけ指摘する', async () => {
  const src = [
    '<div class="card">',
    '  <p>一つ目',
    '  <p>二つ目',
    '  <span>閉じ忘れ',
    '</div>',
    '<ul><li>A<li>B</ul>',
    '</section>',
    '<p>最後',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  const issues = r.overview.html.issues;
  const unclosed = issues.filter((x) => /閉じタグ <\/\w+> が見つかりません/.test(x.text));
  assert.equal(unclosed.length, 1);
  assert.match(unclosed[0].text, /<span>/);
  assert.equal(unclosed[0].line, 4);
  assert.match(unclosed[0].text, /L5/);
  assert.ok(issues.some((x) => x.line === 7 && /対応する開始タグ/.test(x.text)));
  assert.match(r.lines[6].sub, /対応する開始タグが見つかりません/);
  assert.match(r.lines[4].sub, /カードの終わりです。/);
  // 木の形: p は次の p で暗黙に閉じ、li も同様
  const doc = parseHtml(src);
  const div = doc.root.children.find((c) => c.tag === 'div');
  assert.deepEqual(div.children.filter((c) => c.tag).map((c) => c.tag), ['p', 'p']);
  const ul = doc.root.children.find((c) => c.tag === 'ul');
  assert.deepEqual(ul.children.filter((c) => c.tag).map((c) => c.tag), ['li', 'li']);
});

test('存在しないリンク先と重複 ID を検出する', async () => {
  const src = [
    '<div id="a"></div>',
    '<p id="a">x</p>',
    '<a href="#zzz">z</a>',
    '<a href="#a">a</a>',
    '<a href="#top">上へ</a>',
    '<button aria-controls="menu">開く</button>',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  const issues = r.overview.html.issues;
  assert.ok(issues.some((x) => /重複/.test(x.text) && /L1、L2/.test(x.text)));
  assert.ok(issues.some((x) => x.line === 3 && /#zzz/.test(x.text)));
  assert.ok(!issues.some((x) => x.line === 4));
  assert.ok(!issues.some((x) => x.line === 5));
  assert.ok(issues.some((x) => x.line === 6 && /aria-controls="menu"/.test(x.text)));
  assert.match(r.lines[2].sub, /id="zzz" の要素はこのファイル内に見つかりません/);
  assert.equal(r.lines[2].conf, 'confirmed');
  assert.match(r.lines[1].sub, /重複/);
  assert.match(r.lines[3].sub, /移動先は L1/);
  assert.ok(r.warnings.some((w) => /指摘/.test(w)));
});

test('HTML・CSS・JS の横断解析（ZIP 読込時に渡されるファイル群）', async () => {
  const files = new Map([
    ['site/css/style.css', '.hero { color: red; }\n@media (max-width: 600px) {\n  .hero .title { font-size: 12px; }\n}\n#menu-btn { }\n'],
    ['site/js/app.js', "const btn = document.getElementById('menu-btn');\nbtn.addEventListener('click', () => {});\n"],
  ]);
  const src = [
    '<link rel="stylesheet" href="css/style.css">',
    '<link rel="stylesheet" href="css/missing.css">',
    '<div class="hero"><h1 class="title">T</h1></div>',
    '<button id="menu-btn" type="button">メニュー</button>',
    '<script src="js/app.js"></script>',
    '<img src="img/photo.png" alt="">',
  ].join('\n');
  const r = await analyzeText({ path: 'site/index.html', text: src, projectFiles: files });
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  const h = r.overview.html;
  assert.match(L(1).sub, /ZIP 内にあります/);
  assert.match(L(2).sub, /見つかりません/);
  assert.ok(h.issues.some((x) => x.line === 2 && /missing\.css/.test(x.text)));
  // 画像は ZIP 読込の対象外なので、見つからないとは言わない
  assert.doesNotMatch(L(6).sub, /見つかりません/);
  assert.ok(h.resources.some((x) => x.file === 'site/css/style.css'));
  assert.ok(h.resources.some((x) => x.file === 'site/js/app.js'));
  // CSS の候補は推測として分けて示す。@media の条件も示す。
  assert.match(L(3).sub, /適用される CSS の候補: site\/css\/style\.css L1「\.hero」/);
  assert.match(L(3).sub, /L3「\.hero \.title」（@media \(max-width: 600px\) の条件つき）/);
  assert.match(L(3).sub, /レスポンシブ/);
  assert.equal(L(3).conf, 'confirmed');
  assert.ok(L(3).parts.some((p) => p.conf === 'guess' && /CSS の候補/.test(p.text)));
  assert.ok(L(3).jump.some((j) => j.file === 'site/css/style.css' && j.line === 1));
  // JS の要素取得とイベント登録は候補（推測）
  assert.match(L(4).sub, /site\/js\/app\.js L2（click＝クリック/);
  assert.match(L(4).sub, /断定しません/);
  assert.ok(L(4).jump.some((j) => j.file === 'site/js/app.js' && j.line === 2));
  assert.ok(L(4).jump.some((j) => j.file === 'site/css/style.css' && j.line === 5));
  // ZIP なしでは横断の候補を出さない
  const alone = await html(src);
  assert.doesNotMatch(alone.lines[2].sub, /CSS の候補/);
  assert.doesNotMatch(alone.lines[1].sub, /見つかりません/);
});

test('インラインの style / script も候補の走査対象（実行はしない）', async () => {
  const src = [
    '<style>',
    '.box { color: red; }',
    '</style>',
    '<div class="box" id="b">x</div>',
    '<script>',
    "document.querySelector('#b').addEventListener('click', run);",
    'globalThis.__pwned_inline = 1;',
    '</script>',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  assert.equal(r.lines[1].kind, 'cont');
  assert.match(r.lines[1].sub, /CSS/);
  assert.equal(r.lines[5].kind, 'cont');
  assert.match(r.lines[3].sub, /このファイル L2「\.box」/);
  assert.match(r.lines[3].sub, /このファイル L6（click/);
  assert.equal(globalThis.__pwned_inline, undefined);
});

test('悪意のあるスクリプトを含む HTML: 文字として読むだけで、実行も例外もない', async () => {
  const src = [
    '<img src=x onerror=alert(1)>',
    '<script>globalThis.__pwned7 = 1</script>',
    '<a href="javascript:globalThis.__pwned7=2">x</a>',
    '<iframe src="//evil.example/x"></iframe>',
    '<svg onload=alert(1)><script>globalThis.__pwned7=3</script><circle r="1"/></svg>',
    '<div title="</div><script>globalThis.__pwned7=4</script>">y</div>',
    '<!-- 閉じないコメント <script>globalThis.__pwned7=5</script>',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  assert.equal(globalThis.__pwned7, undefined);
  assert.match(r.lines[0].sub, /実行しません/);
  assert.match(r.lines[1].sub, /実行しません/);
  assert.match(r.lines[2].sub, /JavaScript の実行（このアプリは実行しません）/);
  assert.match(r.lines[3].sub, /外部サイト（evil\.example）/);
  assert.match(r.lines[3].sub, /読み込みません/);
  assert.match(r.lines[4].sub, /SVG/);
  // 引用符の中の「タグのような文字」は属性値として扱う
  assert.match(r.lines[5].sub, /補足説明/);
  assert.equal(r.lines[6].kind, 'comment');
  // 壊れた入力・極端な入力でも例外を出さず、行数を保つ
  for (const bad of ['<', '<<<<>>>>', '<div', '<a href="x', '</', '<p></p></p></div>', '<script>', '<!--', '<x y=', '&#99999999;<b>&bogus;</b>', '<div>'.repeat(600) + 'x' + '</div>'.repeat(600)]) {
    const b = await html(bad);
    assert.equal(b.lines.length, 1, bad.slice(0, 20));
    assert.equal(b.lines[0].text, bad);
  }
});

test('確度: 推測を確定に混ぜない。未知の要素は不明にする', async () => {
  const src = [
    '<div class="hero">',
    '</div>',
    '<x-gallery></x-gallery>',
    '<blink>z</blink>',
    '<div foo="1">w</div>',
    '<canvas id="c"></canvas>',
    '<meta name="zzz-unknown" content="1">',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  // 主文（要素の意味）は仕様から確定。役割名はクラス名からの推測として別に示す。
  assert.equal(L(1).conf, 'confirmed');
  const mainPart = L(1).parts.find((p) => p.conf === 'confirmed');
  assert.doesNotMatch(mainPart.text, /メインビジュアル/);
  assert.ok(L(1).parts.some((p) => p.conf === 'guess' && /メインビジュアル/.test(p.text)));
  // 役割名が推測の終了タグ行は「推」
  assert.equal(L(2).conf, 'guess');
  assert.match(L(2).sub, /^メインビジュアルの終わりです。/);
  // カスタム要素・標準にない要素・未収録の meta は「不」
  assert.equal(L(3).conf, 'unknown');
  assert.match(L(3).sub, /カスタム要素/);
  assert.equal(L(4).conf, 'unknown');
  assert.equal(L(7).conf, 'unknown');
  // 未収録の属性は主文の確度を下げず、【不明】として分けて示す
  assert.equal(L(5).conf, 'confirmed');
  assert.match(L(5).sub, /【不明】属性 foo/);
  assert.ok(L(5).parts.some((p) => p.conf === 'unknown'));
  // 実行時に決まる内容は断定しない
  assert.equal(L(6).conf, 'confirmed');
  assert.match(L(6).sub, /スクリプト次第/);
});

test('既存言語の回帰: analyze.js の変更後も SQL / CSS は簡易解析のまま', async () => {
  const s = await analyzeText({ text: 'SELECT * FROM t;', langOverride: 'sql' });
  assert.equal(s.lang, 'sql');
  assert.equal(s.lines[0].conf, 'guess');
  assert.ok(!s.overview.html);
  const c = await analyzeText({ path: 'a.css', text: '.a {\n  color: red;\n}' });
  assert.equal(c.lang, 'css');
  assert.equal(c.lines.length, 3);
  assert.ok(c.lines.every((l) => l.conf !== 'confirmed'));
  assert.ok(c.warnings.some((w) => /簡易解析/.test(w)));
  assert.ok(!c.overview.html);
});

// ---- v8 回帰: 合成ホールドアウトで見つかった「誤った断定」を出さない ----

test('v8: 無効な送信ボタンは「押すと送信」と言わない。有効でも送信は条件つき', async () => {
  const r = await html('<form id="f"><button disabled>Go</button></form>');
  const s = r.lines[0].sub;
  assert.doesNotMatch(s, /押すと L1 のフォーム/);
  assert.match(s, /disabled 属性で無効/);
  assert.match(s, /無効なあいだは送信に使えません/);
  assert.match(s, /送信ボタン（L1）はありますが、disabled で無効/);
  assert.equal(r.lines[0].conf, 'confirmed');
  const e = await html('<form><button>Go</button></form>');
  assert.match(e.lines[0].sub, /送信を試みます/);
  assert.match(e.lines[0].sub, /入力チェック/);
  assert.doesNotMatch(e.lines[0].sub, /フォームを送信します/);
  // disabled の fieldset の中の部品も無効（最初の legend の中は除く）
  const src = [
    '<form>',
    '<fieldset disabled>',
    '<legend><button>A</button></legend>',
    '<button>B</button>',
    '<input type="submit" value="C">',
    '</fieldset>',
    '</form>',
  ].join('\n');
  const f = await html(src);
  aligned(f, src);
  assert.match(f.lines[2].sub, /送信を試みます/);
  assert.match(f.lines[3].sub, /L2 の fieldset が disabled/);
  assert.doesNotMatch(f.lines[3].sub, /送信を試みます/);
  assert.match(f.lines[4].sub, /L2 の fieldset が disabled/);
  assert.match(f.lines[0].sub, /送信ボタンは L3/);
});

test('v8: form 属性は form 要素を指すときだけ所属とする', async () => {
  const src = [
    '<div id="not-form"></div>',
    '<button form="not-form">No</button>',
    '<button form="none" type="submit">X</button>',
    '<form id="real"></form>',
    '<button form="real">Yes</button>',
    '<input name="q" form="not-form">',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(2).sub, /form 要素ではない/);
  assert.match(L(2).sub, /どのフォームにも属しません/);
  assert.match(L(2).sub, /押してもフォーム送信は起きません/);
  assert.doesNotMatch(L(2).sub, /属します|送信を試みます|送信ボタンを作ります/);
  assert.ok(!(L(2).jump || []).some((j) => /フォーム/.test(j.label)));
  assert.match(L(3).sub, /見つからない/);
  assert.match(L(3).sub, /どのフォームにも属しません/);
  assert.doesNotMatch(L(3).sub, /属します|送信を試みます/);
  assert.ok(!(L(3).jump || []).some((j) => /フォーム/.test(j.label)));
  assert.match(L(4).sub, /送信ボタンは L5/);
  assert.match(L(5).sub, /L4 のフォームの送信を試みます/);
  assert.ok(L(5).jump.some((j) => j.line === 4));
  assert.match(L(6).sub, /form 要素ではない/);
  const issues = r.overview.html.issues;
  assert.ok(issues.some((x) => x.line === 2 && /form 要素ではない/.test(x.text)));
  assert.ok(issues.some((x) => x.line === 3 && /form="none"/.test(x.text)));
  assert.ok(issues.some((x) => x.line === 6 && /form 要素ではない/.test(x.text)));
  assert.ok(!issues.some((x) => x.line === 5));
});

test('v8: label はラベルを付けられる部品にだけ結び付ける', async () => {
  const src = [
    '<label for="nonfield">Name</label>',
    '<div id="nonfield"></div>',
    '<label for="secret">Hidden</label>',
    '<input id="secret" type="hidden">',
    '<label>内 <input type="hidden" name="t"></label>',
    '<label for="ok">OK</label>',
    '<input id="ok">',
    '<label>ボタン <button type="button">押す</button></label>',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.doesNotMatch(L(1).sub, /結び付けます/);
  assert.match(L(1).sub, /ラベルを付けられる部品ではない/);
  assert.ok(!(L(1).jump || []).length);
  assert.doesNotMatch(L(2).sub, /ラベル/);
  assert.doesNotMatch(L(3).sub, /結び付けます/);
  assert.match(L(3).sub, /type="hidden"/);
  assert.doesNotMatch(L(4).sub, /この部品の説明になります/);
  assert.doesNotMatch(L(5).sub, /の説明になります/);
  assert.match(L(5).sub, /結び付く入力欄はありません/);
  assert.match(L(6).sub, /id「ok」の入力欄（L7）に結び付けます/);
  assert.match(L(7).sub, /L6 のラベル「OK」/);
  assert.match(L(8).sub, /中にある部品（L8）/);
  const issues = r.overview.html.issues;
  assert.ok(issues.some((x) => x.line === 1 && /ラベルは結び付きません/.test(x.text)));
  assert.ok(issues.some((x) => x.line === 3 && /hidden/.test(x.text)));
  assert.ok(!issues.some((x) => x.line === 6));
});

test('v8: 見出しは階層を述べ、文字の大きさを断定しない', async () => {
  const r = await html('<h1>A</h1>\n<h2>B</h2>');
  for (const l of r.lines) {
    assert.doesNotMatch(l.sub, /いちばん大きい|番目の大きさ/);
    assert.match(l.sub, /階層/);
    assert.match(l.sub, /CSS で決まります/);
    assert.equal(l.conf, 'confirmed');
  }
  assert.match(r.lines[0].sub, /「A」という見出し（h1。6 段階のうちいちばん上の階層/);
  assert.match(r.lines[1].sub, /上から 2 番目の階層/);
});

test('v8: title は文脈で意味が違う（文書・SVG・template・2 つ目）', async () => {
  const src = [
    '<title>Doc</title>',
    '<svg><title>図の題</title><circle r="1"/></svg>',
    '<template><title>T</title></template>',
    '<title>二つ目</title>',
    '<svg><foreignObject><p>本文</p></foreignObject></svg>',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(1).sub, /ページの題名を「Doc」に/);
  assert.doesNotMatch(L(2).sub, /ページの題名を「|検索結果/);
  assert.match(L(2).sub, /「図の題」/);
  assert.match(L(2).sub, /ページの題名（ブラウザのタブに出る題名）ではありません/);
  assert.doesNotMatch(L(3).sub, /ページの題名を「T」/);
  assert.match(L(3).sub, /このままではページの題名になりません/);
  assert.match(L(4).sub, /最初の title（L1）/);
  assert.doesNotMatch(L(4).sub, /ページの題名を「二つ目」/);
  // foreignObject の中は HTML として読む
  assert.match(L(5).sub, /「本文」という段落を作ります/);
  for (const n of [1, 2, 3, 4]) assert.equal(L(n).conf, 'confirmed');
});

test('v8: base があるときは、文字の一致と実際の宛先を分ける', async () => {
  const src = [
    '<base href="https://example.invalid/">',
    '<a href="#target">Go</a>',
    '<div id="target"></div>',
    '<a href="page.html">P</a>',
    '<a href="#none">N</a>',
    '<nav><a href="#target">M</a></nav>',
  ].join('\n');
  const r = await html(src);
  aligned(r, src);
  const L = (n) => r.lines[n - 1];
  assert.match(L(1).sub, /基準 URL を「https:\/\/example\.invalid\/」に指定/);
  assert.doesNotMatch(L(2).sub, /IDがtargetの場所を移動先に指定します|（移動先は L3）/);
  assert.match(L(2).sub, /同じ id の要素はこのファイルの L3 にあります/);
  assert.match(L(2).sub, /<base>/);
  assert.match(L(2).sub, /【不明】.*このファイルだけでは分かりません/);
  assert.equal(L(2).conf, 'confirmed');
  assert.ok(L(2).parts.some((p) => p.conf === 'unknown'));
  assert.ok(L(2).jump.some((j) => j.line === 3 && /文字の上での一致/.test(j.label)));
  assert.match(L(3).sub, /実際にここへ移動するとは限りません/);
  assert.doesNotMatch(L(4).sub, /同じサイト内の「/);
  assert.match(L(4).sub, /同じサイト内とは限りません/);
  assert.match(L(5).sub, /同じ id の要素はこのファイル内にありません/);
  assert.doesNotMatch(L(6).sub, /ページ内を移動するためのメニュー/);
  const miss = r.overview.html.issues.find((x) => x.line === 5);
  assert.ok(miss && miss.conf === 'unknown' && /判断できません/.test(miss.text));
  assert.ok(r.warnings.some((w) => /<base>/.test(w)));
  // base があるときは ZIP 内の同名ファイルを「リンク先」と断定しない
  const z = await analyzeText({ path: 'index.html', text: src, projectFiles: new Map([['page.html', '<p>x</p>']]) });
  assert.doesNotMatch(z.lines[3].sub, /ZIP 内にあります/);
  assert.ok(!(z.lines[3].jump || []).some((j) => j.file));
  // base がなければ従来どおりページ内リンクとして確定
  const plain = await html('<a href="#target">Go</a>\n<div id="target"></div>');
  assert.match(plain.lines[0].sub, /IDがtargetの場所を移動先に指定します。（移動先は L2）/);
  assert.ok(!plain.lines[0].parts.some((p) => p.conf === 'unknown'));
});

test('v8: フォームの送信方法は本文・URL の違いを述べ、秘匿を保証しない', async () => {
  const p = await html('<form method="post" action="/send?x=1"><input name="a"><button>送信</button></form>');
  const s = p.lines[0].sub;
  assert.doesNotMatch(s, /内容を URL に出さない方式/);
  assert.match(s, /リクエストの本文/);
  assert.match(s, /暗号化や秘密の保証ではありません/);
  assert.match(s, /action の URL 自体に書かれた部分は URL に残ります/);
  assert.match(s, /入力チェックの結果や JavaScript の処理にも左右されます/);
  const g = await html('<form><input name="a"></form>');
  assert.match(g.lines[0].sub, /既定の GET/);
  assert.match(g.lines[0].sub, /URL の後ろに付けて/);
  assert.match(g.lines[0].sub, /送信ボタンは見当たりません/);
  const bad = await html('<form method="put"></form>');
  assert.match(bad.lines[0].sub, /有効な値ではないため、既定の GET/);
});

test('v8: 効果のない属性・重複 ID・無効な type を断定しない', async () => {
  const a = await html('<a disabled href="x.html">L</a>\n<div required>d</div>');
  assert.match(a.lines[0].sub, /disabled 属性は <a> では HTML 標準の効果を持ちません/);
  assert.doesNotMatch(a.lines[0].sub, /操作できない状態/);
  assert.match(a.lines[1].sub, /required 属性は <div> では HTML 標準の効果を持ちません/);
  assert.doesNotMatch(a.lines[1].sub, /入力必須の指定/);
  // 重複 ID: ラベルは最初の要素にだけ結び付く
  const d = await html('<input id="d">\n<input id="d">\n<label for="d">D</label>');
  assert.match(d.lines[2].sub, /（L1）に結び付けます/);
  assert.match(d.lines[0].sub, /L3 のラベル/);
  assert.doesNotMatch(d.lines[1].sub, /L3 のラベル/);
  assert.match(d.lines[1].sub, /最初の L1 の方/);
  assert.ok(d.overview.html.issues.some((x) => /重複/.test(x.text) && /L1/.test(x.text)));
  // button の無効な type は、仕様どおり送信ボタンとして扱う
  const t = await html('<form><button type="foo">X</button></form>');
  assert.match(t.lines[0].sub, /有効な値ではない/);
  assert.match(t.lines[0].sub, /送信を試みます/);
  assert.match(t.lines[0].sub, /送信ボタンは L1/);
});
