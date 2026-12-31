// The Script tab's "Sign in with Claude" controls (desktop app only): a button that opens
// Anthropic's sign-in in a pop-up, what to do if it cannot finish there, and Sign out. The main
// process does the signing in (desktop/claude-signin.mjs); the page only starts it and hears how
// it went. Buttons use data-sa (sign-in action).
import { byId } from './dom.js';
import { app, draw, platform } from './state.js';

// What each way a sign-in can end tells the person.
const RESULT_MESSAGES = {
  'signed-in': 'Signed in to your Anthropic account.',
  canceled: 'Sign-in canceled.',
  timeout: 'Signing in took too long. Try again.',
  'no-tool':
    "This copy of Setwright is missing Anthropic's sign-in tool. Reinstall it, or use an API key.",
  error: 'Signing in did not finish. Try again, or use an API key.',
};

const SIGN_OUT_MESSAGES = {
  'signed-out': 'Signed out.',
  'removed-here':
    'Signed out on this computer. Anthropic could not be reached to end the sign-in there.',
  error: 'Signing out did not finish. Try again.',
};

// The controls, for when Claude is the chosen service.
export function signInControls() {
  if (app.claudeSignedIn)
    return `<p class="s">Signed in to your Anthropic account. Reading a script is billed to it.</p>
      <button data-sa="out">Sign out</button>`;
  if (app.signingIn)
    return `<p role="status">Finish signing in in the pop-up window.</p>
      <p class="s">If signing in sends you an email link, or the pop-up gets stuck, open the page in
        your own browser, sign in there, and paste the code it shows here.</p>
      <div class="row"><button data-sa="browser">Open in my browser instead</button></div>
      <label>Code from the page<input id="signincode" autocomplete="off" spellcheck="false"></label>
      <button data-sa="code">Use this code</button>`;
  return `<button class="go" data-sa="start">Sign in with Claude</button>
    <p class="s">Opens Anthropic's sign-in in a pop-up, so you do not need a key. It uses your
      Anthropic developer account (platform.claude.com), which bills separately from a Claude Pro
      plan; Max and Team plans include monthly API credits for it.</p>`;
}

// Ask the desktop app whether this computer is signed in. Unknown is shown as signed out.
export const checkSignIn = () =>
  platform.desktop?.signIn
    ?.status()
    .then(signedIn => {
      app.claudeSignedIn = signedIn;
      if (app.tab === 'script') draw();
    })
    .catch(() => {});

const SIGN_IN_ACTIONS = {
  async start() {
    app.signingIn = true;
    draw();
    let result;
    try {
      result = await platform.desktop.signIn.start();
    } catch {
      result = 'error';
    }
    app.signingIn = false;
    app.claudeSignedIn = result === 'signed-in';
    app.message = RESULT_MESSAGES[result] || RESULT_MESSAGES.error;
    draw();
  },

  browser() {
    platform.desktop.signIn.inBrowser();
  },

  async code() {
    const accepted = await platform.desktop.signIn.code(byId('signincode')?.value || '');
    if (!accepted) {
      app.message = 'That code does not look right. Copy the whole code from the page.';
      draw();
    }
  },

  async out() {
    const result = await platform.desktop.signIn.out().catch(() => 'error');
    app.message = SIGN_OUT_MESSAGES[result] || SIGN_OUT_MESSAGES.error;
    await checkSignIn();
    draw();
  },
};

byId('panel').addEventListener('click', e => {
  const name = e.target.closest('button')?.dataset.sa;
  // Own keys only, so a name like toString can never reach a built-in.
  if (Object.hasOwn(SIGN_IN_ACTIONS, name)) SIGN_IN_ACTIONS[name]();
});
