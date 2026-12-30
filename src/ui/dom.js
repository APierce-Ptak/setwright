// Small page helpers shared by every part of the screen. No app state here.
import { TYPES } from '../engine/parts.js';
import { options } from './html.js';

export const byId = id => document.getElementById(id);

// Show the page's own dialog and wait for a choice. title and body are HTML: escape any text from
// a project or script first. buttons are [value, label] pairs; the first is the main choice.
// Resolves to the chosen value, or '' if the dialog was closed with Escape.
export function showDialog(title, body, buttons) {
  return new Promise(resolve => {
    const dialog = byId('dlg');
    const buttonsHtml = buttons
      .map(
        ([value, label], i) =>
          `<button value="${value}" class="${i ? '' : 'go'}">${label}</button>`,
      )
      .join('');
    dialog.innerHTML = `<h2 id="dh">${title}</h2>${body}<div class="btns">${buttonsHtml}</div>`;
    dialog.returnValue = '';
    dialog.querySelector('.btns').onclick = e => {
      if (e.target.value) dialog.close(e.target.value);
    };
    dialog.onclose = () => resolve(dialog.returnValue);
    dialog.showModal();
  });
}

export const scrollPanelToTop = () => {
  byId('panel').scrollTop = 0;
};

// <option>s for every piece type, with type selected.
export const typeOptions = type =>
  options(
    Object.entries(TYPES).map(([key, [label]]) => [key, label]),
    type,
  );
