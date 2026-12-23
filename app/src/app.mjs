import {LANGUAGES,selectLanguage} from './language.mjs';
import {searchIndex,possibleDefinitions,identifierHints} from './indexer.mjs';
import {searchApi} from './api-dictionary.mjs';
const $=id=>document.getElementById(id), source=$('source'), status=$('status'), read=$('read');
let worker,id=0,timer,filename='',loadingFile=false,project=[],localIndex=null,projectIndex=null,pendingLine=null;
const supported=['java','javascript','python'];
const maxBytes=1024*1024,maxLines=20000;
function resetWorker(){worker?.terminate();worker=null;clearTimeout(timer);$('buildIndex').disabled=false}
function resetResults(){ $('results').hidden=true;$('rows').replaceChildren();$('overview').replaceChildren();$('symbols').replaceChildren();$('calls').replaceChildren();}
function textEl(tag,text,cls){const n=document.createElement(tag);n.textContent=text??'';if(cls)n.className=cls;return n;}
function display({rows,summary,symbols,calls=[],language,index}){
 const frag=document.createDocumentFragment();
 for(const r of rows){
  const row=document.createElement('div');row.className='row';row.id='line-'+r.line;
  const code=document.createElement('div');code.className='code';code.append(textEl('span',String(r.line),'number'),textEl('span',r.source,'source'));
  row.append(code,textEl('div',r.subtitle,'subtitle'+(String(r.subtitle).includes('不明')?' unknown':'')));frag.append(row);
 }
 $('rows').replaceChildren(frag);
 $('overview').replaceChildren(...summary.map(s=>textEl('li',s)));
 $('symbols').replaceChildren(...symbols.slice(0,500).map(s=>textEl('li',s.kind+'：'+s.name+'（'+s.line+'行）')));
 $('calls').replaceChildren(...calls.slice(0,500).map(c=>textEl('li','呼び出し候補：'+c.name+'（'+c.line+'行 / 未解決）')));
 $('results').hidden=false;status.textContent=rows.length+'行を解析（'+LANGUAGES[language]+'／静的解析）';
 localIndex=index;updateSearch();if(pendingLine!==null){$('line-'+pendingLine)?.scrollIntoView({block:'center'});pendingLine=null}
}
function fail(message){resetWorker();resetResults();pendingLine=null;localIndex=null;updateSearch();status.textContent=message;read.disabled=false}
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
 worker.postMessage({id:request,text,language:selection.language,filename:filename||'（貼り付け）'});
};
source.addEventListener('input',()=>{if(!loadingFile)filename='';++id;resetWorker();resetResults();localIndex=null;updateSearch();read.disabled=false;status.textContent='入力を変更しました。「読む」で解析します。'});
$('language').onchange=()=>{++id;resetWorker();resetResults();localIndex=null;updateSearch();read.disabled=false;status.textContent='言語を変更しました。「読む」で解析します。'};
$('clear').onclick=()=>{clearProject();localIndex=null;pendingLine=null;$('query').value='';updateSearch();filename='';$('language').value='auto';++id;resetWorker();source.value='';$('file').value='';resetResults();read.disabled=false;status.textContent='消去しました。';source.focus()};
function clearProject(){
 project=[];projectIndex=null;localIndex=null;pendingLine=null;$('query').value='';updateSearch();source.readOnly=false;$('projectPanel').hidden=true;$('projectFile').replaceChildren();$('projectStatus').textContent='';
}
function selectProjectFile(index){
 const f=project[index];if(!f)return;
 ++id;resetWorker();resetResults();localIndex=null;pendingLine=null;updateSearch();filename=f.name;source.readOnly=true;source.value=f.text;$('language').value='auto';
 status.textContent='ZIPから選択。読み取り専用。「読む」で解析します。';read.disabled=false;
}
function updateSearch(){
 const idx=projectIndex||localIndex;
 $('searchPanel').hidden=!idx;
 $('matches').replaceChildren();$('hints').textContent='';$('apiMatches').replaceChildren();$('apiDetails').hidden=true;$('apiDetails').open=false;
 if(!idx)return;
 $('indexStatus').textContent=(projectIndex?'ZIP全体':'現在のファイル')+'：'+idx.records.length+'件の構文上の記録'+(idx.truncated?'（上限により一部のみ）':'')+(idx.skipped?'・未対応 '+idx.skipped+'ファイル':'')+'。参照先は確定しません。';
}
function jump(record){
 if(project.length){
  const i=project.findIndex(f=>f.name===record.file);
  if(i>=0){$('projectFile').value=String(i);selectProjectFile(i);pendingLine=record.line;read.click();return;}
 }
 $('line-'+record.line)?.scrollIntoView({block:'center'});
}
function hitRow(record,idx){
 const item=textEl('li',record.file+':'+record.line+' '+record.kind+' '+record.display);
 const btn=textEl('button','開く');btn.type='button';btn.onclick=()=>jump(record);item.append(' ',btn);
 if(record.role==='call'){
  const defs=possibleDefinitions(idx.records,record);
  if(defs.length){const candidates=textEl('ul','');for(const def of defs){const child=textEl('li','同名の定義候補（解決未確定）：'+def.file+':'+def.line+' '+def.name);const open=textEl('button','開く');open.type='button';open.onclick=()=>jump(def);child.append(' ',open);candidates.append(child)}item.append(candidates);}
 }
 return item;
}
$('find').onclick=()=>{
 const idx=projectIndex||localIndex;if(!idx)return;
 const q=$('query').value.trim();if(!q){updateSearch();$('hints').textContent='識別子を入力してください。';return}
 const hints=identifierHints(q);$('hints').textContent=hints.map(h=>h.token+': '+h.meaning+'（推測）').join(' / ');
 const records=searchIndex(idx.records,q);$('matches').replaceChildren(...records.map(r=>hitRow(r,idx)));
 if(!records.length)$('matches').append(textEl('li','構文索引に一致なし。実際の効果は不明。'));
 const api=searchApi(q);
 $('apiMatches').replaceChildren(...api.map(e=>{
  const li=textEl('li',e.key+' / '+e.version+'（同名候補・未解決）');
  li.append(textEl('p',e.meaning),textEl('p','適用条件：'+e.condition),textEl('small','出典：'+e.source));return li;
 }));
 $('apiDetails').hidden=!api.length;$('apiDetails').open=api.length>0;
};
$('query').onkeydown=e=>{if(e.key==='Enter'){$('find').click();e.preventDefault();}};
$('buildIndex').onclick=()=>{
 if(!project.length)return;
 resetWorker();const request=++id;read.disabled=true;$('buildIndex').disabled=true;
 status.textContent='ZIP全体の索引を作成中…';
 worker=new Worker('./worker.mjs',{type:'module'});
 worker.onmessage=({data})=>{
  if(data.id!==request||request!==id)return;
  if(data.error){fail(data.error);$('buildIndex').disabled=false;return;}
  resetWorker();projectIndex=data.index;updateSearch();read.disabled=false;$('buildIndex').disabled=false;
  status.textContent='ZIPの索引を作成しました。';
 };
 worker.onerror=()=>{fail('索引作成に失敗しました。');$('buildIndex').disabled=false;};
 timer=setTimeout(()=>{fail('索引作成の時間上限（5秒）です。');$('buildIndex').disabled=false;},5000);
 worker.postMessage({id:request,project});
};
$('projectFile').onchange=e=>selectProjectFile(Number(e.target.value));
$('file').onchange=async e=>{
 const f=e.target.files[0]; if(!f)return;
 const isZip=/\.zip$/i.test(f.name);
 if(f.size>(isZip?2*maxBytes:maxBytes)){status.textContent='ファイル容量上限を超えています。';e.target.value='';return}
 const request=++id;resetWorker();resetResults();read.disabled=true;status.textContent='読み込み中…';
 try{
  const buffer=await f.arrayBuffer();if(request!==id)return;
  if(isZip){
   worker=new Worker('./zip-worker.mjs',{type:'module'});
   worker.onmessage=({data})=>{
    if(data.id!==request||request!==id)return;
    if(data.error){fail(data.error);return}
    resetWorker();clearProject();project=data.result.files;
    $('projectFile').replaceChildren(...project.map((item,i)=>{const opt=textEl('option',item.name+' ('+LANGUAGES[item.language]+')');opt.value=String(i);return opt;}));
    $('projectPanel').hidden=false;
    $('projectStatus').textContent=project.length+'ファイル・対象外 '+data.result.skipped+'件。端末内のみ。';
    selectProjectFile(0);
   };
   worker.onerror=()=>fail('ZIP解析エンジンを読み込めませんでした。');
   timer=setTimeout(()=>fail('ZIP処理時間の上限（5秒）です。'),5000);worker.postMessage({id:request,buffer},[buffer]);
  }else{
   const value=new TextDecoder('utf-8',{fatal:true}).decode(buffer);clearProject();filename=f.name;loadingFile=true;source.value=value;source.dispatchEvent(new Event('input'));loadingFile=false;$('language').value='auto';status.textContent='読み込み済み。「読む」で解析します。';
  }
 }catch{fail('UTF-8のテキストまたは有効なZIPファイルを開いてください。')}
 finally{e.target.value=''}
};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{ $('status').textContent='オフライン準備に失敗しました。' });
