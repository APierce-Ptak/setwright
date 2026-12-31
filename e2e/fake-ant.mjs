// A stand-in for Anthropic's sign-in tool (ant) in the end-to-end tests, run with Electron as Node.
// `auth login --no-browser --callback-port <port>` waits for the browser on that port, as ant does,
// and serves a pretend Anthropic page whose Approve link goes back there with a code and state; a
// right code writes a sign-in into ANTHROPIC_CONFIG_DIR. `auth logout` removes it.
import { createServer } from 'node:http';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CODE = 'test_code_123';
const STATE = 'state_abc';
const folder = process.env.ANTHROPIC_CONFIG_DIR;
const args = process.argv.slice(2);

if (args[0] === 'auth' && args[1] === 'logout') {
  rmSync(join(folder, 'credentials', 'default.json'), { force: true });
  process.exit(0);
}

const callbackPort = Number(args[args.indexOf('--callback-port') + 1]);
const callback = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const right = url.searchParams.get('code') === CODE && url.searchParams.get('state') === STATE;
  response.writeHead(right ? 200 : 400).end(right ? 'Authorized' : 'Wrong code');
  if (!right) process.exit(1);
  mkdirSync(join(folder, 'credentials'), { recursive: true });
  mkdirSync(join(folder, 'configs'), { recursive: true });
  writeFileSync(join(folder, 'configs', 'default.json'), '{}');
  writeFileSync(join(folder, 'credentials', 'default.json'), '{}');
  process.exit(0);
});
callback.listen(callbackPort, '127.0.0.1');

const page = createServer((request, response) => {
  const back = `http://localhost:${callbackPort}/callback?code=${CODE}&state=${STATE}`;
  response
    .writeHead(200, { 'content-type': 'text/html' })
    .end(`<a id="approve" href="${back}">ok</a>`);
});
page.listen(0, '127.0.0.1', () => {
  const { port } = page.address();
  process.stderr.write(
    `Authorization URL (open on the machine where your SSH session originates):\n\n` +
      `  http://127.0.0.1:${port}/oauth/authorize?state=${STATE}\n\n`,
  );
});
