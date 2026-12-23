# コードが読める君 / G3-2 多言語＋ZIP＋検索試作

開発用ブランチ上の試作。公開版ではありません。

```sh
npm ci --ignore-scripts --no-audit --no-fund
node build.mjs
node tests/engine.mjs
node tests/multilingual.mjs
node tests/zip.mjs
node tests/indexer.mjs
node tests/dictionary.mjs
python3 -m http.server 8080 --directory dist
```

初回キャッシュにはローカルHTTPサーバーまたはHTTPSが必要です。iPhone実機の動作・ホーム画面追加は未検証です。

- Java / JavaScript / Python の貼り付けまたはUTF-8単一ファイル、1MB・20,000行上限。候補判定と手動訂正。TypeScript/SQL/HTML/CSSは識別まで。
- ZIP32のUTF-8名・無圧縮/Deflateの通常ファイル、圧縮2MiB、展開4MiB、各1MiB、最大64エントリー。拡張子候補がないファイルは検証して読み込み対象から除外。対応言語でないファイルは解析未対応。アーカイブは端末メモリ内で検査・展開し、ディスクに書かない。
- ZIP全体の索引を作り、同名定義候補・識別子の出現・呼び出し候補を検索し、該当ファイル・行を開ける。型や言語固有の import 解決は未実装。候補は確定情報ではない。
- 識別子の命名候補、公式資料に根拠を持つ初期API辞書6件のローカル検索。名前だけで動作を確定せず、適用条件と未解決表示を添える。外部ドキュメントへの通信は行わない。
- ランタイム外部通信、CDN、API呼び出し、入力の永続保存なし。オフライン再起動後の新規解析・ZIP・索引作成・検索を検証済み。
- まだ対応言語追加、精度評価、厳密な名前解決、独立セキュリティ監査、iOS Safari実機が残る。

ブラウザテスト: Python Playwrightと互換性のある Chromium が必要。環境変数 CHROMIUM_PATH で実行ファイルを指定して `python3 tests/browser.py`。
