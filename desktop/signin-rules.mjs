// The rules for "Sign in with Claude", kept free of Electron so they can be tested alone: where
// the sign-in page is in the sign-in tool's output, the code on Anthropic's callback page, which
// pages the pop-up may open, and what a pasted code may look like. Everything here reads text
// from outside the app (the tool's output, page addresses, what a person pastes), so it is checked
// strictly before use.

// The sign-in page address the tool prints, or null. Real sign-ins use https; a test stand-in
// for the tool serves its page on this computer over http.
export function authorizeUrlFrom(output) {
  const match = /(https?:\/\/[^\s]+\/oauth\/authorize\?[^\s]+)/.exec(output);
  if (!match) return null;
  const url = new URL(match[1]);
  return url.protocol === 'https:' || isThisComputer(url) ? url.href : null;
}

// Anthropic's callback page carries the sign-in code and a check value (state) in its address.
// The tool takes them as "<code>#<state>", the form the page shows for pasting. null if this is
// not that page or the values are not plain tokens.
export function codeFromCallback(address) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (!url.pathname.endsWith('/oauth/code/callback')) return null;
  if (url.protocol !== 'https:' && !isThisComputer(url)) return null;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!isToken(code)) return null;
  return isToken(state) ? `${code}#${state}` : code;
}

// Pages the pop-up may open: any secure page, since signing in can pass through Google or another
// account provider, and pages on this computer for the test stand-in. Nothing else.
export function allowedInPopup(address) {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' || isThisComputer(url);
  } catch {
    return false;
  }
}

// A code a person pasted from Anthropic's page: "<code>#<state>" or a bare code, as one line of
// plain token characters, so nothing else can reach the tool.
export function pastedCode(text) {
  const trimmed = String(text ?? '').trim();
  const [code, state, extra] = trimmed.split('#');
  if (extra !== undefined || !isToken(code)) return null;
  if (state !== undefined && !isToken(state)) return null;
  return trimmed;
}

const isToken = value =>
  typeof value === 'string' && value.length > 0 && value.length <= 2000 && /^[\w.~-]+$/.test(value);

const isThisComputer = url =>
  url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');
