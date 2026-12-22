// 安全な ZIP 読込。中央ディレクトリを自前で検証し、DEFLATE は少しずつ投入して出力量を監視する。
// 展開器（fflate の Inflate クラス）は呼び出し側から注入する。ファイルシステムには一切書き込まない。
import { LIMITS } from './limits.js';
import { EXT } from './detect.js';

const TEXT_EXT = new Set(Object.keys(EXT).concat(['json', 'md', 'txt', 'xml', 'yml', 'yaml', 'properties']));
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; }
  return t;
})();
export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export class ZipError extends Error {
  constructor(message) { super(message); this.name = 'ZipError'; }
}

export function isZip(bytes) {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5) && (bytes[3] === 4 || bytes[3] === 6);
}

// パスの検証。危険なら ZipError（アーカイブ全体を拒否）。
export function safePath(name, maxLen = LIMITS.zipMaxPathLen) {
  if (name.includes('\0')) throw new ZipError('ZIP 内に不正なファイル名（NUL 文字）があります');
  const p = name.replace(/\\/g, '/');
  if (p.length > maxLen) throw new ZipError('ZIP 内のファイル名が長すぎます');
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) throw new ZipError(`ZIP 内に絶対パスがあります（拒否）: ${p.slice(0, 60)}`);
  const segs = p.split('/');
  if (segs.some((s) => s === '..')) throw new ZipError(`ZIP 内に親ディレクトリへ出るパスがあります（拒否）: ${p.slice(0, 60)}`);
  return segs.filter((s) => s && s !== '.').join('/');
}

export function readZip(bytes, opts = {}) {
  const L = { ...LIMITS, ...(opts.limits || {}) };
  const Inflate = opts.Inflate;
  if (!(bytes instanceof Uint8Array)) throw new ZipError('ZIP データの形式が不正です');
  if (bytes.length > L.zipMaxBytes) throw new ZipError(`ZIP が大きすぎます（上限 ${Math.floor(L.zipMaxBytes / 1048576)}MB）`);
  if (bytes.length < 22) throw new ZipError('ZIP として読めません（短すぎます）');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o) => dv.getUint16(o, true), u32 = (o) => dv.getUint32(o, true);

  // 終端レコード（EOCD）を末尾から探す
  let eocd = -1;
  for (let i = bytes.length - 22, stop = Math.max(0, bytes.length - 22 - 65535); i >= stop; i--) {
    if (u32(i) === 0x06054b50 && i + 22 + u16(i + 20) <= bytes.length) { eocd = i; break; }
  }
  if (eocd < 0) throw new ZipError('ZIP の終端レコードが見つかりません（破損または ZIP ではありません）');
  if (u16(eocd + 4) !== 0 || u16(eocd + 6) !== 0) throw new ZipError('分割 ZIP には対応していません');
  const count = u16(eocd + 10), cdSize = u32(eocd + 12), cdOff = u32(eocd + 16);
  if (count !== u16(eocd + 8)) throw new ZipError('分割 ZIP には対応していません');
  if (count === 0xffff || cdOff === 0xffffffff || cdSize === 0xffffffff) throw new ZipError('ZIP64 形式には対応していません');
  if (eocd >= 20 && u32(eocd - 20) === 0x07064b50) throw new ZipError('ZIP64 形式には対応していません');
  if (count > L.zipMaxEntries) throw new ZipError(`ZIP 内のエントリが多すぎます（${count} 件、上限 ${L.zipMaxEntries} 件）`);
  if (cdOff + cdSize > eocd) throw new ZipError('ZIP の中央ディレクトリの位置が不正です（破損）');

  const dec = new TextDecoder('utf-8', { fatal: false });
  const entries = [], skipped = [], offsets = new Set(), names = new Set();
  let p = cdOff, declared = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > eocd || u32(p) !== 0x02014b50) throw new ZipError('ZIP の中央ディレクトリが壊れています');
    const flags = u16(p + 8), method = u16(p + 10), crc = u32(p + 16), csize = u32(p + 20), usize = u32(p + 24);
    const nl = u16(p + 28), el = u16(p + 30), cl = u16(p + 32), attr = u32(p + 38), off = u32(p + 42);
    if (p + 46 + nl + el + cl > eocd) throw new ZipError('ZIP の中央ディレクトリが壊れています');
    const rawName = dec.decode(bytes.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    const path = safePath(rawName, L.zipMaxPathLen);
    if (csize === 0xffffffff || usize === 0xffffffff || off === 0xffffffff) throw new ZipError('ZIP64 形式には対応していません');
    if (rawName.endsWith('/') || rawName.endsWith('\\') || !path) continue;
    if (offsets.has(off)) throw new ZipError('ZIP 内で複数のエントリが同じデータを指しています（拒否）');
    offsets.add(off);
    declared += usize;
    if (declared > L.zipMaxTotalBytes) throw new ZipError(`ZIP の展開後サイズの合計が上限（${Math.floor(L.zipMaxTotalBytes / 1048576)}MB）を超えます`);
    const ext = (/\.([A-Za-z0-9]+)$/.exec(path) || [])[1];
    let reason = null;
    if (names.has(path)) reason = '同名のエントリが重複';
    else if (flags & 1) reason = '暗号化されている';
    else if (((attr >>> 16) & 0xf000) === 0xa000) reason = 'シンボリックリンク';
    else if (!ext || !TEXT_EXT.has(ext.toLowerCase())) reason = '対象外の種類（拡張子）';
    else if (usize > L.zipMaxFileBytes) reason = `大きすぎる（上限 ${Math.floor(L.zipMaxFileBytes / 1024)}KB）`;
    else if (method !== 0 && method !== 8) reason = `未対応の圧縮方式（${method}）`;
    else if (method === 8 && typeof Inflate !== 'function') reason = '展開器がない';
    names.add(path);
    if (reason) { skipped.push({ path, reason }); continue; }
    entries.push({ path, method, crc, csize, usize, off });
  }

  const files = [];
  let total = 0;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (opts.deadline && Date.now() > opts.deadline) throw new ZipError('ZIP の展開が時間制限を超えました');
    if (opts.onProgress && i % 50 === 0) opts.onProgress(i, entries.length);
    if (e.off + 30 > cdOff || u32(e.off) !== 0x04034b50) throw new ZipError('ZIP のローカルヘッダが壊れています');
    const start = e.off + 30 + u16(e.off + 26) + u16(e.off + 28);
    if (start + e.csize > cdOff) throw new ZipError('ZIP のデータ範囲が不正です（破損）');
    const comp = bytes.subarray(start, start + e.csize);
    let data;
    if (e.method === 0) {
      if (e.csize !== e.usize) { skipped.push({ path: e.path, reason: 'サイズ情報が矛盾' }); continue; }
      data = comp;
    } else {
      const chunks = [];
      let got = 0, failed = null;
      try {
        const inf = new Inflate();
        inf.ondata = (chunk) => {
          got += chunk.length;
          if (got > e.usize) throw new ZipError(`ZIP 内の ${e.path.slice(0, 60)} が宣言サイズを超えて展開されました（ZIP 爆弾の疑い。拒否）`);
          chunks.push(chunk);
        };
        const STEP = 8192;
        if (comp.length === 0) inf.push(new Uint8Array(0), true);
        for (let o = 0; o < comp.length; o += STEP) inf.push(comp.subarray(o, Math.min(o + STEP, comp.length)), o + STEP >= comp.length);
      } catch (err) {
        if (err instanceof ZipError) throw err;
        failed = '圧縮データが壊れている';
      }
      if (!failed && got !== e.usize) failed = 'サイズ情報が矛盾';
      if (failed) { skipped.push({ path: e.path, reason: failed }); continue; }
      data = new Uint8Array(got);
      let o = 0;
      for (const c of chunks) { data.set(c, o); o += c.length; }
    }
    total += data.length;
    if (total > L.zipMaxTotalBytes) throw new ZipError('ZIP の展開後サイズの合計が上限を超えました');
    if (crc32(data) !== e.crc) { skipped.push({ path: e.path, reason: 'CRC 不一致（破損）' }); continue; }
    if (data.indexOf(0) !== -1) { skipped.push({ path: e.path, reason: 'バイナリデータ' }); continue; }
    files.push({ path: e.path, text: dec.decode(data).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), size: data.length });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { files, skipped, total, entryCount: count };
}
