// AI service keys, encrypted by the operating system's key store.
// Main process only. The page can set, check or clear a key, but never read one back.
import { app, safeStorage } from 'electron';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeAtomic } from './files.mjs';

const PROVIDERS = ['anthropic', 'openai'],
  file = () => join(app.getPath('userData'), 'keys.json');
const check = p => {
  if (!PROVIDERS.includes(p)) throw Error('Unknown AI service.');
};
async function load() {
  try {
    const j = JSON.parse(await readFile(file(), 'utf8'));
    return j && typeof j === 'object' ? j : {};
  } catch {
    return {};
  }
}
const keep = all => writeAtomic(file(), JSON.stringify(all), { backup: false });

export async function set(p, key) {
  check(p);
  if (typeof key !== 'string' || !key.trim() || key.length > 400)
    throw Error('That key does not look right.');
  // On Linux without a key ring, Electron falls back to a fixed password. That is not real
  // encryption, so refuse.
  if (
    !safeStorage.isEncryptionAvailable() ||
    safeStorage.getSelectedStorageBackend?.() === 'basic_text'
  )
    throw Error('This computer cannot store the key securely.');
  const all = await load();
  all[p] = safeStorage.encryptString(key.trim()).toString('base64');
  await keep(all);
}
export async function has(p) {
  check(p);
  return typeof (await load())[p] === 'string';
}
export async function clear(p) {
  check(p);
  const all = await load();
  delete all[p];
  await keep(all);
}
// For the AI layer in the main process. Never expose this to the page.
export async function read(p) {
  check(p);
  const v = (await load())[p];
  return typeof v === 'string' ? safeStorage.decryptString(Buffer.from(v, 'base64')) : null;
}
