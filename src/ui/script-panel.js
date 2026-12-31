// The Script tab: the scene's script with its linked words, editing a line, reading a new script
// with an AI service, and the desktop app's key settings.
import { hasWord, findWord } from '../engine/link.js';
import { esc } from '../engine/units.js';
import { when, each, flag, options } from './html.js';
import { AI_NAME, canReadScripts } from './reading.js';
import { signInControls } from './claude-signin.js';
import { demoPicker } from './demos.js';
import { app, currentScene, isLinkBroken, platform, sceneProps } from './state.js';

const KEY_SAVED_HINT = 'Saved. Paste a new key to replace it.';

export function scriptPanel() {
  const scene = currentScene();
  return `<h2>${esc(scene.title)}</h2>${when(scene.text.length, scriptText(scene))}
  ${when(scene.text.length, reviseBox())}
  ${readAnotherScript()}
  <div class="row">${when(platform.fileSaver, '<button data-a="save">Save project file</button>')}
    <button data-a="open">Open project file</button></div>
  <button data-a="reset">Go back to the sample</button>`;
}

function scriptText(scene) {
  const source =
    app.project.name === 'The Last Letter'
      ? ' Sample script written for this demo.'
      : scene.test
        ? ' Set directions and key lines from the Project Gutenberg text.'
        : '';
  return `<p class="s">Underlined words are pieces on stage; dotted ones are props.
    Edit a line and the set follows.${source}</p>
  <div class="scr">${each(scene.text, line =>
    app.editingLineId === line.id ? lineEditor(line) : scriptLine(scene, line),
  )}</div>`;
}

// Paste a revised version of this scene; Compare shows what would change before anything does.
function reviseBox() {
  return `<details><summary>Revise this scene</summary>
    <p class="s">Paste the revised scene. Compare shows what changed and how the set follows, and
      changes nothing until you choose Apply. Undo brings back the current version.</p>
    <textarea id="revision" aria-label="Revised scene" rows="6"></textarea>
    <button data-a="revise">Compare with the current script</button>
  </details>`;
}

function lineEditor(line) {
  return `<div class="ed">
    <textarea id="le" rows="3" aria-label="Edit script line">${esc(line.t)}</textarea>
    <div class="row"><button class="go" data-a="saveLine">Save line</button>
      <button data-a="cancelEdit">Cancel</button></div>
  </div>`;
}

// One line of script, with its linked words as buttons, and pieces suggested by the line (linked
// to it but not named in it) listed under it.
function scriptLine(scene, line) {
  const suggested = scene.pieces.filter(
    piece => piece.line === line.id && (!piece.word || !hasWord(line.t, piece.word)),
  );
  const suggestions = suggested
    .map(piece => `<button class="lk" data-find="${piece.id}">${esc(piece.name)}</button>`)
    .join(', ');
  return `<div class="ln" id="L${line.id}">
    <p>${linkedWords(scene, line)}${when(
      suggested.length,
      `<br><small>Suggested from this: ${suggestions}</small>`,
    )}</p>
    <button data-a="edit" data-id="${line.id}" aria-label="Edit line: ${esc(line.t)}">Edit</button>
  </div>`;
}

// The line's text, escaped, with each word linked to a piece or prop made a button. Pieces have a
// solid underline, props a dotted one (class pr). Links that overlap an earlier one are skipped.
function linkedWords(scene, line) {
  const text = line.t;
  const linkedHere = item => item.line === line.id && item.word && hasWord(text, item.word);
  const links = [
    ...scene.pieces.filter(linkedHere).map(piece => ({ piece, word: piece.word })),
    ...sceneProps(scene)
      .filter(linkedHere)
      .map(prop => ({ prop, word: prop.word })),
  ]
    .map(link => ({ ...link, start: findWord(text, link.word) }))
    .sort((a, b) => a.start - b.start);
  let html = '';
  let done = 0;
  for (const { piece, prop, word, start } of links) {
    if (start < done) continue;
    const button = piece
      ? `<button class="lk ${isLinkBroken(piece) ? 'bad' : ''}" data-find="${piece.id}">`
      : `<button class="lk pr" data-prop="${prop.id}" title="Prop">`;
    html +=
      esc(text.slice(done, start)) + button + esc(text.substr(start, word.length)) + '</button>';
    done = start + word.length;
  }
  return html + esc(text.slice(done));
}

function readAnotherScript() {
  const reading = app.scriptStatus === 'read';
  const error = app.scriptStatus && !reading ? app.scriptStatus : '';
  const canRead = canReadScripts();
  const reader = platform.desktop ? esc(AI_NAME[app.aiProvider]) : 'Claude';
  return `<h3>Read another script</h3>
  <p class="s">Paste a scene or a whole play. ${reader} drafts a set for each scene, follows any set
    description, and fills the gaps to suit the story and period.</p>
  ${demoPicker()}
  <button data-a="open">Open a script file: ${when(platform.desktop, 'PDF, ')}Final Draft,
    Fountain or text</button>
  <textarea id="draft" aria-label="Script text" placeholder="INT. KITCHEN, 1958. MORNING.">${esc(
    app.project.draft,
  )}</textarea>
  ${
    reading
      ? `<button data-a="stop">Stop reading</button><p role="status">${esc(
          app.readProgress || 'Reading the script. This can take a minute.',
        )}</p>`
      : `<button class="go" data-a="read"${flag('disabled', !canRead)}>Draft sets from this
          script</button>`
  }
  ${when(error, `<p role="alert">${esc(error)}</p>`)}${when(
    !platform.claudeAi && !platform.desktop,
    `<p class="s">Script reading is not available in this copy yet. It works in the desktop app
      and the version on claude.ai.</p>`,
  )}
  ${when(platform.desktop, keySettings())}`;
}

// Desktop app only: which AI service reads scripts, signing in with Claude, and an API key. The
// page can save and remove the key but never read it back.
function keySettings() {
  const service = esc(AI_NAME[app.aiProvider]);
  const saved = app.aiKeySaved;
  const claude = app.aiProvider === 'anthropic';
  const ready = saved || (claude && app.claudeSignedIn);
  const status = saved
    ? service + ', key saved'
    : claude && app.claudeSignedIn
      ? 'Claude, signed in'
      : claude
        ? 'sign in to read scripts'
        : 'add a key to read scripts';
  return `<details${flag('open', !ready || app.signingIn)}>
    <summary>AI service: ${status}</summary>
    <label>Service<select id="aiprov">${options(Object.entries(AI_NAME), app.aiProvider)}</select>
    </label>${when(claude, signInControls())}
    <label>${claude ? 'Or use an API key' : 'API key'}<input id="aikey" type="password"
      autocomplete="off" spellcheck="false"
      placeholder="${saved ? KEY_SAVED_HINT : 'Paste your API key'}"></label>
    <div class="row"><button data-a="savekey">Save key</button>${when(
      saved,
      '<button data-a="dropkey">Remove key</button>',
    )}</div>
    <p class="s">The key is encrypted by your computer and never leaves it except to reach
      ${service}. While a script is read, its text goes to ${service} and the cost is billed to
      your account.</p>
  </details>`;
}
