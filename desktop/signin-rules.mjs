// The rule for "Sign in with Claude", kept free of Electron so it can be tested alone: where the
// sign-in page is in the sign-in tool's output. The address is opened in the person's browser, so
// it is checked strictly first.

// The sign-in page address the tool prints, or null. Real sign-ins use https; a test stand-in
// for the tool serves its page on this computer over http.
export function authorizeUrlFrom(output) {
  const match = /(https?:\/\/[^\s]+\/oauth\/authorize\?[^\s]+)/.exec(output);
  if (!match) return null;
  const url = new URL(match[1]);
  return url.protocol === 'https:' || isThisComputer(url) ? url.href : null;
}

const isThisComputer = url =>
  url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');
