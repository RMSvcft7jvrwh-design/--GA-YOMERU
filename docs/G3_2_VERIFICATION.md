# G3-2 ZIP・識別子・ローカル索引・辞書試作 / 2026-12-22

## 実装と出所
- Tsumugi実装: ZIP32の中央・ローカルヘッダ照合、名・型・重複範囲・容量・CRC検査、Deflateは圧縮データを1KiBずつWorker内で展開し、実際の展開長を検査。圧縮2MiB・展開4MiB・各1MiB・64件・20,000行・5秒で制限。fflate 0.8.2 (MIT) を同梱。ZIP64・暗号化・分割ZIP、特殊ファイル・CP437名等を対象外とした。ユーザー提供パスに対するファイル書込はなし。
- Tsumugi実装: 3言語のASTから定義・呼出・識別子を索引化。上限5,000記録/ファイル・20,000記録/ZIP。ファイル横断同名候補・行ジャンプを提供。実際の束縛・型・動的呼び出しの解決は未実装。候補は未解決と表示。識別子分割と命名候補も推測表示。
- Fable 5.2: 標準API辞書6件を正常生成。回答を保存し、つむぎが適用条件・極値・疎配列・書込失敗の扱いをレビュー/一部修正する。辞書は実際のAPIに解決されている場合の説明のみ。検索結果は同名候補・未解決として出典を表示する。自動外部検索や外部通信なし。
- FableにZIPコードレビューを依頼したが上限まで思考して可視応答なし。レビュー合格の根拠には使わない。原応答も保存した。

## 実際に実行した検証
- ZIP有効2ケース（通常Deflate・Store）と異常17ケース（パストラバーサル、絶対パス、ドライブ、バックスラッシュ、空パス要素、巨大展開宣言、ファイル数、破損、切断、非対応のみ、合計サイズ、CRC、暗号化、シンボリックリンク、実展開超過偽装、ローカル名不一致、行上限）。全合格。
- 索引：JS/Python/Javaの定義・呼出・代入先、異言語同名の除外、コメント・文字列中の偽陽性除外、名前ヒント、不明候補を検査し合格。
- 辞書：6件、出典と適用条件、整数最小値、未知APIは検索結果0。合格。
- Chromium 390×844: オフラインZIP読込→ファイル切替→解析→プロジェクト索引→同名検索→別ファイルジャンプ→API辞書候補検索→消去。悪意のあるZIPを拒否。3言語回帰、横はみ出しなし、外部要求0、JS例外0。実機非検証。
- Nodeエンジン単体/多言語回帰は再実行済み。これは独立監査や全ZIP仕様の正しさを証明するものではない。

## 標準API辞書出典
- Java SE 21: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#clear()
- Java SE 21: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html#abs(int)
- ECMAScript 2023: https://tc39.es/ecma262/2023/multipage/indexed-collections.html#sec-array.prototype.push
- ECMAScript 2023: https://tc39.es/ecma262/2023/multipage/indexed-collections.html#sec-array.prototype.map
- Python 3.12: https://docs.python.org/3.12/library/functions.html#len
- Python 3.12: https://docs.python.org/3.12/tutorial/datastructures.html#more-on-lists

## API実測
- ZIPレビュー 3313入力/2400出力、$0.122504、max_tokens・空（失敗）。
- API辞書 214入力/1417出力、$0.058392、end_turn・6件。
- 累計 $1.456176、予算48ドル内残 $46.543824。Console $47.40、支払方法なし 13:34 JST、成果と台帳照合済み。追加課金・公開なし。

## 次
- 言語範囲（TypeScript/HTML/CSS/SQL候補）の段階追加、実際に解決可能な参照の限定的な検証（JSの明示的な相対importなど）、検証用データ分離と説明精度計測、ZIP独立監査、ビルド成果物保存。実機iPhone G4は環境がなければ未検証と明記。mainへのマージ禁止。
