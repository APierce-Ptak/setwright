// Writing a zip file without compression, with the CRC-32 checksum each file needs. Dates are fixed so the same files always give the same zip. No DOM.

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  }),
  crc = b => {
    let c = ~0;
    for (const x of b) c = CRC_TABLE[(c ^ x) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  };
export function zip(fs) {
  const E = new TextEncoder(),
    parts = [],
    dir = [];
  let off = 0;
  for (const [name, data] of fs) {
    const n = E.encode(name),
      b = typeof data === 'string' ? E.encode(data) : data,
      h = new Uint8Array(30 + n.length),
      d = new DataView(h.buffer),
      c = crc(b);
    d.setUint32(0, 0x04034b50, true);
    d.setUint16(4, 20, true);
    d.setUint16(6, 0x800, true);
    d.setUint16(12, 0x5b9d, true);
    d.setUint32(14, c, true);
    d.setUint32(18, b.length, true);
    d.setUint32(22, b.length, true);
    d.setUint16(26, n.length, true);
    h.set(n, 30);
    const q = new Uint8Array(46 + n.length),
      e = new DataView(q.buffer);
    e.setUint32(0, 0x02014b50, true);
    e.setUint16(4, 20, true);
    e.setUint16(6, 20, true);
    e.setUint16(8, 0x800, true);
    e.setUint16(14, 0x5b9d, true);
    e.setUint32(16, c, true);
    e.setUint32(20, b.length, true);
    e.setUint32(24, b.length, true);
    e.setUint16(28, n.length, true);
    e.setUint32(42, off, true);
    q.set(n, 46);
    parts.push(h, b);
    dir.push(q);
    off += h.length + b.length;
  }
  const z = dir.reduce((t, q) => t + q.length, 0),
    end = new Uint8Array(22),
    d = new DataView(end.buffer);
  d.setUint32(0, 0x06054b50, true);
  d.setUint16(8, fs.length, true);
  d.setUint16(10, fs.length, true);
  d.setUint32(12, z, true);
  d.setUint32(16, off, true);
  return new Blob([...parts, ...dir, end], { type: 'application/zip' });
}
