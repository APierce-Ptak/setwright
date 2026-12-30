// Runs every e2e/*.test.mjs in Electron, one at a time.  npm run e2e  (or: npm run e2e -- files)
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const electron = createRequire(import.meta.url)('electron'),
  dir = fileURLToPath(new URL('.', import.meta.url));
const only = process.argv.slice(2),
  tests = readdirSync(dir).filter(
    f => f.endsWith('.test.mjs') && (!only.length || only.some(o => f.includes(o))),
  );
let failed = 0;
for (const f of tests) {
  // A test may print "E2E NEXT <profile>" and exit: it is run again as phase 2, 3... with the same
  // profile (crash and relaunch).
  const t0 = Date.now();
  let out = '',
    r,
    phase = 1,
    env = { ...process.env, ELECTRON_ENABLE_LOGGING: '' };
  for (;;) {
    r = spawnSync(electron, [dir + f], {
      encoding: 'utf8',
      timeout: 150000,
      env: { ...env, E2E_PHASE: String(phase) },
    });
    const o = (r.stdout || '') + (r.stderr || '');
    out += o;
    const next = /E2E NEXT (.+)/.exec(o);
    if (!next || r.status !== 0 || phase > 5) break;
    env.E2E_PROFILE = next[1].trim();
    phase++;
  }
  const pass = r.status === 0 && /E2E PASS/.test(out);
  console.log(`${pass ? '✔' : '✖'} ${f} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  if (!pass) {
    failed++;
    console.log(
      out
        .split('\n')
        .filter(l => /E2E|Error|error/.test(l))
        .slice(0, 10)
        .map(l => '    ' + l)
        .join('\n') || '    exit ' + r.status,
    );
  }
}
console.log(`${tests.length - failed} of ${tests.length} passed`);
process.exit(failed ? 1 : 0);
