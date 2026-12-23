import {readZip} from './zip.mjs';
self.onmessage=({data})=>{
 try{self.postMessage({id:data.id,result:readZip(new Uint8Array(data.buffer))});}
 catch(e){self.postMessage({id:data.id,error:String(e.message||e).slice(0,200)})}
};
