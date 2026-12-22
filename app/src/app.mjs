import {LANGUAGES,selectLanguage} from './language.mjs';
const $=id=>document.getElementById(id), source=$('source'), status=$('status'), read=$('read');
let worker,id=0,timer,filename='',loadingFile=false;
const supported=['java','javascript','python'];
const maxBytes=1024*1024,maxLines=20000;
function resetWorker(){worker?.terminate();worker=null;clearTimeout(timer)}
function resetResults(){ $('results').hidden=true;$('rows').replaceChildren();$('overview').replaceChildren();$('symbols').replaceChildren();$('calls').replaceChildren();}
function textEl(tag,text,cls){const n=document.createElement(tag);n.textContent=text??'';if(cls)n.className=cls;return n;}
function display({rows,summary,symbols,calls=[],language}){
 const frag=document.createDocumentFragment();
 for(const r of rows){
  const row=document.createElement('div');row.className='row';
  const code=document.createElement('div');code.className='code';code.append(textEl('span',String(r.line),'number'),textEl('span',r.source,'source'));
  row.append(code,textEl('div',r.subtitle,'subtitle'+(String(r.subtitle).includes('不明')?' unknown':'')));frag.append(row);
 }
 $('rows').replaceChildren(frag);
 $('overview').replaceChildren(...summary.map(s=>textEl('li',s)));
 $('symbols').replaceChildren(...symbols.slice(0,500).map(s=>textEl('li',s.kind+'：'+s.name+'（'+s.line+'行）')));
 $('calls').replaceChildren(...calls.slice(0,500).map(c=>textEl('li','呼び出し候補：'+c.name+'（'+c.line+'行 / 未解決）')));
 $('results').hidden=false;status.textContent=rows.length+'行を解析（'+LANGUAGES[language]+'／静的解析）';
}
function fail(message){resetWorker();resetResults();status.textContent=message;read.disabled=false}
read.onclick=()=>{
 resetWorker();resetResults();
 const text=source.value;
 if(!text.trim()){status.textContent='コードを入力してください。';return}
 if(new TextEncoder().encode(text).length>maxBytes||text.split('\n').length>maxLines){status.textContent='入力上限（1MB・20,000行）を超えています。';return}
 const selection=selectLanguage({text,filename,manual:$('language').value,supported});
 if(!selection.language){status.textContent=selection.detected?LANGUAGES[selection.detected]+' はまだ未対応です。必要に応じ手動指定してください。':'言語を判別できません。手動で指定してください。';return}
 read.disabled=true;status.textContent=LANGUAGES[selection.language]+'（'+selection.basis+'）解析中…';
 const request=++id;worker=new Worker('./worker.mjs',{type:'module'});
 worker.onmessage=({data})=>{
  if(data.id!==request||request!==id)return;
  if(data.error){fail(data.error);return}
  try{display(data.result)}catch{fail('結果を表示できませんでした。');return}
  resetWorker();read.disabled=false;
 };
 worker.onerror=()=>fail('解析エンジンを読み込めませんでした。');
 timer=setTimeout(()=>fail('解析時間の上限（5秒）に達しました。コードを短くして再試行してください。'),5000);
 worker.postMessage({id:request,text,language:selection.language});
};
source.addEventListener('input',()=>{if(!loadingFile)filename='';++id;resetWorker();resetResults();read.disabled=false;status.textContent='入力を変更しました。「読む」で解析します。'});
$('language').onchange=()=>{++id;resetWorker();resetResults();read.disabled=false;status.textContent='言語を変更しました。「読む」で解析します。'};
$('clear').onclick=()=>{filename='';$('language').value='auto';++id;resetWorker();source.value='';$('file').value='';resetResults();read.disabled=false;status.textContent='消去しました。';source.focus()};
$('file').onchange=async e=>{
 const f=e.target.files[0]; if(!f)return;
 if(f.size>maxBytes){status.textContent='ファイルが1MBを超えています。';e.target.value='';return}
 const request=++id;
 try{const value=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());if(request!==id)return;filename=f.name;loadingFile=true;source.value=value;source.dispatchEvent(new Event('input'));loadingFile=false;$('language').value='auto';status.textContent='読み込み済み。「読む」で解析します。'}
 catch{status.textContent='UTF-8のテキストファイルを開いてください。'}
 finally{e.target.value=''}
};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{ $('status').textContent='オフライン準備に失敗しました。' });
