// The page is locked down: no Node, no internet, no files outside src/, no key reading.
import { run, ok, eq, wait, opened } from './harness.mjs';
await run(
  async ({ w, js }) => {
    const p = await js(
      `({bridge:Object.keys(window.setstage||{}).sort(),req:typeof require,proc:typeof process,keys:Object.keys(window.setstage.keys)})`,
    );
    eq(p.req, 'undefined', 'no require in the page');
    eq(p.proc, 'undefined', 'no process in the page');
    ok(!p.keys.includes('read'), 'the page cannot read keys');
    eq(
      await js(`fetch('https://example.com').then(()=>'reached',()=>'blocked')`),
      'blocked',
      'internet blocked',
    );
    eq(
      await js(`fetch('app://setstage/%2e%2e/package.json').then(r=>r.status)`),
      404,
      'no files outside src',
    );
    eq(
      await js(`fetch('app://setstage/engine/units.js').then(r=>r.status)`),
      200,
      'own files load',
    );
    ok(
      await js(
        `fetch('app://setstage/index.html').then(r=>/default-src 'none'/.test(r.headers.get('content-security-policy')))`,
      ),
      'content security policy sent',
    );
    eq(await js(`window.open('https://example.com')===null`), true, 'pop-ups blocked');
    eq(opened, ['https://example.com/'], 'web links handed to the normal browser (recorded only)');
    const before = w.webContents.getURL();
    await js(`location.href='https://example.com'`).catch(() => {});
    await wait(300);
    eq(w.webContents.getURL(), before, 'navigation blocked');
  },
  { allow: /Content Security Policy|Refused to connect|Failed to fetch/ },
);
