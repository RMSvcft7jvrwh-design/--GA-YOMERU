# コードが読める君 / G2 Java試作

開発用ブランチ上の試作。公開版ではありません。

```sh
npm ci --ignore-scripts --no-audit --no-fund
node build.mjs
node tests/engine.mjs
python3 -m http.server 8080 --directory dist
```

PCのブラウザで http://localhost:8080/ を開きます。サービスワーカーの初回キャッシュにはローカルHTTPサーバーまたはHTTPSが必要です。iPhone実機での動作・ホーム画面追加は未検証です。

- Javaソース貼り付け／UTF-8単一ファイル、1MB・20,000行上限。
- Tree-sitter WASMのASTから構文規則による行別字幕、構造・定義を表示します。
- 知らないメソッドの動作は不明と表示し、原文を実行しません。
- 外部通信・CDN・API呼び出し・入力の永続保存なし。オフライン時もキャッシュ済みアプリで解析。
- 説明の精度、多言語、ZIP、参照関係解析、辞書、iOS Safariは未完成。

ブラウザテスト: Python Playwrightと互換性のある Chromium が必要です。環境変数 CHROMIUM_PATH で実行ファイルを指定して `python3 tests/browser.py`。
