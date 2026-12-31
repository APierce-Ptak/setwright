// Download Anthropic's sign-in tool (the `ant` CLI, Apache-2.0) for "Sign in with Claude" into
// vendor/ant/, checked against a pinned checksum. The installer ships it from there; it is not kept
// in git. Run by `npm run dist:win`, or by hand: node tools/fetch-ant.mjs
// To move to a newer release, change VERSION and SHA256 to the values in its checksums file on
// https://github.com/anthropics/anthropic-cli/releases, and test the sign-in again.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  copyFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const VERSION = '2.24.0';
const ASSET = `ant_${VERSION}_windows_amd64.zip`;
const SHA256 = '5a09a9a1cab197ef3f171223a1534e0812cae797bd0f039f2f06ecb439616377';
const URL = `https://github.com/anthropics/anthropic-cli/releases/download/v${VERSION}/${ASSET}`;
const TARGET = join(import.meta.dirname, '..', 'vendor', 'ant');

const versionFile = join(TARGET, 'VERSION');
if (existsSync(versionFile) && readFileSync(versionFile, 'utf8').trim() === VERSION) {
  console.log(`ant ${VERSION} is already in vendor/ant.`);
  process.exit(0);
}

const response = await fetch(URL);
if (!response.ok) {
  console.error(`Could not download ${URL} (HTTP ${response.status}). Check the connection.`);
  process.exit(1);
}
const zip = Buffer.from(await response.arrayBuffer());
const actual = createHash('sha256').update(zip).digest('hex');
if (actual !== SHA256) {
  console.error(`Checksum mismatch for ${ASSET}: expected ${SHA256}, got ${actual}. Not used.`);
  process.exit(1);
}

// Unpacked in a fresh folder of its own, then only the program and its licenses are kept.
const work = mkdtempSync(join(tmpdir(), 'ant-'));
writeFileSync(join(work, ASSET), zip);
// Windows' own tar reads zip files; the GNU tar some shells put first on the path does not.
const tar =
  process.platform === 'win32'
    ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar';
execFileSync(tar, ['-xf', ASSET], { cwd: work });
mkdirSync(TARGET, { recursive: true });
for (const file of ['ant.exe', 'LICENSE', 'LICENSE-MIT'])
  copyFileSync(join(work, file), join(TARGET, file));
writeFileSync(versionFile, VERSION + '\n');
console.log(`ant ${VERSION} checked and saved to vendor/ant.`);
