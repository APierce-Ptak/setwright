// Setwright desktop shell. Serves src/ at app://setstage/ in a locked-down window,
// and does everything that touches the computer: files, dialogs, keys.
import { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session, shell } from 'electron';
import { readFile, unlink, stat } from 'node:fs/promises';
import { unlinkSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import { writeAtomic, readLimited, safeName, LIMIT, SAVE_EXT } from './files.mjs';
import * as keys from './keys.mjs';
import * as signin from './claude-signin.mjs';
import * as ai from './ai.mjs';
import { pdfToText } from './pdf.mjs';
import { repairPrompt, repairSchema, safeScene } from '../src/engine/repair.js';
import { checkScene } from '../src/engine/check.js';
import { clean } from '../src/engine/project.js';
import { planHtml } from '../src/engine/plan.js';
import { sheetsHtml } from '../src/engine/sheets.js';
import { propsTableHtml } from '../src/engine/props-table.js';
import { serve } from './serve.mjs';

const ORIGIN = 'app://setstage',
  IS_DEV = !app.isPackaged,
  IS_MAC = process.platform === 'darwin';
// The app was called Setstage; its settings folder (the saved API key, recovery copies) keeps that
// name, so renaming the app loses nothing. Only when no one chose a folder (tests use a throwaway
// profile, and must never touch the person's own).
const ownFolder = join(app.getPath('appData'), app.getName());
if (app.getPath('userData') === ownFolder)
  app.setPath('userData', join(app.getPath('appData'), 'Setstage'));

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// The project state. The page sends its project as JSON after every change.
// baseline is the JSON as last opened or saved; anything different is unsaved.
let mainWindow = null,
  projectPath = null,
  openedPath = null,
  latestJson = null,
  savedJson = null,
  recoveryTimer = null,
  closingNow = false;
const hasUnsavedChanges = () => latestJson !== null && latestJson !== savedJson;
const recoveryFile = () => join(app.getPath('userData'), 'recovery.json');
signin.useSettingsFolder(join(app.getPath('userData'), 'anthropic'));
const documentName = () => (projectPath ? basename(projectPath) : 'Untitled');
const updateTitle = () => {
  if (!mainWindow) return;
  mainWindow.setTitle(documentName() + (hasUnsavedChanges() ? ' •' : '') + ' - Setwright');
  mainWindow.setDocumentEdited?.(hasUnsavedChanges());
};
const suggestedFileName = () => {
  let n = 'Untitled';
  try {
    n = String(JSON.parse(latestJson).name || n);
  } catch {
    // No readable name yet: suggest Untitled.
  }
  return safeName(n + ' project.json', 'Untitled project.json');
};

// ---------- saving ----------
async function saveProject(as = false) {
  if (latestJson === null) return 'canceled';
  let p = projectPath;
  if (as || !p) {
    const r = await dialog.showSaveDialog(mainWindow, {
      defaultPath: p || join(app.getPath('documents'), suggestedFileName()),
      filters: [{ name: 'Setwright project', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePath) return 'canceled';
    p = r.filePath;
  }
  const snap = latestJson;
  await writeAtomic(p, JSON.stringify(JSON.parse(snap), null, 1));
  projectPath = p;
  savedJson = snap;
  dropRecovery();
  updateTitle();
  return 'saved';
}
const menuSave = as =>
  saveProject(as).catch(e =>
    dialog.showErrorBox('Not saved', 'The project was not saved. ' + e.message),
  );

async function saveFile(name, bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length > LIMIT) throw Error('Nothing to save.');
  name = safeName(name, 'Setwright file');
  const ext = extname(name).slice(1).toLowerCase();
  if (!SAVE_EXT.includes(ext)) throw Error('That kind of file is not allowed.');
  const r = await dialog.showSaveDialog(mainWindow, {
    defaultPath: join(app.getPath('documents'), name),
    filters: [{ name: ext.toUpperCase() + ' file', extensions: [ext] }],
  });
  if (r.canceled || !r.filePath) return 'canceled';
  await writeAtomic(r.filePath, bytes, { backup: false });
  return 'saved';
}

async function openFile() {
  const r = await dialog.showOpenDialog(mainWindow, {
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
      openedPath = null;
      return { name: basename(p), text: await pdfToText(await readFile(p)) };
    } catch (e) {
      return { name: basename(p), error: /no text/.test(e.message) ? 'no_text' : 'unreadable' };
    }
  }
  const text = await readLimited(p, 20 * 1024 * 1024);
  openedPath = /\.json$/i.test(p) ? p : null;
  return { name: basename(p), text };
}

// ---------- recovery copy, written a moment after each unsaved change ----------
// Until the recovery copy from a crash has been offered, nothing may delete it: the page's first
// report
// at startup is "no unsaved changes", which used to wipe the copy before the offer could be made.
let recoveryChecked = false;
function schedule() {
  clearTimeout(recoveryTimer);
  if (!hasUnsavedChanges()) {
    if (recoveryChecked) dropRecovery();
    return;
  }
  recoveryTimer = setTimeout(
    () =>
      writeAtomic(
        recoveryFile(),
        JSON.stringify({ path: projectPath, json: latestJson, time: Date.now() }),
        {
          backup: false,
        },
      ).catch(reportRecoveryFailure),
    1500,
  );
}
// If the recovery copy cannot be written, crash protection is off: say so once, so the person
// saves more often, rather than letting them believe their work is protected.
let recoveryFailureReported = false;
function reportRecoveryFailure() {
  if (recoveryFailureReported) return;
  recoveryFailureReported = true;
  mainWindow?.webContents.send(
    'menu',
    'notice',
    'Crash protection is off: the recovery copy could not be written. Save your work often.',
  );
}
function dropRecovery() {
  clearTimeout(recoveryTimer);
  unlink(recoveryFile()).catch(() => {}); // already gone is fine
}
function dropRecoverySync() {
  clearTimeout(recoveryTimer);
  try {
    unlinkSync(recoveryFile());
  } catch {
    // Already gone is fine.
  }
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
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'question',
    buttons: ['Restore', 'Discard'],
    defaultId: 0,
    cancelId: 1,
    message: 'Setwright closed before your changes were saved.',
    detail: 'Restore the work from ' + when + '?',
  });
  if (response !== 0) return dropRecovery();
  projectPath = typeof r.path === 'string' ? r.path : null;
  savedJson = null;
  mainWindow.webContents.send('menu', 'restore', r.json);
}

// ---------- messages from the page: only from our own page in our own window ----------
const isFromOurPage = e =>
  e.sender === mainWindow?.webContents && String(e.senderFrame?.url).startsWith(ORIGIN + '/');
const handle = (ch, fn) =>
  ipcMain.handle(ch, (e, ...a) => {
    if (!isFromOurPage(e)) throw Error('denied');
    return fn(...a);
  });
const listen = (ch, fn) =>
  ipcMain.on(ch, (e, ...a) => {
    if (isFromOurPage(e)) fn(...a);
  });
handle('file:save', saveFile);
handle('project:open', openFile);
handle('project:adopt', () => {
  projectPath = openedPath;
  openedPath = null;
  updateTitle();
});
handle('project:save', as => saveProject(!!as));
handle('keys:set', keys.set);
handle('keys:has', keys.has);
handle('keys:clear', keys.clear);
handle('signin:start', () => signin.signIn(mainWindow));
handle('signin:status', () => signin.isSignedIn());
handle('signin:out', () => signin.signOut());
handle('signin:browser', () => signin.openInBrowser());
handle('signin:code', text => signin.submitCode(String(text)));
listen('project:changed', (json, fresh) => {
  if (typeof json !== 'string' || json.length > LIMIT) return;
  latestJson = json;
  if (fresh) savedJson = json;
  updateTitle();
  schedule();
});
listen('app:ready', () => offerRecovery());

// Script reading. The page sends script lines; this process builds the prompt, adds the key and
// calls the AI.
// The page never gets the key, and cannot use it to send anything but a set-drafting request.
// Answers come back as {ok, json} or {ok:false, code}, because Electron drops error details on the
// way to the page.
// ---------- script reading with the person's own key ----------
// The page sends only script lines or a scene; this process builds every prompt itself and adds
// the key, so the page can never send its own prompt with the person's key.

let currentRequest = null; // the AbortController of the AI request in progress, if any
const MAX_ROWS = 20000;

// Developer builds only: SETSTAGE_AI_BASE_URL points AI requests at a local stand-in server for
// end-to-end tests. The packaged app ignores it, so it can never redirect a user's key.
const baseURL =
  IS_DEV && /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.SETSTAGE_AI_BASE_URL || '')
    ? process.env.SETSTAGE_AI_BASE_URL
    : undefined;

// The stage size from the page, kept within the app's limits (inches).
function cleanStage(stage) {
  const given = Array.isArray(stage) ? stage.map(Number) : [];
  return [
    Math.min(Math.max(given[0] || 360, 120), 720),
    Math.min(Math.max(given[1] || 240, 96), 480),
  ];
}

// How to reach provider: its saved key, else for Claude the person's sign-in, else null. A key
// wins when there are both, since it was set up on purpose for this app.
async function authFor(provider) {
  const apiKey = await keys.read(provider).catch(() => null);
  if (apiKey) return { apiKey };
  if (provider === 'anthropic' && signin.isSignedIn()) return { profile: signin.PROFILE };
  return null;
}

// Run one AI request with the saved key or sign-in for provider: work(auth, signal) returns the
// answer. A new request cancels the one in progress. Returns { ok: true, json } or { ok: false,
// code } with the codes the page knows (desktop/ai.mjs).
async function askAI(provider, work) {
  const auth = await authFor(provider);
  if (!auth) return { ok: false, code: 'no_key' };
  currentRequest?.abort();
  const request = (currentRequest = new AbortController());
  try {
    return { ok: true, json: await work(auth, request.signal) };
  } catch (e) {
    return { ok: false, code: request.signal.aborted ? 'canceled' : e.code || 'failed' };
  } finally {
    if (currentRequest === request) currentRequest = null;
  }
}

// Draft a set from script lines, in parts for a long script, with progress sent to the page.
handle('ai:draft', async (provider, rows, stage) => {
  if (!ai.PROVIDERS.includes(provider)) return { ok: false, code: 'bad_request' };
  const validRows =
    Array.isArray(rows) &&
    rows.length &&
    rows.length <= MAX_ROWS &&
    rows.every(row => typeof row === 'string');
  if (!validRows) return { ok: false, code: 'bad_request' };
  if (rows.reduce((sum, row) => sum + row.length + 1, 0) > ai.MAX_CHARS)
    return { ok: false, code: 'too_long' };
  const progress = (part, parts) =>
    mainWindow?.webContents.send('menu', 'progress', { part, parts });
  return askAI(provider, (auth, signal) =>
    ai.draft({ provider, auth, rows, stage: cleanStage(stage), signal, baseURL, progress }),
  );
});

handle('ai:cancel', () => {
  currentRequest?.abort();
});

// One repair round for a drafted scene. The page sends the scene; this process runs the checker,
// builds the prompt and asks the AI for moves. The page applies them and checks again.
handle('ai:repair', async (provider, scene, stage) => {
  if (!ai.PROVIDERS.includes(provider)) return { ok: false, code: 'bad_request' };
  const safe = safeScene(scene);
  const size = cleanStage(stage);
  if (!safe || !safe.pieces.length) return { ok: false, code: 'bad_request' };
  const problems = checkScene(safe, size).filter(check => check.kind !== 'link');
  if (!problems.length) return { ok: true, json: { moves: [] } };
  return askAI(provider, (auth, signal) =>
    ai.askJSON({
      provider,
      auth,
      prompt: repairPrompt(safe, size, problems),
      schema: repairSchema(),
      name: 'set_repair',
      signal,
      baseURL,
    }),
  );
});

// ---------- PDFs ----------

// Ground plans, build sheets or props tables as a PDF on 11 x 17. The page sends the project;
// this process cleans it, draws the sheets itself, and prints them in a hidden window with
// scripts off.
const PRINTABLE = {
  plans: [planHtml, 'ground plans'],
  sheets: [sheetsHtml, 'build sheets'],
  propstable: [propsTableHtml, 'props tables'],
};
handle('print:pdf', async (kind, project) => {
  if (!Object.hasOwn(PRINTABLE, kind)) return 'error';
  const [draw, what] = PRINTABLE[kind];
  let safe;
  try {
    safe = clean(project);
  } catch {
    return 'error';
  }
  const answer = await dialog.showSaveDialog(mainWindow, {
    defaultPath: join(
      app.getPath('documents'),
      safeName(`${safe.name} ${what}.pdf`, `${what}.pdf`),
    ),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (answer.canceled || !answer.filePath) return 'canceled';
  await printToPdf(draw(safe), answer.filePath);
  return 'saved';
});

// Print HTML to a PDF file in a hidden window that runs no scripts and loads no images.
async function printToPdf(html, filePath) {
  const printer = new BrowserWindow({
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
    await printer.loadURL(
      'data:text/html;charset=utf-8;base64,' + Buffer.from(html).toString('base64'),
    );
    const pdf = await printer.webContents.printToPDF({
      pageSize: { width: 17, height: 11 },
      margins: { marginType: 'none' },
      printBackground: true,
    });
    await writeAtomic(filePath, pdf, { backup: false });
  } finally {
    printer.destroy();
  }
}

// ---------- window and menu ----------
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 560,
    title: 'Setwright',
    backgroundColor: '#1d1c1c',
    show: false,
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      devTools: IS_DEV,
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  // the title shows the file name, not the page's own title
  mainWindow.on('page-title-updated', e => e.preventDefault());
  mainWindow.on('close', e => {
    if (closingNow) return;
    if (!hasUnsavedChanges()) {
      dropRecoverySync();
      return;
    }
    e.preventDefault();
    dialog
      .showMessageBox(mainWindow, {
        type: 'warning',
        buttons: ['Save', "Don't save", 'Cancel'],
        defaultId: 0,
        cancelId: 2,
        message: 'Save changes to ' + documentName() + '?',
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
        closingNow = true;
        mainWindow.close();
      });
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
    closingNow = false;
    latestJson = savedJson = projectPath = null;
  });
  mainWindow.loadURL(ORIGIN + '/index.html');
}

function buildMenu() {
  const send = c => mainWindow?.webContents.send('menu', c);
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(IS_MAC ? [{ role: 'appMenu' }] : []),
      {
        label: 'File',
        submenu: [
          { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: () => send('open') },
          { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => menuSave(false) },
          { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => menuSave(true) },
          { type: 'separator' },
          IS_MAC ? { role: 'close' } : { role: 'quit', label: 'Exit' },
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
          ...(IS_DEV
            ? [{ type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }]
            : []),
        ],
      },
    ]),
  );
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  // No navigation, no pop-up windows, no embedded pages. Web links open in the normal browser.
  app.on('web-contents-created', (_, wc) => {
    // The sign-in pop-up shows Anthropic's pages under rules of its own (claude-signin.mjs).
    if (signin.isSignInContents(wc)) return signin.guardSignInContents(wc);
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
      if (!mainWindow) createWindow();
    });
  });
  app.on('window-all-closed', () => app.quit());
}
