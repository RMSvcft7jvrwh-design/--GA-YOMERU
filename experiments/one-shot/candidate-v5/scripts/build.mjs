// 再現可能ビルド: src と公式パッケージの資産を dist にコピーし、アイコンと SW 資産一覧を生成する。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { ROOT, locateAssets } from './assets.mjs';

const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const s = path.join(from, e.name), d = path.join(to, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}

function listFiles(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out); else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out.sort();
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; }
  return t;
})();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
// 単純な図形アイコン（左: コード行、右: 字幕行）を PNG として生成する。
function makeIcon(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const u = size / 16;
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      let col = [18, 53, 91];
      const gy = y / u, gx = x / u;
      const band = Math.floor((gy - 3) / 2.5);
      const inBand = gy >= 3 && gy < 13 && (gy - 3) % 2.5 < 1.3 && band >= 0 && band < 4;
      if (inBand && gx >= 2 && gx < 2 + [5, 4, 5.5, 3][band]) col = [200, 220, 240];
      if (inBand && gx >= 8.5 && gx < 8.5 + [5, 5.5, 4, 5][band]) col = [255, 204, 77];
      const o = row + 1 + x * 4;
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function main() {
  const a = locateAssets();
  fs.rmSync(DIST, { recursive: true, force: true });
  copyDir(SRC, DIST);
  const vendor = path.join(DIST, 'vendor');
  fs.mkdirSync(vendor, { recursive: true });
  fs.copyFileSync(a.tsJs, path.join(vendor, 'web-tree-sitter.js'));
  fs.copyFileSync(a.tsWasm, path.join(vendor, path.basename(a.tsWasm)));
  for (const [lang, file] of Object.entries(a.grammars)) fs.copyFileSync(file, path.join(vendor, `tree-sitter-${lang}.wasm`));
  fs.copyFileSync(a.fflate, path.join(vendor, 'fflate.js'));

  const lic = path.join(DIST, 'licenses');
  fs.mkdirSync(lic, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(lic, 'LICENSE-app.txt'));
  fs.copyFileSync(path.join(ROOT, 'THIRD_PARTY_LICENSES.md'), path.join(lic, 'THIRD_PARTY_LICENSES.md'));
  for (const l of a.licenses) if (l.file) fs.copyFileSync(l.file, path.join(lic, `LICENSE-${l.name}.txt`));

  const icons = path.join(DIST, 'icons');
  fs.mkdirSync(icons, { recursive: true });
  for (const s of [180, 192, 512]) fs.writeFileSync(path.join(icons, `icon-${s}.png`), makeIcon(s));

  const files = listFiles(DIST).filter((f) => f !== 'sw.js');
  const hash = crypto.createHash('sha256');
  let total = 0;
  for (const f of files) { const b = fs.readFileSync(path.join(DIST, f)); hash.update(f); hash.update(b); total += b.length; }
  const swSrc = fs.readFileSync(path.join(SRC, 'sw.js'), 'utf8');
  hash.update(swSrc);
  const version = hash.digest('hex').slice(0, 16);
  const assets = ['./'].concat(files.map((f) => './' + f));
  const sw = swSrc.replace('__VERSION__', version).replace(/\/\*__ASSETS__\*\/\s*\[\]/, JSON.stringify(assets));
  if (sw === swSrc) throw new Error('sw.js のプレースホルダ置換に失敗しました');
  fs.writeFileSync(path.join(DIST, 'sw.js'), sw);
  console.log(`build ok: ${files.length + 1} files, ${(total / 1024).toFixed(0)} KiB, version ${version}`);
}

main();
