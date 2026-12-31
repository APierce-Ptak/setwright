// "Sign in with Claude": the person signs in to their Anthropic account in their own web browser,
// with no key to copy, and Setwright carries on by itself when they are done. Anthropic's own
// sign-in tool (the `ant` CLI, Apache-2.0, shipped with the app) does the sign-in: it waits on a
// port of this computer for the browser to come back, and keeps the result in Setwright's own
// settings folder, apart from any other Anthropic tools on the computer. The person's real browser
// is used because Google refuses to sign anyone in inside a window embedded in an app.
// Main process only: the page can start or cancel a sign-in, ask whether it is signed in, and sign
// out.
import { shell } from 'electron';
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { authorizeUrlFrom } from './signin-rules.mjs';

export const PROFILE = 'default';
const SIGN_IN_MINUTES = 10;

let settingsFolder = '';
let current = null; // the sign-in in progress: { child, authorizeUrl, output, done, finish }

// Where the sign-in is kept: a folder of Setwright's own. The Anthropic library reads
// ANTHROPIC_CONFIG_DIR, so this process's AI requests find the sign-in there too.
export function useSettingsFolder(folder) {
  settingsFolder = folder;
  process.env.ANTHROPIC_CONFIG_DIR = folder;
}

export const isSignedIn = () => existsSync(join(settingsFolder, 'credentials', `${PROFILE}.json`));

// Start a sign-in: the tool waits for the browser on a free port, and the sign-in page opens in
// the person's browser. A second press opens the page again. Resolves 'signed-in', 'canceled',
// 'timeout', 'no-tool' (the tool is missing) or 'error'.
export async function signIn() {
  if (current) {
    openInBrowser();
    return current.done;
  }
  const attempt = { authorizeUrl: null, output: '' };
  current = attempt;
  const port = await freePort();
  const [command, args, env] = antCommand([
    'auth',
    'login',
    // --no-browser with a port: the tool prints the page and waits for the browser to come back to
    // that port, so Setwright opens the page itself.
    '--no-browser',
    '--callback-port',
    String(port),
    '--timeout',
    `${SIGN_IN_MINUTES}m`,
  ]);
  const child = spawn(command, args, { env: childEnv(env), windowsHide: true });
  attempt.child = child;
  attempt.done = new Promise(resolve => {
    const timer = setTimeout(() => attempt.finish('timeout'), SIGN_IN_MINUTES * 60 * 1000 + 5000);
    attempt.finish = result => {
      if (current !== attempt) return;
      current = null;
      clearTimeout(timer);
      if (child.exitCode === null) child.kill();
      resolve(result);
    };
  });
  const read = chunk => {
    attempt.output = (attempt.output + chunk).slice(-20000);
    if (attempt.authorizeUrl) return;
    attempt.authorizeUrl = authorizeUrlFrom(attempt.output);
    if (attempt.authorizeUrl) openInBrowser();
  };
  child.stdout.on('data', read);
  child.stderr.on('data', read);
  child.on('error', error => attempt.finish(error.code === 'ENOENT' ? 'no-tool' : 'error'));
  child.on('exit', code => {
    if (code !== 0 && current === attempt)
      console.error('Sign-in tool stopped:', attempt.output.slice(-500));
    attempt.finish(code === 0 && isSignedIn() ? 'signed-in' : 'error');
  });
  return attempt.done;
}

// Open the sign-in page in the person's browser (again, if they closed the tab).
export function openInBrowser() {
  if (!current?.authorizeUrl) return false;
  shell.openExternal(current.authorizeUrl);
  return true;
}

export function cancelSignIn() {
  current?.finish('canceled');
}

// Sign out: the tool revokes the sign-in with Anthropic and removes it. If it cannot reach
// Anthropic, the sign-in is still removed from this computer.
export async function signOut() {
  if (!isSignedIn()) return 'signed-out';
  const [command, args, env] = antCommand(['auth', 'logout']);
  const revoked = await new Promise(resolve => {
    const child = spawn(command, args, { env: childEnv(env), windowsHide: true });
    child.on('error', () => resolve(false));
    child.on('exit', code => resolve(code === 0));
  });
  if (isSignedIn()) rmSync(join(settingsFolder, 'credentials', `${PROFILE}.json`), { force: true });
  return revoked ? 'signed-out' : 'removed-here';
}

// A port on this computer that nothing is using right now, for the browser to come back to.
function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// The tool to run: shipped with the installed app, or in vendor/ when run from source (fetched by
// tools/fetch-ant.mjs). SETWRIGHT_ANT names a stand-in for the end-to-end tests, run as Node.
function antCommand(args) {
  const standIn = process.env.SETWRIGHT_ANT;
  if (standIn) return [process.execPath, [standIn, ...args], { ELECTRON_RUN_AS_NODE: '1' }];
  const installed = join(process.resourcesPath || '', 'ant', 'ant.exe');
  const fromSource = join(import.meta.dirname, '..', 'vendor', 'ant', 'ant.exe');
  return [existsSync(installed) ? installed : fromSource, args, {}];
}

// The tool's environment: Setwright's folder, and nothing that would send the sign-in elsewhere
// (a proxy address) or make the tool use another credential.
function childEnv(extra) {
  const env = { ...process.env, ...extra, ANTHROPIC_CONFIG_DIR: settingsFolder };
  for (const name of [
    'ANTHROPIC_BASE_URL',
    'ANTHROPIC_API_KEY',
    'ANTHROPIC_AUTH_TOKEN',
    'ANTHROPIC_PROFILE',
  ])
    delete env[name];
  return env;
}
