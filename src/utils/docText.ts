// Extracts plain text from a legacy Word 97-2003 .doc in the browser. A .doc is an
// OLE compound file (a tiny FAT file system); we find the "WordDocument" stream,
// then read the main-document text through the piece table stored in the table stream.
// Only the main body is read (no headers, footnotes or text boxes).
const END = 0xfffffffe;

function readStreams(data: ArrayBuffer, wanted: string[]): Record<string, Uint8Array> {
  const bytes = new Uint8Array(data);
  const view = new DataView(data);
  if (bytes.length < 512 || view.getUint32(0, true) !== 0xe011cfd0 || view.getUint32(4, true) !== 0xe11ab1a1) {
    throw new Error('Not an OLE file');
  }
  const sectorSize = 1 << view.getUint16(30, true);
  const miniSize = 1 << view.getUint16(32, true);
  const sectorOffset = (s: number) => (s + 1) * sectorSize;
  const readSector = (s: number) => {
    const o = sectorOffset(s);
    if (o + sectorSize > bytes.length) throw new Error('Sector out of range');
    return bytes.subarray(o, o + sectorSize);
  };

  // FAT sector list: 109 entries in the header, then the DIFAT chain.
  const fatSectors: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = view.getUint32(76 + i * 4, true);
    if (s < END) fatSectors.push(s);
  }
  let difat = view.getUint32(68, true);
  for (let n = view.getUint32(72, true); n > 0 && difat < END; n--) {
    const sec = new DataView(data, sectorOffset(difat), sectorSize);
    for (let i = 0; i < sectorSize / 4 - 1; i++) {
      const s = sec.getUint32(i * 4, true);
      if (s < END) fatSectors.push(s);
    }
    difat = sec.getUint32(sectorSize - 4, true);
  }
  const fat: number[] = [];
  for (const s of fatSectors) {
    const sec = new DataView(data, sectorOffset(s), sectorSize);
    for (let i = 0; i < sectorSize / 4; i++) fat.push(sec.getUint32(i * 4, true));
  }

  const chain = (start: number, table: number[]) => {
    const out: number[] = [];
    for (let s = start; s < END && out.length <= table.length; s = table[s]) out.push(s);
    return out;
  };
  const readChain = (start: number) => {
    const parts = chain(start, fat).map(readSector);
    const out = new Uint8Array(parts.length * sectorSize);
    parts.forEach((p, i) => out.set(p, i * sectorSize));
    return out;
  };

  const dir = readChain(view.getUint32(48, true));
  const dirView = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const entries: { name: string; start: number; size: number; type: number }[] = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const nameLen = dirView.getUint16(o + 64, true);
    const name = new TextDecoder('utf-16le').decode(dir.subarray(o, o + Math.max(0, nameLen - 2)));
    entries.push({ name, type: dir[o + 66], start: dirView.getUint32(o + 116, true), size: dirView.getUint32(o + 120, true) });
  }

  // Streams under 4 KB live in the mini stream (the root entry's data, split in 64-byte sectors).
  const cutoff = view.getUint32(56, true);
  let miniStream: Uint8Array | null = null;
  const miniFat: number[] = [];
  const out: Record<string, Uint8Array> = {};
  for (const e of entries) {
    if (e.type !== 2 || !wanted.includes(e.name)) continue;
    if (e.size >= cutoff) {
      out[e.name] = readChain(e.start).subarray(0, e.size);
      continue;
    }
    if (!miniStream) {
      const root = entries.find((x) => x.type === 5);
      miniStream = root ? readChain(root.start) : new Uint8Array(0);
      const mf = readChain(view.getUint32(60, true));
      const mv = new DataView(mf.buffer, mf.byteOffset, mf.byteLength);
      for (let i = 0; i + 4 <= mf.length; i += 4) miniFat.push(mv.getUint32(i, true));
    }
    const buf = new Uint8Array(e.size);
    let at = 0;
    for (const s of chain(e.start, miniFat)) {
      const piece = miniStream.subarray(s * miniSize, s * miniSize + miniSize);
      buf.set(piece.subarray(0, Math.min(piece.length, e.size - at)), at);
      at += miniSize;
      if (at >= e.size) break;
    }
    out[e.name] = buf;
  }
  return out;
}

export function extractDocText(data: ArrayBuffer): string {
  const streams = readStreams(data, ['WordDocument', '0Table', '1Table']);
  const word = streams['WordDocument'];
  if (!word || word.length < 0x1a8) throw new Error('No WordDocument stream');
  const w = new DataView(word.buffer, word.byteOffset, word.byteLength);
  if (w.getUint16(0, true) !== 0xa5ec) throw new Error('Not a Word document');
  const flags = w.getUint16(0x0a, true);
  if (flags & 0x0100) throw new Error('Encrypted document');
  const table = streams[flags & 0x0200 ? '1Table' : '0Table'];
  const ccpText = w.getUint32(0x4c, true);
  const fcClx = w.getUint32(0x1a2, true);
  const lcbClx = w.getUint32(0x1a6, true);

  let text = '';
  if (table && lcbClx > 0 && fcClx + lcbClx <= table.length) {
    const t = new DataView(table.buffer, table.byteOffset, table.byteLength);
    let p = fcClx;
    const end = fcClx + lcbClx;
    while (p < end && table[p] === 1) p += 3 + t.getUint16(p + 1, true); // skip Prc entries
    if (p < end && table[p] === 2) {
      const lcb = t.getUint32(p + 1, true);
      const plc = p + 5;
      const n = Math.floor((lcb - 4) / 12); // n+1 CPs (4 bytes) then n PCDs (8 bytes)
      for (let i = 0; i < n; i++) {
        const cpStart = t.getUint32(plc + i * 4, true);
        const cpEnd = t.getUint32(plc + (i + 1) * 4, true);
        const fcRaw = t.getUint32(plc + (n + 1) * 4 + i * 8 + 2, true);
        const compressed = (fcRaw & 0x40000000) !== 0;
        const len = Math.min(cpEnd, ccpText) - cpStart;
        if (len <= 0) break;
        const fc = compressed ? (fcRaw & 0x3fffffff) / 2 : fcRaw;
        const chunk = word.subarray(fc, fc + (compressed ? len : len * 2));
        text += new TextDecoder(compressed ? 'windows-1252' : 'utf-16le').decode(chunk);
      }
    }
  }
  if (!text) {
    // ponytail: no usable piece table -> assume one contiguous 8-bit run; wrong for rare fast-saved files
    const fcMin = w.getUint32(0x18, true);
    text = new TextDecoder('windows-1252').decode(word.subarray(fcMin, fcMin + ccpText));
  }
  // Paragraph marks -> newline, cell marks -> tab, drop remaining control characters (field codes etc.).
  let out = '';
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c === 13 || c === 11 || c === 12) out += '\n';
    else if (c === 7) out += '\t';
    else if (c === 9 || c === 10 || c >= 32) out += ch;
  }
  return out;
}
