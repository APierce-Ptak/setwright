import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowedInPopup,
  authorizeUrlFrom,
  codeFromCallback,
  pastedCode,
} from '../desktop/signin-rules.mjs';

const AUTHORIZE =
  'https://platform.claude.com/oauth/authorize?client_id=abc&code_challenge=xyz&state=s1';

test('the sign-in page is found in the tool output', () => {
  const output = `Creating profile "default".\nOpen this URL to authorize:\n\n  ${AUTHORIZE}\n\nAfter...`;
  assert.equal(authorizeUrlFrom(output), AUTHORIZE);
  assert.equal(authorizeUrlFrom('no address here'), null);
  // Only secure pages, or a page on this computer (the test stand-in).
  assert.equal(authorizeUrlFrom('http://evil.example/oauth/authorize?x=1'), null);
  assert.equal(
    authorizeUrlFrom('http://127.0.0.1:5000/oauth/authorize?x=1'),
    'http://127.0.0.1:5000/oauth/authorize?x=1',
  );
});

test('the code and check value are read from the callback page address', () => {
  const callback = 'https://platform.claude.com/oauth/code/callback?app=anthropic-cli';
  assert.equal(codeFromCallback(`${callback}&code=c0de_1&state=s1`), 'c0de_1#s1');
  assert.equal(codeFromCallback(`${callback}&code=c0de_1`), 'c0de_1');
  assert.equal(codeFromCallback(callback), null, 'no code yet');
  assert.equal(codeFromCallback(`${AUTHORIZE}&code=x`), null, 'not the callback page');
  assert.equal(codeFromCallback('http://evil.example/oauth/code/callback?code=x'), null);
  assert.equal(codeFromCallback('not an address'), null);
});

test('a code that could carry anything else to the tool is refused', () => {
  const callback = 'https://platform.claude.com/oauth/code/callback?code=';
  assert.equal(codeFromCallback(callback + encodeURIComponent('abc\nexit')), null);
  assert.equal(codeFromCallback(callback + encodeURIComponent('a b')), null);
});

test('the pop-up opens secure pages and this computer only', () => {
  assert.ok(allowedInPopup(AUTHORIZE));
  assert.ok(allowedInPopup('https://accounts.google.com/o/oauth2/auth'));
  assert.ok(allowedInPopup('http://localhost:8000/x'));
  assert.ok(!allowedInPopup('http://example.com/'));
  assert.ok(!allowedInPopup('file:///C:/Windows/win.ini'));
  assert.ok(!allowedInPopup('app://setstage/index.html'));
  assert.ok(!allowedInPopup('javascript:alert(1)'));
});

test('a pasted code is one line of plain token characters', () => {
  assert.equal(pastedCode('  abc_123#st-ate.9~ \n'), 'abc_123#st-ate.9~');
  assert.equal(pastedCode('abc'), 'abc');
  assert.equal(pastedCode('abc\ndef'), null);
  assert.equal(pastedCode('a#b#c'), null);
  assert.equal(pastedCode(''), null);
  assert.equal(pastedCode('x'.repeat(2001)), null);
});
