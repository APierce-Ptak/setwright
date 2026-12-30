// Writing a zip file without compression, with the CRC-32 checksum each file needs. Every file
// gets the same fixed date, so the same files always make the same zip. No DOM.

// The CRC-32 lookup table (the standard reversed polynomial 0xEDB88320).
const CRC_TABLE = Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

const crc32 = bytes => {
  let crc = ~0;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
};

const ZIP_VERSION = 20; // 2.0: the version needed to read stored (uncompressed) files
const UTF8_NAMES = 0x800; // flag: file names are UTF-8
const FIXED_DATE = 0x5b9d; // the DOS date stored for every file

// A zip of [name, text or bytes] pairs, as a Blob.
export function zip(files) {
  const encoder = new TextEncoder();
  const body = [];
  const directory = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBytes = encoder.encode(name);
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    const checksum = crc32(bytes);
    // Local file header, then the file itself.
    const header = new Uint8Array(30 + nameBytes.length);
    const local = new DataView(header.buffer);
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, ZIP_VERSION, true);
    local.setUint16(6, UTF8_NAMES, true);
    local.setUint16(12, FIXED_DATE, true);
    local.setUint32(14, checksum, true);
    local.setUint32(18, bytes.length, true); // compressed size: stored, so the same
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, nameBytes.length, true);
    header.set(nameBytes, 30);
    // Its entry in the central directory at the end.
    const entry = new Uint8Array(46 + nameBytes.length);
    const central = new DataView(entry.buffer);
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, ZIP_VERSION, true);
    central.setUint16(6, ZIP_VERSION, true);
    central.setUint16(8, UTF8_NAMES, true);
    central.setUint16(14, FIXED_DATE, true);
    central.setUint32(16, checksum, true);
    central.setUint32(20, bytes.length, true);
    central.setUint32(24, bytes.length, true);
    central.setUint16(28, nameBytes.length, true);
    central.setUint32(42, offset, true);
    entry.set(nameBytes, 46);
    body.push(header, bytes);
    directory.push(entry);
    offset += header.length + bytes.length;
  }
  // End of central directory: how many files, and where the directory is.
  const directorySize = directory.reduce((total, entry) => total + entry.length, 0);
  const end = new Uint8Array(22);
  const ending = new DataView(end.buffer);
  ending.setUint32(0, 0x06054b50, true);
  ending.setUint16(8, files.length, true);
  ending.setUint16(10, files.length, true);
  ending.setUint32(12, directorySize, true);
  ending.setUint32(16, offset, true);
  return new Blob([...body, ...directory, end], { type: 'application/zip' });
}
