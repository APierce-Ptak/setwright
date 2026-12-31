// A stand-in for Anthropic's sign-in tool (ant) in the end-to-end tests, run with Electron as Node.
// `auth login --no-browser` serves a pretend Anthropic page on this computer with an Approve link
// to the callback page, prints its address the way ant does, and waits for "<code>#<state>" on
// stdin; a right code writes a sign-in into ANTHROPIC_CONFIG_DIR. `auth logout` removes it.
import { createServer } from 'node:http';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CODE = 'test_code_123';
const STATE = 'state_abc';
const folder = process.env.ANTHROPIC_CONFIG_DIR;
const [command, action] = process.argv.slice(2);

if (command === 'auth' && action === 'logout') {
  rmSync(join(folder, 'credentials', 'default.json'), { force: true });
  process.exit(0);
}

const server = createServer((request, response) => {
  const page = request.url.startsWith('/oauth/code/callback')
    ? `<p id="code">${CODE}#${STATE}</p>`
    : `<a id="approve" href="/oauth/code/callback?app=anthropic-cli&code=${CODE}&state=${STATE}"
        >Approve</a>`;
  response.writeHead(200, { 'content-type': 'text/html' }).end(page);
});
server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  process.stderr.write(
    `Open this URL to authorize:\n\n  http://127.0.0.1:${port}/oauth/authorize?state=${STATE}\n\n`,
  );
});
process.stdin.setEncoding('utf8');
process.stdin.on('data', text => {
  if (text.trim() !== `${CODE}#${STATE}`) process.exit(1);
  mkdirSync(join(folder, 'credentials'), { recursive: true });
  mkdirSync(join(folder, 'configs'), { recursive: true });
  writeFileSync(join(folder, 'configs', 'default.json'), '{}');
  writeFileSync(join(folder, 'credentials', 'default.json'), '{}');
  process.exit(0);
});
