# v2 完了ノート（v1 の続き）

v1 は `src/core/identifiers.js` の途中で打ち切られました。v2 では同ファイルを先頭から再出力し、未出力だった残りのソースとテストをすべて追加しました。v1 の完成済み 14 ファイルは変更していません。

**作成時点でビルド・テスト・実機確認は一切実行していません。** 下記はすべて未検証です。

## v2 で追加・再出力したファイル

- `src/core/identifiers.js`（全文再出力）、`dict-api.js`、`explain.js`、`lang-java.js`、`lang-javascript.js`、`lang-python.js`、`simple.js`、`zip.js`、`project.js`、`analyze.js`
- `src/worker.js`、`src/app.js`
- `tests/helpers.mjs`、`tests/core.test.mjs`、`tests/zip.test.mjs`、`tests/parse.test.mjs`、`tests/static.test.mjs`

## v1 の README に対する訂正（README.md 自体は再出力していません）

- **辞書の規模**: 「Java 約 100、JavaScript 約 100、Python 約 110 項目」と書きましたが、実際はそれより少なめです（各言語おおむね 80〜100 項目）。正確な件数は `apiCount()` で確認できます。
- **言語仕様オブジェクトの形**: `handlers`、`defKinds`、`literalType`、`ctorType` に加え、任意で `resolveType`、`globalType`、`memberType`、`preClass`、`plainKinds` を持ちます。`nestedFunc` という項目はありません。無名関数の本体は共通エンジンが処理します。
- **言語の登録先**: `src/core/analyze.js` の `TREE` です（README の記載どおり）。
- **依存の注入**: `zip.js` は `Inflate` を、`analyze.js` は `getParser` を引数で受け取ります。ブラウザでは `worker.js` が `dist/vendor/` の同梱物を渡し、テストでは `node_modules` の同じパッケージを渡します。
- **ZIP の対象拡張子**: 対応言語の拡張子に加え、`json` `md` `txt` `xml` `yml` `yaml` `properties` を本文表示用に読み込みます。これらは説明なしで表示されます。
- **ZIP 内の過大な展開**: 宣言サイズを超えて展開されるエントリを見つけた場合は、スキップではなく ZIP 全体を拒否します。
- **型未解決時の文言**: 「（型が未解決または辞書未収録のため具体的な動作は不明）」と表示します。
- **オブジェクトリテラルの項目行・メソッドチェーンの継続行**: スコープ情報を使わない後段処理で字幕を付けるため、常に「推測」または「不明」になります。
- **インポートされた Java のクラス名**: ファイル外の型として扱うため、その静的メソッド呼び出しは「不明」になります（java.util など辞書収録の型は除く）。
