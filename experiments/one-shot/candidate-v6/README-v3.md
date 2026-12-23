# v3 完了ノート（v1・v2 の続き）

v2 は `src/app.js` の途中で打ち切られました。v3 では `src/app.js` を先頭から全文再出力し、未出力だったテスト一式を追加しました。v1・v2 の完成済み 26 ファイルは変更していません。

**作成時点でビルド・テスト・実機確認は一切実行していません。** すべて未検証です。

## v3 で出力したファイル

- `src/app.js`（全文）
- `tests/helpers.mjs`、`tests/core.test.mjs`、`tests/zip.test.mjs`、`tests/parse.test.mjs`、`tests/static.test.mjs`

## 補足

- アイコン PNG はソースを持たず、`scripts/build.mjs` がビルド時に `dist/icons/` へ生成します。
- テストの正解データは各テストファイル内にインラインで記述しています（別ファイルのフィクスチャはありません）。ZIP は `tests/helpers.mjs` の `makeZip` がテスト実行時にメモリ上で生成します。
- `tests/parse.test.mjs` は Node 上で `node_modules` の web-tree-sitter と文法 WASM を読み込みます。期待値は実装を机上で追って書いたもので、実行による確認はしていません。失敗した場合はその結果が正です。
- 貼り付け解析に切り替えても、ワーカー内には直前の ZIP が「消去」または取消まで残ります（UI からは参照されません）。
