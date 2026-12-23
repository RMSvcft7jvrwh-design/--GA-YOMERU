# 第三者ライブラリとライセンス

ビルド時に `node_modules` から公式配布物をコピーして `dist/vendor/` に同梱します。
各パッケージに含まれるライセンス本文は、ビルド時に `dist/licenses/` へコピーされます。

| パッケージ | 版 | 用途 | ライセンス | 同梱物 |
|---|---|---|---|---|
| web-tree-sitter | 0.27.3 | WASM 構文解析ランタイム | MIT | ESM の JS 本体と WASM |
| tree-sitter-java | 0.23.5 | Java 文法 | MIT | tree-sitter-java.wasm |
| tree-sitter-javascript | 0.25.0 | JavaScript 文法 | MIT | tree-sitter-javascript.wasm |
| tree-sitter-python | 0.25.0 | Python 文法 | MIT | tree-sitter-python.wasm |
| fflate | 0.8.2 | ZIP の DEFLATE 展開（Inflate のみ使用） | MIT | esm/browser.js |

- ライセンス種別は各パッケージの package.json の `license` 欄に基づく記載です。再配布前に `dist/licenses/` の本文を確認してください。
- フォントは同梱していません（端末のシステムフォントのみ使用）。
- API 辞書・識別子辞書・説明規則は本プロジェクトで独自に記述した要約であり、公式ドキュメントの文章を転載していません。
