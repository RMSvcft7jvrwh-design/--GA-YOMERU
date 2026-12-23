// Fable 5.2 generated 6 entries; Tsumugi reviewed, corrected edge cases and linked official specifications.
const entries=[
  {
    "language": "java",
    "key": "java.util.List.clear",
    "meaning": "リストからすべての要素を削除する(オプションの操作)。呼び出しが正常に戻った後、リストは空になる。戻り値はない(void)。",
    "condition": "レシーバが java.util.List として解決される場合のみ適用。clear 操作をサポートしない実装(変更不可能なリストなど)では UnsupportedOperationException をスローする。",
    "version": "Java 21",
    "source": "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#clear()"
  },
  {
    "language": "java",
    "key": "java.lang.Math.abs(int)",
    "meaning": "int の絶対値を返す。ただし Integer.MIN_VALUE の絶対値は int に収まらず同じ負の値が返る。",
    "condition": "引数が int のオーバーロードとして解決される場合のみ適用(long/float/double 版は別エントリ)。引数が Integer.MIN_VALUE の場合、結果は同じ Integer.MIN_VALUE(負の値)となる。static メソッド。",
    "version": "Java 21",
    "source": "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html#abs(int)"
  },
  {
    "language": "javascript",
    "key": "Array.prototype.push",
    "meaning": "引数として渡された0個以上の値を、渡された順に配列の末尾へ追加し、追加後の新しい length を返す。元のオブジェクトを直接変更する。",
    "condition": "組み込み Array.prototype.push の呼び出しに限る。配列以外のオブジェクトにも適用できるが、プロパティ書き込みが成功することが必要。上限超過等で例外となる場合がある。",
    "version": "ES2023",
    "source": "https://tc39.es/ecma262/2023/multipage/indexed-collections.html#sec-array.prototype.push"
  },
  {
    "language": "javascript",
    "key": "Array.prototype.map",
    "meaning": "走査範囲内で存在する要素に対し、順番にコールバックを呼び、その戻り値を使った新しい結果配列を作る。",
    "condition": "組み込み Array.prototype.map の呼び出しに限る。空きスロットは飛ばす。既定仕様では元の配列を直接変更する操作ではないが、コールバックやアクセサ等に副作用があり得る。",
    "version": "ES2023",
    "source": "https://tc39.es/ecma262/2023/multipage/indexed-collections.html#sec-array.prototype.map"
  },
  {
    "language": "python",
    "key": "builtins.len",
    "meaning": "オブジェクトの長さ(要素数)を整数で返す。引数はシーケンス(文字列、bytes、タプル、リスト、range など)またはコレクション(辞書、集合、frozenset など)。",
    "condition": "名前 len が組み込み関数 builtins.len に解決される場合のみ適用(再定義・シャドーイングされていないこと)。長さをサポートしないオブジェクトに対しては TypeError を送出する。CPython 実装では、長さが sys.maxsize を超える場合(例: range(2 ** 100))に OverflowError を送出する。",
    "version": "Python 3.12",
    "source": "https://docs.python.org/3.12/library/functions.html#len"
  },
  {
    "language": "python",
    "key": "list.append",
    "meaning": "リストの末尾に要素を1つ追加する。リストをインプレースで変更し、戻り値は None。a[len(a):] = [x] と同等。",
    "condition": "レシーバが組み込みの list として解決される場合のみ適用(サブクラスでオーバーライドされている場合や、同名メソッドを持つ他の型は対象外)。引数はちょうど1つで、イテラブルを渡しても展開されず、そのオブジェクト自体が1要素として追加される。",
    "version": "Python 3.12",
    "source": "https://docs.python.org/3.12/tutorial/datastructures.html#more-on-lists"
  }
];
export const API_ENTRIES=Object.freeze(entries.map(Object.freeze));
export function searchApi(query){const q=String(query??'').trim().toLowerCase();return q&&q.length<=128?API_ENTRIES.filter(e=>e.key.toLowerCase().includes(q)):[];}
