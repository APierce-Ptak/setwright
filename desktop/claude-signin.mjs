// "Sign in with Claude": the person signs in to their Anthropic account in a pop-up window, with no
// key to copy. Anthropic's own sign-in tool (the `ant` CLI, Apache-2.0, shipped with the app) does
// the sign-in and keeps the result in Setwright's own settings folder, apart from any other
// Anthropic tools on the computer. The pop-up shows Anthropic's real pages in a private session;
// when Anthropic's callback page opens, its code goes to the tool, which checks it. Main process
// only: the page can start a sign-in, ask whether it is signed in, and sign out.
import { BrowserWindow, session, shell } from 'electron';
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { allowedInPopup, authorizeUrlFrom, codeFromCallback, pastedCode } from './signin-rules.mjs';

export const PROFILE = 'default';
// No "persist:" prefix: the pop-up's cookies live in memory and are gone when the app closes.
const PARTITION = 'claude-signin';
const SIGN_IN_MINUTES = 10;

let settingsFolder = '';
let current = null; // the sign-in in progress: { child, popup, authorizeUrl, finish }

// Where the sign-in is kept: a folder of Setwright's own. The Anthropic library reads
// ANTHROPIC_CONFIG_DIR, so this process's AI requests find the sign-in there too.
export function useSettingsFolder(folder) {
  settingsFolder = folder;
  process.env.ANTHROPIC_CONFIG_DIR = folder;
}

export const isSignedIn = () => existsSync(join(settingsFolder, 'credentials', `${PROFILE}.json`));

// Start a sign-in, or bring the open pop-up forward. Resolves 'signed-in', 'canceled',
// 'timeout', 'no-tool' (the tool is missing) or 'error'.
export function signIn(parent) {
  if (current) {
    current.popup?.focus();
    return current.done;
  }
  const [command, args, env] = antCommand(['auth', 'login', '--no-browser']);
  const child = spawn(command, args, { env: childEnv(env), windowsHide: true });
  const attempt = { child, popup: null, authorizeUrl: null, output: '' };
  current = attempt;
  attempt.done = new Promise(resolve => {
    const timer = setTimeout(() => attempt.finish('timeout'), SIGN_IN_MINUTES * 60 * 1000);
    attempt.finish = result => {
      if (current !== attempt) return;
      current = null;
      clearTimeout(timer);
      if (child.exitCode === null) child.kill();
      if (attempt.popup && !attempt.popup.isDestroyed()) attempt.popup.destroy();
      resolve(result);
    };
  });
  const read = chunk => {
    attempt.output = (attempt.output + chunk).slice(-20000);
    if (attempt.authorizeUrl) return;
    attempt.authorizeUrl = authorizeUrlFrom(attempt.output);
    if (attempt.authorizeUrl) attempt.popup = openPopup(parent, attempt);
  };
  child.stdout.on('data', read);
  child.stderr.on('data', read);
  child.on('error', error => attempt.finish(error.code === 'ENOENT' ? 'no-tool' : 'error'));
  child.on('exit', code => {
    if (code !== 0) console.error('Sign-in tool stopped:', attempt.output.slice(-500));
    attempt.finish(code === 0 && isSignedIn() ? 'signed-in' : 'error');
  });
  return attempt.done;
}

// The fallback when signing in cannot finish in the pop-up (for example, a link sent by email
// opens the person's own browser): the same page in their browser, and the code they paste.
export function openInBrowser() {
  if (!current?.authorizeUrl?.startsWith('https://')) return false;
  shell.openExternal(current.authorizeUrl);
  return true;
}

export function submitCode(text) {
  const code = pastedCode(text);
  if (!current || !code) return false;
  current.child.stdin.write(code + '\n');
  return true;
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

// Whether a window's contents belong to the sign-in pop-up, which follows its own rules instead
// of the app's (the app's windows open nothing from the internet).
export const isSignInContents = contents => contents.session === signInSession();

// The pop-up's rules: secure pages only, no new windows, no downloads, no browser permissions.
export function guardSignInContents(contents) {
  const block = (event, url) => {
    if (!allowedInPopup(url)) event.preventDefault();
  };
  contents.on('will-navigate', block);
  contents.on('will-redirect', block);
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    // A sign-in step that asks for a new window opens in the pop-up instead.
    if (allowedInPopup(url)) contents.loadURL(url);
    return { action: 'deny' };
  });
}

function openPopup(parent, attempt) {
  const popup = new BrowserWindow({
    parent,
    width: 500,
    height: 760,
    title: 'Sign in with Claude',
    show: false, // shown once Anthropic's page is ready, not as an empty window
    autoHideMenuBar: true,
    webPreferences: {
      partition: PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  // Each address the pop-up reaches is checked: Anthropic's callback page carries the code.
  const passCode = url => {
    const code = codeFromCallback(url);
    if (code && current === attempt) attempt.child.stdin.write(code + '\n');
  };
  popup.webContents.on('did-navigate', (_, url) => passCode(url));
  popup.webContents.on('did-redirect-navigation', event => passCode(event.url));
  popup.on('closed', () => {
    attempt.popup = null;
    attempt.finish('canceled');
  });
  popup.once('ready-to-show', () => popup.show());
  popup.loadURL(attempt.authorizeUrl);
  return popup;
}

let preparedSession = null;
function signInSession() {
  if (preparedSession) return preparedSession;
  preparedSession = session.fromPartition(PARTITION);
  preparedSession.setPermissionRequestHandler((_, __, answer) => answer(false));
  preparedSession.setPermissionCheckHandler(() => false);
  preparedSession.on('will-download', event => event.preventDefault());
  return preparedSession;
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
