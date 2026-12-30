// Opening and saving: project files, scripts, exports and PDFs, in the desktop app or a browser.

import { clean } from '../engine/project.js';
import { scriptText } from '../engine/script.js';
import { byId } from './dom.js';
import { platform, app, draw, resetNextId, saveState, commitKeepingApproval } from './state.js';
import { showPieceTag } from './view-3d.js';

export async function printPdf(kind, what) {
  try {
    const r = await platform.desktop.printPdf(kind, app.project);
    if (r === 'saved') showMessage(what + ' saved.');
    else if (r === 'error') showMessage(what + ' could not be made.');
  } catch {
    showMessage(what + ' were not saved.');
  }
}
// The project's name made safe for a file name, or 'Set'.
const projectTitle = () => app.project.name.replace(/[^\p{L}\d _-]/gu, '').trim() || 'Set';
const DESCRIPTIONS = { csv: 'build list', zip: 'production package', png: 'stage view' };
// A name to save a file as: '<project> build list.csv'. The description defaults by extension.
export const fileName = (extension, description = DESCRIPTIONS[extension] ?? 'project') =>
  `${projectTitle()} ${description}.${extension}`;
export const showMessage = t => {
  byId('tag').textContent = t;
  setTimeout(() => showPieceTag(), 4000);
};
export async function saveOrDownload(filename, data, type) {
  if (!platform.fileSaver) return showMessage('Saving files is not available in this copy yet.');
  try {
    await platform.fileSaver.save({
      filename,
      data: data instanceof Blob ? data : new Blob([data], { type }),
    });
  } catch (e) {
    showMessage('The file was not saved.');
  }
}
// A script goes into the draft box. A project replaces the set, and in the desktop app becomes the
// file Save writes to.
export async function openText(name, text, fromDesk) {
  if (!/\.json$/i.test(name)) {
    try {
      app.project.draft = scriptText(name, text).slice(0, 250000);
      app.scriptStatus = '';
      app.tab = 'script';
      saveState();
      draw();
      byId('draft').scrollIntoView({ block: 'center' });
    } catch {
      app.scriptStatus = 'That script file could not be read.';
      draw();
    }
    return;
  }
  try {
    app.project = clean(JSON.parse(text));
    resetNextId();
    app.sceneIndex = 0;
    app.selectedPieceId = 0;
    app.scriptStatus = '';
    if (fromDesk) {
      await platform.desktop.adopt();
      app.nextChangeIsSaved = true;
    }
    commitKeepingApproval();
  } catch {
    app.scriptStatus = 'That file is not a set builder project.';
    draw();
  }
}
export async function openAny() {
  if (!platform.desktop) return byId('file').click();
  try {
    const f = await platform.desktop.openFile();
    if (!f) return;
    if (f.error) {
      app.scriptStatus =
        f.error === 'no_text'
          ? 'That PDF has no text to read. It may be a scanned image; try the script as a text or Final Draft file.'
          : f.error === 'too_large'
            ? 'That file is too large.'
            : 'That PDF could not be read.';
      app.tab = 'script';
      return draw();
    }
    openText(f.name, f.text, true);
  } catch {
    app.scriptStatus = 'That file could not be opened.';
    draw();
  }
}
export async function saveDesk(as) {
  try {
    if ((await platform.desktop.saveProject(as)) === 'saved') showMessage('Saved.');
  } catch {
    showMessage('The project was not saved.');
  }
}
