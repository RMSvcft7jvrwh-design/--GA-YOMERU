import {cp,mkdir,rm,copyFile} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await cp('src','dist',{recursive:true});await mkdir('dist/vendor',{recursive:true});
for(const n of ['web-tree-sitter.js','web-tree-sitter.wasm'])await copyFile('node_modules/web-tree-sitter/'+n,'dist/vendor/'+n);
await copyFile('node_modules/web-tree-sitter/LICENSE','dist/vendor/web-tree-sitter-LICENSE.txt');
for(const lang of ['java','javascript','python']){
 const name='tree-sitter-'+lang;
 await copyFile('node_modules/'+name+'/'+name+'.wasm','dist/vendor/'+name+'.wasm');
 await copyFile('node_modules/'+name+'/LICENSE','dist/vendor/'+name+'-LICENSE.txt');
}

await copyFile('node_modules/fflate/esm/browser.js','dist/vendor/fflate.js');
await copyFile('node_modules/fflate/LICENSE','dist/vendor/fflate-LICENSE.txt');
