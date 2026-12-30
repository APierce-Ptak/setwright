// File helpers for the desktop app. Plain Node with no Electron, so the tests can run them.
import { open, rename, copyFile, unlink, stat, readFile } from 'node:fs/promises';
import { dirname, basename, join } from 'node:path';

export const LIMIT = 50 * 1024 * 1024; // largest file we read or write: 50 MB
export const SAVE_EXT = ['json', 'zip', 'csv', 'png', 'dxf', 'glb', 'obj', 'txt', 'fountain'];
const wait = ms => new Promise(r => setTimeout(r, ms));

// Write to a temporary file, flush it to disk, then swap it in. A crash mid-save leaves the old
// file whole.
// With backup on, the previous version is kept as name.bak.
export async function writeAtomic(path, data, { backup = true } = {}) {
  const tmp = join(dirname(path), '.' + basename(path) + '.' + process.pid + '.tmp');
  const handle = await open(tmp, 'w');
  try {
    await handle.writeFile(data);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    if (backup)
      try {
        await copyFile(path, path + '.bak');
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
    // Windows can briefly lock a file (antivirus, search indexer), so retry the swap a few times.
    for (let i = 0; ; i++) {
      try {
        await rename(tmp, path);
        break;
      } catch (e) {
        if (i >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
        await wait(100 * (i + 1));
      }
    }
  } catch (e) {
    await unlink(tmp).catch(() => {}); // tidy up if we can; the real error goes on below
    throw e;
  }
}

export async function readLimited(path, max = LIMIT) {
  if ((await stat(path)).size > max) throw Error('That file is too large.');
  return readFile(path, 'utf8');
}

// A file name suggested by the page. Strip anything that could act as a path or is illegal on
// Windows.
export function safeName(name, fallback = 'Untitled') {
  let cleaned = String(name ?? '')
    // Control characters are stripped on purpose.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, '')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, 120);
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(cleaned)) cleaned = '_' + cleaned;
  return cleaned || fallback;
}
