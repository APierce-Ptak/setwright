// What clicks, edits and keys in the side panel do, plus the undo and redo shortcuts.

import { RATE, testScene } from '../engine/benchmark.js';
import { TESTS } from '../engine/test-plays.js';
import { pack, csv } from '../engine/exchange.js';
import { has, swap, nouns } from '../engine/link.js';
import { TYPES } from '../engine/parts.js';
import { clean } from '../engine/project.js';
import { mood, mk, ids, L, sample } from '../engine/sample.js';
import { buildOnce, shiftCsv } from '../engine/shift.js';
import { hex, parseFt, clamp, ft } from '../engine/units.js';
import { scrollPanelToTop, byId } from './dom.js';
import { openAny, printPdf, saveDesk, saveOrDownload, fileName } from './files.js';
import { readScript, stopReading } from './reading.js';
import { askScript, editLine } from './script-links.js';
import {
  app,
  draw,
  goToHistory,
  selectedPiece,
  commitChange,
  saveState,
  currentScene,
  scriptLineOf,
  resetNextId,
  platform,
  exportContext,
} from './state.js';
import { scene3d } from './view-3d.js';

// ---------- panel events ----------
document.querySelector('nav').onclick = e => {
  const t = e.target.dataset.t;
  if (t) {
    app.tab = t;
    app.message = '';
    app.editingLineId = 0;
    draw();
    scrollPanelToTop();
  }
};
byId('scene').onchange = e => {
  app.message = '';
  app.editingLineId = 0;
  app.sceneIndex = +e.target.value;
  app.selectedPieceId = 0;
  app.lightIndex = 0;
  draw();
  scrollPanelToTop();
};
byId('undo').onclick = () => goToHistory(app.historyIndex - 1);
byId('redo').onclick = () => goToHistory(app.historyIndex + 1);
const setPieceField = (k, v, live) => {
  const p = selectedPiece();
  if (!p) return;
  const [, , a, b] = TYPES[p.type],
    i = { w: 0, h: 1, d: 2 }[k];
  if (k === 'c1' || k === 'c2') p[k] = hex(v, p[k]);
  else if (k === 'detail') p.detail = v ? 'wainscot' : 'plain';
  else if (k === 'owned') p.owned = v;
  else if (k === 'rot') p.rot = +v;
  else {
    const n = parseFt(v);
    if (Number.isFinite(n))
      p[k] =
        i !== undefined
          ? clamp(n, a[i], b[i])
          : k === 'y'
            ? clamp(n, 0, 120)
            : clamp(
                n,
                -app.project.stage[k === 'x' ? 0 : 1] / 2,
                app.project.stage[k === 'x' ? 0 : 1] / 2,
              );
  }
  live ? scene3d() : commitChange();
};
byId('panel').addEventListener('input', e => {
  const t = e.target,
    d = t.dataset;
  if (t.id === 'draft') {
    app.project.draft = t.value;
    saveState();
    return;
  }
  if (t.type !== 'color' && t.type !== 'range') return;
  if (d.p) {
    setPieceField(d.p, t.value, true);
    if (d.p === 'rot') byId('rv').textContent = t.value + '°';
  } else if (d.l) {
    currentScene().l[app.lightIndex][d.l] = d.l === 'c' ? t.value : +t.value;
    scene3d();
    showSliderValue(t, d.l);
  } else if (t.id === 'amb') {
    currentScene().amb = +t.value;
    scene3d();
    showSliderValue(t, 'i');
  }
});
const showSliderValue = (t, k) => {
  const s = t.parentNode.querySelector('span');
  if (s)
    s.textContent =
      k === 'i' ? Math.round(t.value * 100) + '%' : k === 'b' ? t.value + '°' : ft(+t.value);
};
byId('panel').addEventListener('change', e => {
  const t = e.target,
    d = t.dataset;
  if (d.p) setPieceField(d.p, t.type === 'checkbox' ? t.checked : t.value);
  else if (d.l) {
    currentScene().l[app.lightIndex][d.l] =
      d.l === 'on' ? t.checked : d.l === 'c' ? t.value : +t.value;
    commitChange(currentScene().approved);
  } else if (t.id === 'amb') commitChange(currentScene().approved);
  else if (t.id === 'mood' && t.value) {
    Object.assign(currentScene(), mood(t.value));
    app.lightIndex = 0;
    commitChange(currentScene().approved);
  } else if (t.id === 'pal') {
    app.paletteName = t.value;
    draw();
  } else if (t.id === 'scope') {
    app.buildScope = t.value;
    draw();
  } else if (d.r) {
    const s = currentScene();
    s.rate = RATE.map((_, i) => (i === +d.r ? +t.value || 0 : s.rate[i] || 0));
    commitChange(true);
  } else if (t.id === 'chg') {
    const p = selectedPiece();
    if (p.word && currentScene().text.some(l => has(l.t, p.word))) askScript(p, t.value);
    else {
      swap(p, t.value);
      p.name = TYPES[t.value][0];
      commitChange();
    }
  } else if (t.id === 'lk') {
    const p = selectedPiece();
    p.line = +t.value;
    p.off = false;
    p.word = nouns(scriptLineOf(p)?.t || '').find(n => n.t === p.type)?.w || '';
    p.src = p.word ? 'script' : 'idea';
    commitChange();
  } else if (t.id === 'lw') {
    const p = selectedPiece(),
      w = t.value.trim();
    if (!w || has(scriptLineOf(p)?.t || '', w)) {
      p.word = w;
      p.off = false;
      p.src = w ? 'script' : 'idea';
      commitChange();
    } else {
      app.message = `“${w}” is not in that line.`;
      draw();
    }
  } else if (t.id === 'addp' && t.value) {
    const p = mk(t.value, TYPES[t.value][0], 0, 30, 0, '#8a8378', '#4a443c', 'idea', '');
    currentScene().pieces.push(p);
    app.selectedPieceId = p.id;
    commitChange();
    scrollPanelToTop();
  } else if (d.st) {
    const n = parseFt(t.value);
    if (n) app.project.stage[+d.st] = clamp(n, +d.st ? 96 : 120, +d.st ? 480 : 720);
    commitChange();
  } else if (d.k) {
    const n = parseFloat(t.value);
    if (n >= 0) app.project.prices[d.k] = n;
    commitChange(true);
  }
});
byId('panel').addEventListener('click', async e => {
  const t = e.target.closest('button');
  if (!t) return;
  const d = t.dataset,
    s = currentScene();
  if (d.find) {
    app.selectedPieceId = +d.find;
    app.tab = 'set';
    draw();
    scrollPanelToTop();
  } else if (d.c) setPieceField('c1', d.c);
  else if (d.g) {
    s.l[app.lightIndex].c = d.g;
    commitChange(s.approved);
  } else if (d.li) {
    app.lightIndex = +d.li;
    draw();
  }
  if (d.go) {
    app.sceneIndex = +d.go;
    app.selectedPieceId = 0;
    app.lightIndex = 0;
    app.editingLineId = 0;
    app.scriptStatus = app.scriptStatus === 'read' ? app.scriptStatus : '';
    draw();
    return;
  }
  const p = selectedPiece(),
    A = {
      tests() {
        try {
          localStorage.setItem('setbuilder.prev', JSON.stringify(app.project));
        } catch {}
        app.project = clean({
          name: 'Test plays',
          stage: [360, 240],
          prices: app.project.prices,
          scenes: Object.keys(TESTS).map(testScene),
        });
        resetNextId();
        app.sceneIndex = 0;
        app.selectedPieceId = 0;
        app.lightIndex = 0;
        commitChange(true);
      },
      back() {
        try {
          app.project = clean(JSON.parse(localStorage.getItem('setbuilder.prev')));
          localStorage.removeItem('setbuilder.prev');
        } catch {
          return;
        }
        resetNextId();
        app.sceneIndex = 0;
        app.selectedPieceId = 0;
        commitChange(true);
      },
      live() {
        readScript(s.test);
      },
      undo() {
        goToHistory(app.historyIndex - 1);
      },
      edit() {
        app.editingLineId = +d.id;
        draw();
        byId('le')?.focus();
      },
      cancelEdit() {
        app.editingLineId = 0;
        draw();
      },
      saveLine() {
        const l = s.text.find(l => l.id === app.editingLineId);
        if (l) editLine(l, byId('le').value);
      },
      goline() {
        app.tab = 'script';
        app.editingLineId = 0;
        draw();
        byId('L' + p.line)?.scrollIntoView({ block: 'center' });
      },
      fix() {
        askScript(p, p.type);
      },
      none() {
        app.selectedPieceId = 0;
        draw();
        scrollPanelToTop();
      },
      same() {
        s.pieces.forEach(q => {
          if (
            q.type === p.type ||
            (/flat|door|window|arch$/.test(q.type) && /flat|door|window|arch$/.test(p.type))
          ) {
            q.c1 = p.c1;
            q.c2 = p.c2;
          }
        });
        commitChange();
      },
      copy() {
        const q = {
          ...p,
          id: ids.next++,
          name: (p.name + ' copy').slice(0, 60),
          x: p.x + 12,
          z: p.z + 12,
        };
        s.pieces.push(q);
        app.selectedPieceId = q.id;
        commitChange();
      },
      del() {
        if (p.word && s.text.some(l => has(l.t, p.word))) return askScript(p, '');
        s.pieces = s.pieces.filter(q => q !== p);
        app.selectedPieceId = 0;
        commitChange();
        scrollPanelToTop();
      },
      addl() {
        s.l.push(L('Light ' + (s.l.length + 1), '#ffffff', 0.7, 35, 0, 210, 180, 0, 0));
        app.lightIndex = s.l.length - 1;
        commitChange(s.approved);
      },
      dell() {
        s.l.splice(app.lightIndex, 1);
        app.lightIndex = 0;
        commitChange(s.approved);
      },
      ok() {
        s.approved = !s.approved;
        commitChange(true);
      },
      reset() {
        const k = app.project.draft;
        app.project = sample();
        app.project.draft = k;
        resetNextId();
        app.sceneIndex = 0;
        app.selectedPieceId = 0;
        commitChange();
      },
      open() {
        openAny();
      },
      read() {
        readScript();
      },
      stop() {
        stopReading();
      },
      async planpdf() {
        printPdf('plans', 'Ground plans');
      },
      async sheetpdf() {
        printPdf('sheets', 'Build sheets');
      },
      async savekey() {
        const k = byId('aikey').value.trim();
        if (!k) return;
        try {
          await platform.desktop.keys.set(app.aiProvider, k);
          app.aiKeySaved = true;
          app.scriptStatus = '';
        } catch {
          app.scriptStatus = 'The key could not be stored securely on this computer.';
        }
        draw();
      },
      async dropkey() {
        try {
          await platform.desktop.keys.clear(app.aiProvider);
        } catch {}
        app.aiKeySaved = false;
        draw();
      },
      save() {
        if (platform.desktop) return saveDesk(false);
        saveOrDownload(fileName('json'), JSON.stringify(app.project, null, 1), 'application/json');
      },
      pack() {
        saveOrDownload(fileName('zip'), pack(currentScene(), exportContext()));
      },
      csv() {
        saveOrDownload(
          fileName('csv'),
          csv(
            app.buildScope === 'all' ? buildOnce(app.project.scenes).scenes : [currentScene()],
            app.project.prices,
          ),
          'text/csv',
        );
      },
      shiftcsv() {
        saveOrDownload(
          (app.project.name.replace(/[^\p{L}\d _-]/gu, '').trim() || 'Set') + ' shift plot.csv',
          '\ufeff' + shiftCsv(app.project.scenes),
          'text/csv',
        );
      },
      async copycsv() {
        try {
          await navigator.clipboard.writeText(
            csv(
              app.buildScope === 'all' ? buildOnce(app.project.scenes).scenes : [currentScene()],
              app.project.prices,
            )
              .replace(/","/g, '"\t"')
              .replace(/"/g, ''),
          );
          byId('msg').textContent = 'Copied. Paste it into a spreadsheet.';
        } catch {
          byId('msg').textContent = 'The browser blocked copying.';
        }
      },
    };
  if (d.a) A[d.a]();
});
addEventListener('keydown', e => {
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === 'z' &&
    !/^(text|)$/.test(e.target.type ?? 'x') &&
    e.target.tagName !== 'TEXTAREA'
  ) {
    e.preventDefault();
    goToHistory(app.historyIndex + (e.shiftKey ? 1 : -1));
  }
});
