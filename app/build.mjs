import {cp,mkdir,rm,copyFile} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await cp('src','dist',{recursive:true});await mkdir('dist/vendor',{recursive:true});
for(const n of ['web-tree-sitter.js','web-tree-sitter.wasm'])await copyFile('node_modules/web-tree-sitter/'+n,'dist/vendor/'+n);
await copyFile('node_modules/tree-sitter-java/tree-sitter-java.wasm','dist/vendor/tree-sitter-java.wasm');
await copyFile('node_modules/web-tree-sitter/LICENSE','dist/vendor/web-tree-sitter-LICENSE.txt');
await copyFile('node_modules/tree-sitter-java/LICENSE','dist/vendor/tree-sitter-java-LICENSE.txt');
