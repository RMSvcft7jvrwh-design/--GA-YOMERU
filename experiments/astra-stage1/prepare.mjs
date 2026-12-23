// Assemble a disposable copy without modifying either Fable experiment.
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'astra-stage1-'));
const stage = join(root, '../java-stages/stage1');
cpSync(join(root, '../one-shot/candidate-v8'), out, { recursive: true,
  filter: p => !/(^|[\\/])(node_modules|dist|\.git)$/.test(p) });
for (const file of ['src/app.js', 'tests/stage1.test.mjs']) cpSync(join(stage,file), join(out,file));
for (const file of ['src/core/analyze.js', 'src/core/explain.js', 'src/core/headline.js', 'tests/astra.test.mjs'])
  cpSync(join(root,file), join(out,file));
const pkg = join(out,'package.json');
const config = JSON.parse(readFileSync(pkg,'utf8'));
config.scripts.test += ' tests/stage1.test.mjs tests/astra.test.mjs';
writeFileSync(pkg, JSON.stringify(config, null, 2));
console.log(out);
