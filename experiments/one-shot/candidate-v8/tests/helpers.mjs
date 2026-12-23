// テスト共通: Node 上で同じ公式パッケージ（web-tree-sitter と文法 WASM）を使って解析器を用意する。
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as TS from 'web-tree-sitter';
import { locateAssets } from '../scripts/assets.mjs';
import { analyzeText } from '../src/core/analyze.js';
import { crc32 } from '../src/core/zip.js';

const Parser = TS.Parser || TS.default;
const Language = TS.Language || (Parser && Parser.Language);
const assets = locateAssets();
let ready = null;
const parsers = new Map();

export async function getParser(lang) {
  if (!ready) ready = Parser.init({ locateFile: () => assets.tsWasm });
  await ready;
  if (!parsers.has(lang)) {
    const L = await Language.load(new Uint8Array(fs.readFileSync(assets.grammars[lang])));
    const p = new Parser();
    p.setLanguage(L);
    parsers.set(lang, p);
  }
  return parsers.get(lang);
}

export function analyze(text, path = '', langOverride = '') {
  return analyzeText({ path, text, langOverride, getParser });
}

// テスト用の最小 ZIP 生成。entries: [{ name, data, method(0|8), usize, crc, attr, flags }]
export function makeZip(entries) {
  const locals = [], centrals = [];
  let off = 0;
  for (const e of entries) {
    const raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data || '', 'utf8');
    const method = e.method === undefined ? 8 : e.method;
    const comp = method === 8 ? zlib.deflateRawSync(raw) : raw;
    const name = Buffer.from(e.name, 'utf8');
    const crc = e.crc === undefined ? crc32(raw) : e.crc;
    const usize = e.usize === undefined ? raw.length : e.usize;
    const flags = e.flags || 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flags, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(usize, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(flags, 8); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(usize, 24); ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE((e.attr || 0) >>> 0, 38); ch.writeUInt32LE(off, 42);
    locals.push(lh, name, comp);
    centrals.push(ch, name);
    off += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, eocd]));
}
