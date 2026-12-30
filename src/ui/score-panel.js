// The Score tab: the three test plays, each scene's score against its answer key, what the script
// asks for, whether the set works, the production video to compare, and a person's rating.
import { score, RATING_QUESTIONS } from '../engine/benchmark.js';
import { TESTS } from '../engine/test-plays.js';
import { esc } from '../engine/units.js';
import { when, each, flag } from './html.js';
import { app, currentScene, platform, STORAGE } from './state.js';

// Names for the four parts of a score.
const SCORE_PARTS = {
  found: 'Script items on stage',
  placed: 'In the right place',
  linked: 'Linked to the script',
  design: 'Works as a stage set',
};

export function scorePanel() {
  const scene = currentScene();
  const testScenes = app.project.scenes.filter(s => s.test);
  if (!testScenes.length) return openTestsPrompt();
  let savedProject = null;
  try {
    savedProject = localStorage.getItem(STORAGE.beforeTests);
  } catch {
    // Storage switched off: there is no saved project to offer going back to.
  }
  const result = TESTS[scene.test] && score(scene, app.project.stage);
  return `<h2>Scorecard</h2><div class="list">${each(testScenes, s => scorecardRow(s, scene))}</div>
  ${result ? sceneResult(scene, result) : '<p>Select a test play above.</p>'}
  ${when(savedProject, '<button data-a="back">Return to my project</button>')}`;
}

function openTestsPrompt() {
  return `<h2>Test against real plays</h2><p>Three public domain scenes, each with an answer key
    taken from the script: one with lots of set detail, one with some, and one with very
    little.</p><button class="go" data-a="tests">Open the three test plays</button>
  <p class="s">Your current project is kept. You can return to it from this tab.</p>`;
}

// One test play in the list: its score out of 100, name, detail level and whether it was drafted
// live or is the stored first draft.
function scorecardRow(testScene, current) {
  const play = TESTS[testScene.test];
  return `<button data-go="${app.project.scenes.indexOf(testScene)}"
    aria-current="${testScene === current}"><b style="font-size:26px;width:58px;text-align:right"
    >${score(testScene, app.project.stage).all}</b>
    <span>${esc(play.title.split(/, Act|:/)[0])}<br><small>${play.detail}${
      testScene.live ? ', drafted live' : ', first draft'
    }</small></span>
  </button>`;
}

function sceneResult(scene, result) {
  const play = TESTS[scene.test];
  const missedBefore = result.old < result.key.length;
  return `<h3>${esc(scene.title)}</h3><div class="bars">${each(
    Object.entries(result.g),
    ([part, [got, of]]) =>
      `<div><span>${SCORE_PARTS[part]}</span><b>${got} of ${of}</b><i><u
        style="width:${(got / of) * 100}%"></u></i></div>`,
  )}</div>
  <p class="s">The score out of 100 is the average of these four. ${when(
    missedBefore,
    `With the first version's pieces, only ${result.old} of ${result.key.length} items could have
      been built.`,
  )}</p>
  ${draftAgain()}
  ${scriptAsksFor(scene, result)}
  ${worksAsASet(result)}
  ${compareWithVideo(play)}
  ${videoRating(scene)}`;
}

// Draft the scene again live, to test the AI fairly: it sees only the script lines.
function draftAgain() {
  const reading = app.scriptStatus === 'read';
  const error = app.scriptStatus && !reading ? app.scriptStatus : '';
  return `<button class="go" data-a="live"${flag('disabled', !platform.claudeAi || reading)}>${
    reading ? 'Drafting this scene' : 'Draft this scene again with Claude'
  }</button>${when(reading, '<button data-a="stop">Stop</button>')}${when(
    error,
    `<p role="alert">${esc(error)}</p>`,
  )}<p class="s">Claude gets only the script lines, not the answer key. This is the fairest test.
    Undo brings back the current set.</p>`;
}

// Each item in the answer key, the line that asks for it, and whether the set has it in place.
function scriptAsksFor(scene, result) {
  const lineText = id => scene.text.find(line => line.id === id)?.t || '';
  const short = text => (text.length > 70 ? text.slice(0, 68) + '…' : text);
  return `<h3>What the script asks for</h3><table><tbody>${each(
    result.key,
    item => `<tr><td>${esc(item.n)}<br><small>“${esc(short(lineText(item.l)))}”</small></td>
      <td class="n ${item.placed ? '' : 'warn'}">${
        item.placed ? 'Yes' : item.found ? 'Wrong place' : 'Missing'
      }</td></tr>`,
  )}</tbody></table>`;
}

// The design checks, with up to four examples of what failed.
function worksAsASet(result) {
  return `<h3>Does it work as a set?</h3><table><tbody>${each(
    result.design,
    check =>
      `<tr><td>${check.n}${when(
        !check.ok,
        `<br><small>${check.b.slice(0, 4).map(esc).join('; ')}</small>`,
      )}</td><td class="n ${check.ok ? '' : 'warn'}">${check.ok ? 'Yes' : 'No'}</td></tr>`,
  )}</tbody></table>`;
}

function compareWithVideo(play) {
  const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${esc(text)}</a>`;
  return `<h3>Compare with the video</h3><p>${link(play.video.url, play.video.what)}</p>${each(
    play.video.notes,
    ([note, url, source]) => `<p class="why">${esc(note)} ${link(url, source)}</p>`,
  )}`;
}

// A person's 1 to 5 rating of the set against the production video, on each of RATE's questions.
function videoRating(scene) {
  const given = scene.rate.filter(Boolean);
  const average = given.reduce((a, b) => a + b, 0) / given.length;
  return `<p class="s">Watch it, then rate how close this set comes. 5 means just as effective,
    even if the design is different.</p><div class="rate">${each(
      RATING_QUESTIONS,
      (question, i) => `<label>${question}<select id="rt${i}" data-r="${i}"><option value="0">Not
      rated</option>${each(
        [1, 2, 3, 4, 5],
        v => `<option${flag('selected', scene.rate[i] === v)}>${v}</option>`,
      )}</select></label>`,
    )}</div>${when(given.length, `<p><b>Your video rating: ${average.toFixed(1)} of 5</b></p>`)}`;
}
