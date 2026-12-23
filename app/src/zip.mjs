// Contained ZIP reader: only handles regular single-disk ZIP32 entries, stored or raw deflate.
// No paths are written or evaluated. All data remains inside the worker.
import {Inflate} from './vendor/fflate.js';
import {EXTENSIONS} from './language.mjs';
export const LIMITS=Object.freeze({compressed:2*1024*1024,uncompressed:4*1024*1024,entry:1024*1024,entries:64,lines:20000});
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const err=m=>{throw Error('ZIP: '+m)};
const sig={end:0x06054b50,central:0x02014b50,local:0x04034b50,descriptor:0x08074b50};
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?(i>>>1)^0xedb88320:i>>>1;return i>>>0;});
function crc32(bytes){let n=0xffffffff;for(const b of bytes)n=(n>>>8)^crcTable[(n^b)&255];return (n^0xffffffff)>>>0;}
function safeName(s){
 if(!s||s.length>512||/^[\/\\]|^[a-z]:|[\\:\x00-\x1f\x7f]/i.test(s))err('危険または未対応のパス');
 const isDir=s.endsWith('/');
 const parts=s.replace(/\/$/,'').split('/');
 if(parts.some(p=>!p||p==='.'||p==='..'))err('危険または未対応のパス');
 return {name:parts.join('/').normalize('NFC'),isDir};
}
function parameters(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length>LIMITS.compressed||bytes.length<22)err('入力容量またはヘッダ不正');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const bound=(i,n)=>{if(!Number.isInteger(i)||i<0||n<0||i+n>bytes.length)err('破損ヘッダ')};
 const u16=i=>{bound(i,2);return view.getUint16(i,true)},u32=i=>{bound(i,4);return view.getUint32(i,true)};
 const slice=(i,n)=>{bound(i,n);return bytes.subarray(i,i+n)};
 let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-22-65535);i--)if(u32(i)===sig.end&&i+22+u16(i+20)===bytes.length){end=i;break}
 if(end<0)err('終端レコードなし');
 const entries=u16(end+10),cdSize=u32(end+12),cdStart=u32(end+16);
 if(u16(end+4)||u16(end+6)||u16(end+8)!==entries||entries===0xffff||entries>LIMITS.entries||cdStart+cdSize!==end)err('分割ZIP・ZIP64・件数超過・破損');
 const names=new Set(),records=[],ranges=[];
 let pos=cdStart,total=0;
 for(let j=0;j<entries;j++){
  if(u32(pos)!==sig.central)err('中央ディレクトリ破損');
  const made=u16(pos+4),flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),compressed=u32(pos+20),size=u32(pos+24);
  const nl=u16(pos+28),xl=u16(pos+30),cl=u16(pos+32),disk=u16(pos+34),attrs=u32(pos+38),off=u32(pos+42);
  if(disk||flags&~0x080e||![0,8].includes(method)||compressed===0xffffffff||size===0xffffffff||off===0xffffffff)err('暗号化・特殊圧縮・ZIP64・非対応フラグ');
  if(size>LIMITS.entry||(total+=size)>LIMITS.uncompressed)err('展開容量上限');
  const rawName=slice(pos+46,nl);
  let path;try{path=safeName(decode(rawName))}catch(e){err('パス名不正: '+String(e.message||e).slice(0,100))}
  if(names.has(path.name))err('同名ファイル・ディレクトリ');
  names.add(path.name);
  // Unix host: allow regular file/dir or no type bits; reject links/devices.
  const type=(attrs>>>16)&0xf000;
  if((made>>>8)===3&&type&&type!==0x8000&&type!==0x4000)err('リンクまたは特殊ファイル');
  if(type===0x4000&&!path.isDir)err('ディレクトリ情報不一致');
  if(path.isDir&&size)err('ディレクトリにデータ');
  if(pos+46+nl+xl+cl>end)err('中央ディレクトリ長不正');
  pos+=46+nl+xl+cl;
  if(off>=cdStart||u32(off)!==sig.local||u16(off+6)!==flags||u16(off+8)!==method)err('ローカルヘッダ不一致');
  const lnl=u16(off+26),lxl=u16(off+28),lname=slice(off+30,lnl);
  if(lname.length!==rawName.length||lname.some((x,i)=>x!==rawName[i]))err('ローカルパス不一致');
  const start=off+30+lnl+lxl,stop=start+compressed;
  if(stop>cdStart||start<off+30)err('ファイル範囲不正');
  let rangeEnd=stop;
  if(flags&8){
   // Data descriptor: 12 or 16 bytes, exact central sizes/CRC required.
   if(stop+12>cdStart)err('データ記述子欠落');
   const descriptorOffset=u32(stop)===sig.descriptor?stop+4:stop;
   if(descriptorOffset+12>cdStart||u32(descriptorOffset)!==crc||u32(descriptorOffset+4)!==compressed||u32(descriptorOffset+8)!==size)err('データ記述子不一致');
   rangeEnd=descriptorOffset+12;
  }else if(u32(off+14)!==crc||u32(off+18)!==compressed||u32(off+22)!==size)err('ローカルサイズ・CRC不一致');
  if(method===0&&size!==compressed)err('無圧縮サイズ不一致');
  ranges.push([off,rangeEnd]);
  records.push({...path,method,crc,compressed,size,start});
 }
 if(pos!==end)err('中央ディレクトリ長不一致');
 ranges.sort((a,b)=>a[0]-b[0]);for(let i=1;i<ranges.length;i++)if(ranges[i-1][1]>ranges[i][0])err('ファイルの重複範囲');
 return records;
}
function expand(bytes,r){
 const data=bytes.subarray(r.start,r.start+r.compressed);
 if(r.method===0){if(crc32(data)!==r.crc)err('CRC不一致');return data}
 // Feed bounded compressed slices. Stop on an oversized actual expansion even if metadata lies.
 const result=new Uint8Array(r.size),chunkSize=1024;
 let used=0,done=false;
 const stream=new Inflate((chunk,final)=>{
  if(used+chunk.length>r.size||used+chunk.length>LIMITS.entry)err('実際の展開容量超過');
  result.set(chunk,used);used+=chunk.length;if(final)done=true;
 });
 try{
  if(data.length===0)err('圧縮データ欠落');
  for(let i=0;i<data.length;i+=chunkSize)stream.push(data.subarray(i,i+chunkSize),i+chunkSize>=data.length);
 }catch(e){err('破損データまたは展開上限: '+String(e.message||e).slice(0,100))}
 if(!done||used!==r.size||crc32(result)!==r.crc)err('実展開サイズ・CRC不一致');
 return result;
}
export function readZip(bytes){
 const records=parameters(bytes),files=[];let skipped=0;
 for(const r of records){
  const data=expand(bytes,r);if(r.isDir)continue;
  const suffix=r.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if(!suffix||!Object.hasOwn(EXTENSIONS,suffix)){skipped++;continue;}
  let text;try{text=decode(data)}catch{err('UTF-8でないソース: '+r.name)}
  if(text.split(/\r\n?|\n/).length>LIMITS.lines)err('ソース行数上限: '+r.name);
  files.push({name:r.name,text,language:EXTENSIONS[suffix]});
 }
 if(!files.length)err('対応候補のテキストファイルがありません');
 return {files,skipped,entries:records.length};
}
