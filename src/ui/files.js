// Opening and saving: project files, scripts, exports and PDFs, in the desktop app or a browser.
// Everything opened is hostile until checked: projects go through clean(), scripts through
// scriptText(), and both are escaped before they reach the page.
import { clean } from '../engine/project.js';
import { scriptText } from '../engine/script.js';
import { byId } from './dom.js';
import { LONGEST_SCRIPT } from './reading.js';
import { platform, app, draw, resetNextId, saveState, commitKeepingApproval } from './state.js';
import { showPieceTag } from './view-3d.js';

const MESSAGE_SECONDS = 4;
const DESCRIPTIONS = { csv: 'build list', zip: 'production package', png: 'stage view' };
// Why the desktop app could not open a file, from desktop/main.mjs.
const OPEN_ERRORS = {
  no_text:
    'That PDF has no text to read. It may be a scanned image; try the script as a text or ' +
    'Final Draft file.',
  too_large: 'That file is too large.',
};

// The project's name made safe for a file name, or 'Set'.
const projectTitle = () => app.project.name.replace(/[^\p{L}\d _-]/gu, '').trim() || 'Set';

// A name to save a file as: '<project> build list.csv'. The description defaults by extension.
export const fileName = (extension, description = DESCRIPTIONS[extension] ?? 'project') =>
  `${projectTitle()} ${description}.${extension}`;

// A short note over the 3D view, replaced by the usual one after a few seconds.
export const showMessage = text => {
  byId('tag').textContent = text;
  setTimeout(() => showPieceTag(), MESSAGE_SECONDS * 1000);
};

// Save through the desktop app's dialog, or claude.ai's downloads.
export async function saveOrDownload(filename, data, type) {
  if (!platform.fileSaver) return showMessage('Saving files is not available in this copy yet.');
  try {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    await platform.fileSaver.save({ filename, data: blob });
  } catch {
    showMessage('The file was not saved.');
  }
}

// Desktop app: print the ground plans or build sheets for the whole project to one PDF. The main
// process cleans the project and draws the sheets itself. what names them in the message.
export async function printPdf(kind, what) {
  try {
    const result = await platform.desktop.printPdf(kind, app.project);
    if (result === 'saved') showMessage(what + ' saved.');
    else if (result === 'error') showMessage(what + ' could not be made.');
  } catch {
    showMessage(what + ' were not saved.');
  }
}

// An opened file: a project (.json) replaces the set, anything else is a script for the draft box.
// fromDesktop: opened through the desktop app, so Save writes back to that file.
export async function openText(name, text, fromDesktop) {
  if (/\.json$/i.test(name)) return openProject(text, fromDesktop);
  try {
    // Kept up to the most any reading allows; a browser says so if it is too long to read.
    app.project.draft = scriptText(name, text).slice(0, LONGEST_SCRIPT.desktop);
    app.scriptStatus = '';
    app.tab = 'script';
    saveState();
    draw();
    byId('draft').scrollIntoView({ block: 'center' });
  } catch {
    app.scriptStatus = 'That script file could not be read.';
    draw();
  }
}

async function openProject(json, fromDesktop) {
  try {
    app.project = clean(JSON.parse(json));
    resetNextId();
    app.sceneIndex = 0;
    app.selectedPieceId = 0;
    app.scriptStatus = '';
    if (fromDesktop) {
      await platform.desktop.adopt();
      app.nextChangeIsSaved = true;
    }
    commitKeepingApproval();
  } catch {
    app.scriptStatus = 'That file is not a set builder project.';
    draw();
  }
}

// Open a project or script: the desktop app's dialog (which also reads PDFs), or the browser's
// file picker.
export async function openAny() {
  if (!platform.desktop) return byId('file').click();
  try {
    const file = await platform.desktop.openFile();
    if (!file) return;
    if (file.error) {
      app.scriptStatus = Object.hasOwn(OPEN_ERRORS, file.error)
        ? OPEN_ERRORS[file.error]
        : 'That PDF could not be read.';
      app.tab = 'script';
      return draw();
    }
    openText(file.name, file.text, true);
  } catch {
    app.scriptStatus = 'That file could not be opened.';
    draw();
  }
}

// Desktop app: save the project, asking where (saveAs) or to the file it came from.
export async function saveDesk(saveAs) {
  try {
    if ((await platform.desktop.saveProject(saveAs)) === 'saved') showMessage('Saved.');
  } catch {
    showMessage('The project was not saved.');
  }
}
