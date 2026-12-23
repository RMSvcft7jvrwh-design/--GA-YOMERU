import assert from 'node:assert/strict';
import {zipSync,strToU8} from 'fflate';
import {readZip,LIMITS} from '../dist/zip.mjs';
const zip=(o,level=6)=>zipSync(Object.fromEntries(Object.entries(o).map(([k,v])=>[k,strToU8(v)])),{level});
const good=zip({'src/A.java':'class A {}\n','src/a.py':'def f():\n return 1\n','index.js':'const x = 1;','README.md':'desc'});
const r=readZip(good);assert.equal(r.files.length,3);assert.equal(r.skipped,1);assert.equal(r.files[0].name,'src/A.java');assert.equal(r.files[0].text,'class A {}\n');
assert.equal(readZip(zip({'a.py':'x=1'},0)).files[0].text,'x=1');
const rejects=[
 ['traversal',zip({'../evil.java':'class E {}'})],
 ['absolute',zip({'/evil.py':'x=1'})],
 ['drive',zip({'C:\\evil.py':'x=1'})],
 ['backslash',zip({'a\\b.py':'x=1'})],
 ['empty segment',zip({'a//b.py':'x=1'})],
 ['compressed/declared expansion',zip({'a.py':'x'.repeat(LIMITS.entry+1)})],
 ['too many',zip(Object.fromEntries(Array.from({length:65},(_,i)=>[i+'.py','x=1'])))],
 ['invalid header',new Uint8Array([0,0,0,0])],
 ['truncated',good.subarray(0,good.length-5)],
 ['no supported files',zip({'README.md':'x'})],
 ['aggregate',zip(Object.fromEntries(Array.from({length:5},(_,i)=>[i+'.py','x'.repeat(LIMITS.entry)])))],
];
const mutate=(data,fn)=>{const v=data.slice(),dv=new DataView(v.buffer,v.byteOffset,v.byteLength);fn(dv,v);return v;};
const central=v=>{for(let i=0;i+4<=v.byteLength;i++)if(v.getUint32(i,true)===0x02014b50)return i;throw Error('no central');};
rejects.push(['CRC',mutate(zip({'a.py':'x=1'},0),(v,b)=>{const header=30+v.getUint16(26,true)+v.getUint16(28,true);b[header]^=1;})]);
rejects.push(['encrypted',mutate(good,v=>{v.setUint16(6,1,true);v.setUint16(central(v)+8,1,true);})]);
rejects.push(['symlink',mutate(good,v=>{const p=central(v);v.setUint16(p+4,0x0314,true);v.setUint32(p+38,0xa0000000,true);})]);
rejects.push(['forged declared small, actual expansion exceeds limit',mutate(zip({'a.py':'x'.repeat(LIMITS.entry+1)}),v=>{v.setUint32(22,1,true);v.setUint32(central(v)+24,1,true);})]);
rejects.push(['forged local path',mutate(good,(v,b)=>{b[30]=0x78;})]);
rejects.push(['line count',zip({'a.py':'x\n'.repeat(20001)})]);
for(const [name,data] of rejects){assert.throws(()=>readZip(data),/ZIP:/,name);}
console.log('ZIP: 2 valid variants and '+rejects.length+' invalid/security cases PASS');
