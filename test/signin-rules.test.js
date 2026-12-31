import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeUrlFrom } from '../desktop/signin-rules.mjs';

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
