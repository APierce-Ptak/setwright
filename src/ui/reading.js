// Script reading with an AI service: the desktop app's own key, or claude.ai. Drafts a set, then
// asks the AI to repair what the set checker flags.

import { TESTS } from '../engine/test-plays.js';
import { checkScene } from '../engine/check.js';
import { ingest, clean } from '../engine/project.js';
import { draftPrompt } from '../engine/prompt.js';
import { repairScene } from '../engine/repair.js';
import {
  app,
  platform,
  draw,
  currentScene,
  resetNextId,
  STORAGE,
  commitKeepingApproval,
} from './state.js';

export let readAbort = null;
// Stop a script read or repair in progress. The current set is kept.
export const stopReading = () => readAbort?.abort();
// Desktop script reading: which AI service, whether its key is saved, and progress through a long
// script.
export const AI_NAME = { anthropic: 'Claude', openai: 'ChatGPT' };
try {
  const v = localStorage.getItem(STORAGE.aiProvider);
  if (AI_NAME[v]) app.aiProvider = v;
} catch {}
export const checkKey = () =>
  platform.desktop?.keys
    .has(app.aiProvider)
    .then(v => {
      app.aiKeySaved = v;
      if (app.tab === 'script') draw();
    })
    .catch(() => {});
export async function readScript(test) {
  const text = test ? TESTS[test].rows.join('\n') : app.project.draft.trim(),
    back = currentScene();
  if ((!platform.claudeAi && !(platform.desktop && app.aiKeySaved)) || app.scriptStatus === 'read')
    return;
  if (text.length < 20) {
    app.scriptStatus = 'Paste a scene first.';
    return draw();
  }
  if (text.length > (platform.desktop ? 250000 : 40000)) {
    app.scriptStatus = platform.desktop
      ? 'That script is longer than a full-length play. Read it an act at a time.'
      : 'That script is long. Paste up to about 25 pages at a time.';
    return draw();
  }
  const rows = text
    .split(/\r?\n/)
    .map(t => t.trim())
    .filter(Boolean);
  app.scriptStatus = 'read';
  app.readProgress = '';
  draw();
  readAbort = new AbortController();
  try {
    const j = platform.desktop
      ? await deskDraft(rows)
      : await platform.claudeAi.json(draftPrompt(rows, app.project.stage), {
          signal: readAbort.signal,
          modelTier: 'complex',
        });
    ingest(j, rows);
    const n = clean({
      ...j,
      stage: app.project.stage,
      draft: app.project.draft,
      prices: app.project.prices,
    });
    if (!n.scenes.some(s => s.pieces.length)) throw Error('empty');
    if (test) {
      const i = app.project.scenes.indexOf(back);
      if (i < 0) throw Error('gone');
      const all = [...app.project.scenes];
      all[i] = { ...n.scenes[0], title: back.title, test, live: true, rate: [] };
      app.project = clean({ ...app.project, scenes: all });
      app.selectedPieceId = 0;
      app.lightIndex = 0;
      app.scriptStatus = '';
      resetNextId();
      commitKeepingApproval('New draft scored.');
    } else {
      const fixed = platform.desktop ? await repairAll(n) : 0;
      app.project = n;
      resetNextId();
      app.sceneIndex = 0;
      app.selectedPieceId = 0;
      app.scriptStatus = '';
      app.tab = 'script';
      const k = app.project.scenes.reduce(
        (t, s) => t + checkScene(s, app.project.stage).filter(c => c.fix).length,
        0,
      );
      commitKeepingApproval(
        (fixed
          ? `Drafted, and ${fixed} problem${fixed > 1 ? 's' : ''} fixed automatically. `
          : 'Drafted. ') +
          (k ? `The Set tab lists ${k} still to fix.` : 'The set check found nothing left to fix.'),
      );
    }
  } catch (e) {
    const who = platform.desktop ? AI_NAME[app.aiProvider] : 'Claude';
    app.scriptStatus =
      readAbort.signal.aborted || e?.code === 'canceled'
        ? 'Stopped. Your current set is unchanged.'
        : (READ_ERR[e?.code]?.(who) ??
          'That script could not be turned into a set. Try one scene at a time.');
    draw();
  }
}
// Plain messages for the error codes from desktop/ai.mjs and claude.ai.
const READ_ERR = {
  no_key: w => `Add your ${w} API key first.`,
  bad_key: w => `${w} did not accept the key. Check it under AI service.`,
  rate_limited: w => `${w} is busy or a usage limit was reached. Try again in a minute.`,
  busy: w => `${w} is overloaded right now. Try again in a minute.`,
  network: w => `Could not reach ${w}. Check the internet connection.`,
  refused: w => `${w} declined to read this script.`,
  too_long: () =>
    'That part of the script was too long to answer in one go. Try fewer scenes at a time.',
  bad_request: w => `${w} turned the request down. Check that your account has credit.`,
  not_granted: w => `${w} needs your permission to read the script.`,
};
// After a desktop draft: ask the AI to repair each scene the checker flags, keeping a repair only
// if it helps.
// Stop cancels everything. Any other failure keeps the draft as drafted. Returns how many must-fix
// problems went away.
async function repairAll(n) {
  let fixed = 0;
  const must = s => checkScene(s, app.project.stage).filter(c => c.fix).length;
  for (let i = 0; i < n.scenes.length; i++) {
    const s = n.scenes[i],
      b = must(s);
    if (!b) continue;
    app.readProgress = `Fixing ${b} problem${b > 1 ? 's' : ''} in scene ${i + 1} of ${n.scenes.length}.`;
    if (app.tab === 'script') draw();
    try {
      const r = await repairScene(s, app.project.stage, async sc => {
        const a = await platform.desktop.repair(app.aiProvider, sc, app.project.stage);
        if (!a.ok) throw Object.assign(Error(a.code), { code: a.code });
        return a.json;
      });
      n.scenes[i] = r.scene;
      fixed += b - must(r.scene);
    } catch (e) {
      if (readAbort.signal.aborted || e.code === 'canceled') throw e;
      break;
    }
  }
  return fixed;
}
// The desktop app reads the script in its main process, which holds the key. Stop cancels the
// request there.
async function deskDraft(rows) {
  readAbort.signal.addEventListener('abort', () => platform.desktop.cancelDraft());
  const r = await platform.desktop.draft(app.aiProvider, rows, app.project.stage);
  if (!r.ok) throw Object.assign(Error(r.code), { code: r.code });
  return r.json;
}
