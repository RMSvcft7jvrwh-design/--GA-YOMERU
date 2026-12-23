// 識別子の分割と単語・略語辞書。ここで得られる読みは命名からの「推測」であり、確定情報ではない。
const parse = (s) => new Map(s.split(',').map((x) => { const i = x.indexOf(':'); return [x.slice(0, i), x.slice(i + 1)]; }));

export const WORDS = parse('get:取得する,set:設定する,is:〜かどうか,has:〜を持つか,can:〜できるか,add:追加する,remove:削除する,delete:削除する,create:作成する,make:作る,build:組み立てる,update:更新する,find:探す,search:検索する,load:読み込む,save:保存する,read:読む,write:書く,open:開く,close:閉じる,send:送る,receive:受け取る,parse:解析する,format:整形する,convert:変換する,calculate:計算する,compute:計算する,check:確認する,validate:検証する,handle:処理する,process:処理する,run:実行する,execute:実行する,start:開始する,stop:停止する,reset:リセットする,clear:消去する,show:表示する,hide:隠す,render:描画する,print:出力する,sort:並べ替える,filter:絞り込む,map:対応付け／マップ,merge:結合する,split:分割する,join:連結する,copy:複製する,move:移動する,fetch:取得する,click:クリック,change:変更,select:選択,submit:送信,toggle:切り替える,enable:有効にする,disable:無効にする,count:個数,user:ユーザー,name:名前,list:リスト,array:配列,item:項目,items:項目（複数）,element:要素,index:位置（添字）,total:合計,sum:合計,size:大きさ,length:長さ,max:最大,min:最小,average:平均,value:値,key:キー,data:データ,result:結果,error:エラー,message:メッセージ,text:テキスト,string:文字列,number:数値,file:ファイル,path:パス,url:URL,date:日付,time:時刻,price:価格,amount:数量・金額,order:注文／順序,account:口座・アカウント,balance:残高,email:メール,password:パスワード,input:入力,output:出力,request:リクエスト,response:レスポンス,config:設定,option:オプション,options:オプション（複数）,flag:フラグ,status:状態,state:状態,type:種類・型,mode:モード,first:最初,last:最後,next:次,current:現在の,new:新しい,old:古い,all:すべて,by:〜で,to:〜へ,from:〜から,of:〜の,with:〜付き,and:と,or:または,not:〜でない,on:〜のとき,in:〜の中,for:〜用,main:主処理,test:テスト,handler:処理係,listener:監視係,manager:管理係,service:サービス,controller:制御係,model:モデル,view:表示,page:ページ,button:ボタン,form:フォーム,table:表,line:行,word:単語,char:文字,code:コード,token:トークン,node:ノード,tree:木,parent:親,child:子,children:子（複数）,left:左,right:右,top:上,bottom:下,width:幅,height:高さ,color:色,image:画像,cart:カート,product:商品,customer:顧客,stock:在庫,score:点数,level:レベル,player:プレイヤー,game:ゲーム,timer:タイマー,cache:キャッシュ,queue:待ち行列,stack:スタック,buffer:バッファ,stream:ストリーム,reader:読み取り係,writer:書き込み係,parser:解析器,builder:組み立て係,factory:生成係,helper:補助,default:既定,empty:空,valid:有効,invalid:無効,active:有効中,visible:表示中,done:完了,ready:準備完了,success:成功,fail:失敗,retry:再試行,limit:上限,offset:開始位置,end:終了,begin:開始,source:元,target:対象,origin:原点,title:題名,content:内容,body:本体,header:ヘッダー,footer:フッター,id:識別子,area:面積・領域,radius:半径,age:年齢,tax:税,rate:割合,discount:割引,quantity:数量,callback:後で呼ばれる関数,event:イベント,init:初期化する,initialize:初期化する,append:末尾に追加する,insert:挿入する,push:末尾に追加する,pop:取り出す,contains:含むか,equals:等しいか,compare:比較する,connect:接続する,log:記録する,exit:終了する');

export const ABBR = parse('i:ループカウンタ（慣習）,j:ループカウンタ（慣習）,k:ループカウンタ／キー,n:個数（number）,m:個数／マップ,e:例外（exception）／イベント（event）／要素（element）,err:エラー（error）,ex:例外（exception）,exc:例外（exception）,cnt:個数（count）,idx:位置（index）,len:長さ（length）,num:数（number）,str:文字列（string）,msg:メッセージ（message）,btn:ボタン（button）,img:画像（image）,cfg:設定（config）,conf:設定（config）,ctx:文脈（context）,req:リクエスト（request）,res:レスポンス（response）／結果（result）,resp:レスポンス（response）,db:データベース,tmp:一時的（temporary）,temp:一時的（temporary）／温度（temperature）,val:値（value）,arg:引数（argument）,args:引数（複数）,kwargs:キーワード引数（複数）,param:引数（parameter）,params:引数（複数）,fn:関数（function）,func:関数（function）,cb:コールバック（callback）,obj:オブジェクト（object）,arr:配列（array）,el:要素（element）,elem:要素（element）,attr:属性（attribute）,src:元（source）,dst:先（destination）,dest:先（destination）,dir:ディレクトリ（directory）,fmt:書式（format）,buf:バッファ（buffer）,ptr:ポインタ（pointer）,ref:参照（reference）,prev:前（previous）,cur:現在（current）,curr:現在（current）,init:初期化（initialize）,calc:計算（calculate）,avg:平均（average）,qty:数量（quantity）,pos:位置（position）,sz:大きさ（size）,max:最大（maximum）,min:最小（minimum）,id:識別子（identifier）,util:補助（utility）,utils:補助（utility）,env:環境（environment）,auth:認証（authentication）,admin:管理者（administrator）,info:情報（information）,doc:文書（document）,desc:説明（description）／降順（descending）,asc:昇順（ascending）,col:列（column）,row:行,x:横位置／任意の値,y:縦位置／任意の値,s:文字列（string）の慣習,t:時刻／型の慣習,v:値（value）の慣習,p:ポインタ／パラメータの慣習,sb:StringBuilder の慣習,io:入出力（input/output）,ui:画面（user interface）,api:API,sql:SQL,json:JSON,xml:XML,html:HTML,css:CSS,http:HTTP,uri:URI,uuid:UUID');

// camelCase / PascalCase / snake_case / kebab-case / 数字を境界として分割する。
export function splitIdentifier(name) {
  const s = String(name || '').replace(/^[_$]+|[_$]+$/g, '');
  if (!s) return [];
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([A-Za-z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Za-z])/g, '$1 $2')
    .split(/[\s_\-$]+/)
    .filter(Boolean)
    .map((p) => p.toLowerCase());
}

// 戻り値は常に certainty: 'guess'。意味が 1 つも引けなければ known: false。
export function explainIdentifier(name) {
  const parts = splitIdentifier(name).map((part) => {
    if (ABBR.has(part) && (part.length <= 2 || !WORDS.has(part))) return { part, meaning: ABBR.get(part), source: 'abbr' };
    if (WORDS.has(part)) return { part, meaning: WORDS.get(part), source: 'word' };
    if (ABBR.has(part)) return { part, meaning: ABBR.get(part), source: 'abbr' };
    if (part.length > 3 && part.endsWith('s') && WORDS.has(part.slice(0, -1))) return { part, meaning: WORDS.get(part.slice(0, -1)) + '（複数）', source: 'word' };
    return { part, meaning: null, source: null };
  });
  const known = parts.some((p) => p.meaning);
  const reading = parts.map((p) => (p.meaning ? `${p.part}＝${p.meaning}` : `${p.part}＝?`)).join(' ＋ ');
  return { name: String(name), parts, known, reading, certainty: 'guess' };
}

export function searchWords(query, limit = 20) {
  const q = String(query || '').toLowerCase().trim();
  const out = [];
  if (!q) return out;
  for (const [dict, source] of [[ABBR, 'abbr'], [WORDS, 'word']]) {
    for (const [k, v] of dict) {
      if (out.length >= limit) return out;
      if (k === q || (q.length >= 2 && k.includes(q))) out.push({ part: k, meaning: v, source });
    }
  }
  return out;
}
