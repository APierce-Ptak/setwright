// Setstage desktop shell. Serves src/ at app://setstage/ in a locked-down window,
// and does everything that touches the computer: files, dialogs, keys.
import { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session, shell } from 'electron';
import { readFile, unlink, stat } from 'node:fs/promises';
import { unlinkSync } from 'node:fs';
import { join, resolve, sep, extname, basename } from 'node:path';
import { writeAtomic, readLimited, safeName, LIMIT, SAVE_EXT } from './files.mjs';
import * as keys from './keys.mjs';
import * as ai from './ai.mjs';
import { pdfToText } from './pdf.mjs';
import { repairPrompt, repairSchema, safeScene } from '../src/engine/repair.js';
import { checkScene } from '../src/engine/check.js';
import { clean } from '../src/engine/project.js';
import { planHtml } from '../src/engine/plan.js';
import { sheetsHtml } from '../src/engine/sheets.js';

const ORIGIN = 'app://setstage',
  DEV = !app.isPackaged,
  MAC = process.platform === 'darwin';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
// The page may load only its own files. It never reaches the internet; AI calls will go through
// this process.
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// The project state. The page sends its project as JSON after every change.
// baseline is the JSON as last opened or saved; anything different is unsaved.
let win = null,
  path = null,
  pending = null,
  latest = null,
  baseline = null,
  timer = null,
  closing = false;
const dirty = () => latest !== null && latest !== baseline;
const recoveryFile = () => join(app.getPath('userData'), 'recovery.json');
const docName = () => (path ? basename(path) : 'Untitled');
const title = () => {
  if (!win) return;
  win.setTitle(docName() + (dirty() ? ' •' : '') + ' - Setstage');
  win.setDocumentEdited?.(dirty());
};
const suggested = () => {
  let n = 'Untitled';
  try {
    n = String(JSON.parse(latest).name || n);
  } catch {}
  return safeName(n + ' project.json', 'Untitled project.json');
};

// ---------- serving the page ----------
const missing = () => new Response('Not found', { status: 404 });
async function serve(req) {
  const u = new URL(req.url);
  if (u.host !== 'setstage') return missing();
  const root = join(app.getAppPath(), 'src');
  let f;
  try {
    f = resolve(root, '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
  } catch {
    return missing();
  }
  if (!f.startsWith(root + sep)) return missing();
  try {
    return new Response(await readFile(f), {
      headers: {
        'content-type': TYPES[extname(f)] || 'application/octet-stream',
        'content-security-policy': CSP,
        'x-content-type-options': 'nosniff',
      },
    });
  } catch {
    return missing();
  }
}

// ---------- saving ----------
async function saveProject(as = false) {
  if (latest === null) return 'canceled';
  let p = path;
  if (as || !p) {
    const r = await dialog.showSaveDialog(win, {
      defaultPath: p || join(app.getPath('documents'), suggested()),
      filters: [{ name: 'Setstage project', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePath) return 'canceled';
    p = r.filePath;
  }
  const snap = latest;
  await writeAtomic(p, JSON.stringify(JSON.parse(snap), null, 1));
  path = p;
  baseline = snap;
  dropRecovery();
  title();
  return 'saved';
}
const menuSave = as =>
  saveProject(as).catch(e =>
    dialog.showErrorBox('Not saved', 'The project was not saved. ' + e.message),
  );

async function saveFile(name, bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length > LIMIT) throw Error('Nothing to save.');
  name = safeName(name, 'Setstage file');
  const ext = extname(name).slice(1).toLowerCase();
  if (!SAVE_EXT.includes(ext)) throw Error('That kind of file is not allowed.');
  const r = await dialog.showSaveDialog(win, {
    defaultPath: join(app.getPath('documents'), name),
    filters: [{ name: ext.toUpperCase() + ' file', extensions: [ext] }],
  });
  if (r.canceled || !r.filePath) return 'canceled';
  await writeAtomic(r.filePath, bytes, { backup: false });
  return 'saved';
}

async function openFile() {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [
      { name: 'Projects and scripts', extensions: ['json', 'pdf', 'fdx', 'fountain', 'txt'] },
    ],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  if (/\.pdf$/i.test(p)) {
    // A PDF script comes back as text. Errors come back as a code, because Electron drops error
    // details.
    if ((await stat(p)).size > LIMIT) return { name: basename(p), error: 'too_large' };
    try {
      pending = null;
      return { name: basename(p), text: await pdfToText(await readFile(p)) };
    } catch (e) {
      return { name: basename(p), error: /no text/.test(e.message) ? 'no_text' : 'unreadable' };
    }
  }
  const text = await readLimited(p, 20 * 1024 * 1024);
  pending = /\.json$/i.test(p) ? p : null;
  return { name: basename(p), text };
}

// ---------- recovery copy, written a moment after each unsaved change ----------
// Until the recovery copy from a crash has been offered, nothing may delete it: the page's first
// report
// at startup is "no unsaved changes", which used to wipe the copy before the offer could be made.
let recoveryChecked = false;
function schedule() {
  clearTimeout(timer);
  if (!dirty()) {
    if (recoveryChecked) dropRecovery();
    return;
  }
  timer = setTimeout(
    () =>
      writeAtomic(recoveryFile(), JSON.stringify({ path, json: latest, time: Date.now() }), {
        backup: false,
      }).catch(() => {}),
    1500,
  );
}
function dropRecovery() {
  clearTimeout(timer);
  unlink(recoveryFile()).catch(() => {});
}
function dropRecoverySync() {
  clearTimeout(timer);
  try {
    unlinkSync(recoveryFile());
  } catch {}
}
async function offerRecovery() {
  try {
    await askRecovery();
  } finally {
    recoveryChecked = true;
  }
}
async function askRecovery() {
  let r;
  try {
    r = JSON.parse(await readLimited(recoveryFile()));
  } catch {
    return;
  }
  if (typeof r?.json !== 'string') return dropRecovery();
  const when = Number.isFinite(r.time) ? new Date(r.time).toLocaleString() : 'your last session';
  const { response } = await dialog.showMessageBox(win, {
    type: 'question',
    buttons: ['Restore', 'Discard'],
    defaultId: 0,
    cancelId: 1,
    message: 'Setstage closed before your changes were saved.',
    detail: 'Restore the work from ' + when + '?',
  });
  if (response !== 0) return dropRecovery();
  path = typeof r.path === 'string' ? r.path : null;
  baseline = null;
  win.webContents.send('menu', 'restore', r.json);
}

// ---------- messages from the page: only from our own page in our own window ----------
const ours = e =>
  e.sender === win?.webContents && String(e.senderFrame?.url).startsWith(ORIGIN + '/');
const handle = (ch, fn) =>
  ipcMain.handle(ch, (e, ...a) => {
    if (!ours(e)) throw Error('denied');
    return fn(...a);
  });
const listen = (ch, fn) =>
  ipcMain.on(ch, (e, ...a) => {
    if (ours(e)) fn(...a);
  });
handle('file:save', saveFile);
handle('project:open', openFile);
handle('project:adopt', () => {
  path = pending;
  pending = null;
  title();
});
handle('project:save', as => saveProject(!!as));
handle('keys:set', keys.set);
handle('keys:has', keys.has);
handle('keys:clear', keys.clear);
listen('project:changed', (json, fresh) => {
  if (typeof json !== 'string' || json.length > LIMIT) return;
  latest = json;
  if (fresh) baseline = json;
  title();
  schedule();
});
listen('app:ready', () => offerRecovery());

// Script reading. The page sends script lines; this process builds the prompt, adds the key and
// calls the AI.
// The page never gets the key, and cannot use it to send anything but a set-drafting request.
// Answers come back as {ok, json} or {ok:false, code}, because Electron drops error details on the
// way to the page.
let reading = null;
// Developer builds only: SETSTAGE_AI_BASE_URL points AI requests at a local stand-in server for
// end-to-end tests.
// The packaged app ignores it, so it can never redirect a user's key.
const baseURL =
  DEV && /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.SETSTAGE_AI_BASE_URL || '')
    ? process.env.SETSTAGE_AI_BASE_URL
    : undefined;
handle('ai:draft', async (provider, rows, stage) => {
  if (!ai.PROVIDERS.includes(provider)) return { ok: false, code: 'bad_request' };
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 20000 ||
    rows.some(r => typeof r !== 'string')
  )
    return { ok: false, code: 'bad_request' };
  if (rows.reduce((a, r) => a + r.length + 1, 0) > ai.MAX_CHARS)
    return { ok: false, code: 'too_long' };
  const st = Array.isArray(stage) ? stage.map(Number) : [],
    size = [Math.min(Math.max(st[0] || 360, 120), 720), Math.min(Math.max(st[1] || 240, 96), 480)];
  let apiKey;
  try {
    apiKey = await keys.read(provider);
  } catch {
    return { ok: false, code: 'no_key' };
  }
  if (!apiKey) return { ok: false, code: 'no_key' };
  reading?.abort();
  const ctl = (reading = new AbortController());
  try {
    const json = await ai.draft({
      provider,
      apiKey,
      rows,
      stage: size,
      signal: ctl.signal,
      baseURL,
      progress: (part, parts) => win?.webContents.send('menu', 'progress', { part, parts }),
    });
    return { ok: true, json };
  } catch (e) {
    return { ok: false, code: ctl.signal.aborted ? 'canceled' : e.code || 'failed' };
  } finally {
    if (reading === ctl) reading = null;
  }
});
handle('ai:cancel', () => {
  reading?.abort();
});
// One repair round for a drafted scene. The page sends the scene; this process runs the checker,
// builds the prompt and asks the AI for moves. The page applies them and checks again.
handle('ai:repair', async (provider, scene, stage) => {
  if (!ai.PROVIDERS.includes(provider)) return { ok: false, code: 'bad_request' };
  const s = safeScene(scene),
    st = Array.isArray(stage) ? stage.map(Number) : [],
    size = [Math.min(Math.max(st[0] || 360, 120), 720), Math.min(Math.max(st[1] || 240, 96), 480)];
  if (!s || !s.pieces.length) return { ok: false, code: 'bad_request' };
  const problems = checkScene(s, size).filter(c => c.kind !== 'link');
  if (!problems.length) return { ok: true, json: { moves: [] } };
  let apiKey;
  try {
    apiKey = await keys.read(provider);
  } catch {
    return { ok: false, code: 'no_key' };
  }
  if (!apiKey) return { ok: false, code: 'no_key' };
  reading?.abort();
  const ctl = (reading = new AbortController());
  try {
    return {
      ok: true,
      json: await ai.askJSON({
        provider,
        apiKey,
        prompt: repairPrompt(s, size, problems),
        schema: repairSchema(),
        name: 'set_repair',
        signal: ctl.signal,
        baseURL,
      }),
    };
  } catch (e) {
    return { ok: false, code: ctl.signal.aborted ? 'canceled' : e.code || 'failed' };
  } finally {
    if (reading === ctl) reading = null;
  }
});

// Ground plans or build sheets as a PDF on 11 x 17. The page sends the project; this process cleans
// it,
// draws the sheets itself, and prints them in a hidden window with scripts and network off.
const PRINT = { plans: [planHtml, 'ground plans'], sheets: [sheetsHtml, 'build sheets'] };
handle('print:pdf', async (kind, project) => {
  if (!Object.hasOwn(PRINT, kind)) return 'error';
  const [draw, what] = PRINT[kind];
  let p;
  try {
    p = clean(project);
  } catch {
    return 'error';
  }
  const r = await dialog.showSaveDialog(win, {
    defaultPath: join(app.getPath('documents'), safeName(`${p.name} ${what}.pdf`, `${what}.pdf`)),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (r.canceled || !r.filePath) return 'canceled';
  const w = new BrowserWindow({
    show: false,
    width: 1632,
    height: 1056,
    webPreferences: {
      javascript: false,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      images: false,
    },
  });
  try {
    await w.loadURL(
      'data:text/html;charset=utf-8;base64,' + Buffer.from(draw(p)).toString('base64'),
    );
    const pdf = await w.webContents.printToPDF({
      pageSize: { width: 17, height: 11 },
      margins: { marginType: 'none' },
      printBackground: true,
    });
    await writeAtomic(r.filePath, pdf, { backup: false });
    return 'saved';
  } finally {
    w.destroy();
  }
});

// ---------- window and menu ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 560,
    title: 'Setstage',
    backgroundColor: '#1d1c1c',
    show: false,
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      devTools: DEV,
    },
  });
  win.once('ready-to-show', () => win.show());
  // the title shows the file name, not the page's own title
  win.on('page-title-updated', e => e.preventDefault());
  win.on('close', e => {
    if (closing) return;
    if (!dirty()) {
      dropRecoverySync();
      return;
    }
    e.preventDefault();
    dialog
      .showMessageBox(win, {
        type: 'warning',
        buttons: ['Save', "Don't save", 'Cancel'],
        defaultId: 0,
        cancelId: 2,
        message: 'Save changes to ' + docName() + '?',
        detail: "If you don't save, your changes since the last save are lost.",
      })
      .then(async ({ response }) => {
        if (response === 2) return;
        if (response === 0) {
          try {
            if ((await saveProject()) !== 'saved') return;
          } catch (err) {
            dialog.showErrorBox('Not saved', 'The project was not saved. ' + err.message);
            return;
          }
        }
        dropRecoverySync();
        closing = true;
        win.close();
      });
  });
  win.on('closed', () => {
    win = null;
    closing = false;
    latest = baseline = path = null;
  });
  win.loadURL(ORIGIN + '/index.html');
}

function buildMenu() {
  const send = c => win?.webContents.send('menu', c);
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(MAC ? [{ role: 'appMenu' }] : []),
      {
        label: 'File',
        submenu: [
          { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: () => send('open') },
          { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => menuSave(false) },
          { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => menuSave(true) },
          { type: 'separator' },
          MAC ? { role: 'close' } : { role: 'quit', label: 'Exit' },
        ],
      },
      // No undo or redo here: Ctrl+Z belongs to the set's own undo.
      {
        label: 'Edit',
        submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }],
      },
      {
        label: 'View',
        submenu: [
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { type: 'separator' },
          { role: 'togglefullscreen' },
          ...(DEV ? [{ type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }] : []),
        ],
      },
    ]),
  );
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  // No navigation, no pop-up windows, no embedded pages. Web links open in the normal browser.
  app.on('web-contents-created', (_, wc) => {
    wc.on('will-navigate', e => e.preventDefault());
    wc.on('will-redirect', e => e.preventDefault());
    wc.on('will-attach-webview', e => e.preventDefault());
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\//i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
  });
  app.whenReady().then(() => {
    const s = session.defaultSession;
    // Deny every browser permission except writing to the clipboard ("Copy for a spreadsheet").
    const okPerm = p => p === 'clipboard-sanitized-write';
    s.setPermissionRequestHandler((_, p, cb) => cb(okPerm(p)));
    s.setPermissionCheckHandler((_, p) => okPerm(p));
    s.webRequest.onBeforeRequest((d, cb) =>
      cb({ cancel: !/^(app|devtools|blob|data):/i.test(d.url) }),
    );
    protocol.handle('app', serve);
    buildMenu();
    createWindow();
    app.on('activate', () => {
      if (!win) createWindow();
    });
  });
  app.on('window-all-closed', () => app.quit());
}
