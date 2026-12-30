// Small page helpers shared by every part of the screen. No app state here.

import { TYPES } from '../engine/parts.js';
import { esc } from '../engine/units.js';

export const byId = id => document.getElementById(id);
export const showDialog = (h, b, btns) =>
  new Promise(res => {
    const d = byId('dlg');
    d.innerHTML = `<h2 id="dh">${h}</h2>${b}<div class="btns">${btns.map(([v, t], i) => `<button value="${v}" class="${i ? '' : 'go'}">${t}</button>`).join('')}</div>`;
    d.returnValue = '';
    d.querySelector('.btns').onclick = e => {
      if (e.target.value) d.close(e.target.value);
    };
    d.onclose = () => res(d.returnValue);
    d.showModal();
  });
export const scrollPanelToTop = () => {
  byId('panel').scrollTop = 0;
};
export const typeOptions = t =>
  Object.entries(TYPES)
    .map(([k, v]) => `<option value="${k}" ${k === t ? 'selected' : ''}>${esc(v[0])}</option>`)
    .join('');
