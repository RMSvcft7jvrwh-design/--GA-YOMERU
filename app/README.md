# コードが読める君 / G3-1 多言語試作

開発用ブランチ上の試作。公開版ではありません。

```sh
npm ci --ignore-scripts --no-audit --no-fund
node build.mjs
node tests/engine.mjs
node tests/multilingual.mjs
python3 -m http.server 8080 --directory dist
```

PCのブラウザで http://localhost:8080/ を開きます。サービスワーカーの初回キャッシュにはローカルHTTPサーバーまたはHTTPSが必要です。iPhone実機での動作・ホーム画面追加は未検証です。

- Java / JavaScript / Python の貼り付けまたはUTF-8単一ファイル、1MB・20,000行上限。
- 拡張子・構文パターンによる言語候補と手動訂正。TypeScript、SQL、HTML、CSSは候補の識別までで解析未対応。
- Tree-sitter WASMのASTから構文規則による行別字幕、構造・定義候補を表示します。JS/Python は関数呼び出し候補も一覧に出ますが、解決済みリンクではありません。
- 知らないメソッドの動作は不明と表示し、原文を実行しません。
- 外部通信・CDN・API呼び出し・入力の永続保存なし。オフライン時もキャッシュ済みアプリで解析。
- 説明の品質監査、ZIP、定義参照の解決、辞書検索、iOS Safariは未完成。

ブラウザテスト: Python Playwrightと互換性のある Chromium が必要です。環境変数 CHROMIUM_PATH で実行ファイルを指定して `python3 tests/browser.py`。
