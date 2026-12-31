// Script reading with an AI service: in the desktop app with the person's own key (the main
// process holds it and builds the prompt), or inside claude.ai. The AI drafts pieces and links
// them to script lines; code checks the answer (ingest, clean) and does all the arithmetic. In the
// desktop app the AI is then asked to repair what the set checker flags.
import { TESTS } from '../engine/test-plays.js';
import { checkScene } from '../engine/check.js';
import { ingest, clean } from '../engine/project.js';
import { draftPrompt } from '../engine/prompt.js';
import { repairScene } from '../engine/repair.js';
import { scriptLines } from '../engine/script.js';
import {
  app,
  platform,
  draw,
  commitKeepingApproval,
  currentScene,
  resetNextId,
  STORAGE,
} from './state.js';

// The AI services the desktop app offers, by the name desktop/ai.mjs uses.
export const AI_NAME = { anthropic: 'Claude', openai: 'ChatGPT' };
const SHORTEST_SCRIPT = 20; // characters
// The desktop app splits long scripts into parts; claude.ai takes one request of about 25 pages.
export const LONGEST_SCRIPT = { desktop: 250000, browser: 40000 }; // characters

let readAbort = null;

try {
  const saved = localStorage.getItem(STORAGE.aiProvider);
  if (Object.hasOwn(AI_NAME, saved ?? '')) app.aiProvider = saved;
} catch {
  // Storage switched off: start with the default service.
}

// Stop a script read or repair in progress. The current set is kept.
export const stopReading = () => readAbort?.abort();

// Whether scripts can be read: inside claude.ai, or in the desktop app with a key saved for the
// chosen service, or signed in with Claude when Claude is chosen.
export const canReadScripts = () =>
  platform.claudeAi ||
  (platform.desktop && (app.aiKeySaved || (app.aiProvider === 'anthropic' && app.claudeSignedIn)));

// Ask the desktop app whether a key is saved for the chosen service. It never says what the key is.
export const checkKey = () =>
  platform.desktop?.keys
    .has(app.aiProvider)
    .then(saved => {
      app.aiKeySaved = saved;
      if (app.tab === 'script') draw();
    })
    .catch(() => {}); // unknown is shown as no key saved, which asks for one

// Read the script in the draft box and replace the project with the drafted set; or, given the
// name of a test play, draft that play's scene again in place, to score the AI live.
export async function readScript(testPlay) {
  const text = testPlay ? TESTS[testPlay].rows.join('\n') : app.project.draft.trim();
  const sceneToReplace = currentScene();
  if (!canReadScripts() || app.scriptStatus === 'read') return;
  const problem = scriptProblem(text);
  if (problem) {
    app.scriptStatus = problem;
    return draw();
  }
  const rows = scriptLines(text);
  app.scriptStatus = 'read';
  app.readProgress = '';
  draw();
  readAbort = new AbortController();
  try {
    const drafted = await askForDraft(rows);
    ingest(drafted, rows);
    const project = clean({
      ...drafted,
      stage: app.project.stage,
      draft: app.project.draft,
      prices: app.project.prices,
      stock: app.project.stock,
      budget: app.project.budget,
      crew: app.project.crew,
      workforce: app.project.workforce,
    });
    if (!project.scenes.some(scene => scene.pieces.length)) throw Error('empty');
    if (testPlay) replaceTestScene(project.scenes[0], sceneToReplace, testPlay);
    else await openDraftedProject(project);
  } catch (e) {
    app.scriptStatus = readFailure(e);
    draw();
  }
}

// Why the script cannot be read, or '' if it can.
function scriptProblem(text) {
  if (text.length < SHORTEST_SCRIPT) return 'Paste a scene first.';
  const limit = platform.desktop ? LONGEST_SCRIPT.desktop : LONGEST_SCRIPT.browser;
  if (text.length <= limit) return '';
  return platform.desktop
    ? 'That script is longer than a full-length play. Read it an act at a time.'
    : 'That script is long. Paste up to about 25 pages at a time.';
}

// The AI's answer: from the desktop app's main process, or from claude.ai.
function askForDraft(rows) {
  if (platform.desktop) return deskDraft(rows);
  return platform.claudeAi.json(draftPrompt(rows, app.project.stage), {
    signal: readAbort.signal,
    modelTier: 'complex',
  });
}

// The desktop app reads the script in its main process, which holds the key. Stop cancels the
// request there.
async function deskDraft(rows) {
  readAbort.signal.addEventListener('abort', () => platform.desktop.cancelDraft());
  const answer = await platform.desktop.draft(app.aiProvider, rows, app.project.stage);
  if (!answer.ok) throw Object.assign(Error(answer.code), { code: answer.code });
  return answer.json;
}

// A live draft of a test play replaces its scene, keeping the title, ready to score.
function replaceTestScene(drafted, sceneToReplace, testPlay) {
  const index = app.project.scenes.indexOf(sceneToReplace);
  if (index < 0) throw Error('gone');
  const scenes = [...app.project.scenes];
  scenes[index] = { ...drafted, title: sceneToReplace.title, test: testPlay, live: true, rate: [] };
  app.project = clean({ ...app.project, scenes });
  app.selectedPieceId = 0;
  app.lightIndex = 0;
  app.scriptStatus = '';
  resetNextId();
  commitKeepingApproval('New draft scored.');
}

// A drafted project replaces the open one (undo brings it back). The desktop app first asks the
// AI to repair what the set checker flags; the message says what was fixed and what is left.
async function openDraftedProject(project) {
  const fixed = platform.desktop ? await repairAll(project) : 0;
  app.project = project;
  resetNextId();
  app.sceneIndex = 0;
  app.selectedPieceId = 0;
  app.scriptStatus = '';
  app.tab = 'script';
  const left = app.project.scenes.reduce((total, scene) => total + mustFix(scene), 0);
  const repairs = fixed
    ? `Drafted, and ${fixed} problem${fixed > 1 ? 's' : ''} fixed automatically. `
    : 'Drafted. ';
  const remaining = left
    ? `The Set tab lists ${left} still to fix.`
    : 'The set check found nothing left to fix.';
  commitKeepingApproval(repairs + remaining);
}

// How many of the set checker's findings for a scene must be fixed (not just looked at).
const mustFix = scene => checkScene(scene, app.project.stage).filter(check => check.fix).length;

// After a desktop draft: ask the AI to repair each scene the checker flags, keeping a repair only
// if it helps. Stop cancels everything; any other failure keeps the draft as drafted. Returns how
// many must-fix problems went away.
async function repairAll(project) {
  let fixed = 0;
  const count = project.scenes.length;
  for (let i = 0; i < count; i++) {
    const scene = project.scenes[i];
    const problems = mustFix(scene);
    if (!problems) continue;
    const plural = problems > 1 ? 's' : '';
    app.readProgress = `Fixing ${problems} problem${plural} in scene ${i + 1} of ${count}.`;
    if (app.tab === 'script') draw();
    try {
      const repaired = await repairScene(scene, app.project.stage, askForRepair);
      project.scenes[i] = repaired.scene;
      fixed += problems - mustFix(repaired.scene);
    } catch (e) {
      if (readAbort.signal.aborted || e.code === 'canceled') throw e;
      break;
    }
  }
  return fixed;
}

async function askForRepair(scene) {
  const answer = await platform.desktop.repair(app.aiProvider, scene, app.project.stage);
  if (!answer.ok) throw Object.assign(Error(answer.code), { code: answer.code });
  return answer.json;
}

// The message for a failed read, in plain words, naming the service.
function readFailure(error) {
  if (readAbort.signal.aborted || error?.code === 'canceled')
    return 'Stopped. Your current set is unchanged.';
  const service = platform.desktop ? AI_NAME[app.aiProvider] : 'Claude';
  const code = error?.code ?? '';
  return Object.hasOwn(READ_ERRORS, code)
    ? READ_ERRORS[code](service)
    : 'That script could not be turned into a set. Try one scene at a time.';
}

// Plain messages for the error codes from desktop/ai.mjs and claude.ai.
const READ_ERRORS = {
  no_key: service =>
    service === 'Claude'
      ? 'Sign in with Claude (under AI service) or add an API key first.'
      : `Add your ${service} API key first.`,
  // A Claude subscription does not pay for apps like this one; only the developer account's own
  // API credits do. People are surprised by that, so say it plainly.
  no_credits: service =>
    service === 'Claude'
      ? 'Your Anthropic developer account has no API credits. Add some at platform.claude.com, ' +
        'Settings, Billing. A Claude Pro or Max subscription does not cover apps like Setwright, ' +
        'but Max and Team plans include monthly API credits you can claim on claude.ai, ' +
        'Settings, Billing.'
      : `Your ${service} account has no credits left. Add some at platform.openai.com, Billing.`,
  bad_key: service => `${service} did not accept the key. Check it under AI service.`,
  rate_limited: service =>
    `${service} is busy or a usage limit was reached. Try again in a minute.`,
  busy: service => `${service} is overloaded right now. Try again in a minute.`,
  network: service => `Could not reach ${service}. Check the internet connection.`,
  refused: service => `${service} declined to read this script.`,
  too_long: () =>
    'That part of the script was too long to answer in one go. Try fewer scenes at a time.',
  bad_request: service => `${service} turned the request down. Check that your account has credit.`,
  not_granted: service => `${service} needs your permission to read the script.`,
};
