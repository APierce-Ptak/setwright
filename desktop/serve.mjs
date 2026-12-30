// Serving the page: the files in src/ at app://setstage/, with a strict content security policy. Nothing outside src/ is ever served.

// Setwright desktop shell. Serves src/ at app://setstage/ in a locked-down window,
// and does everything that touches the computer: files, dialogs, keys.
import { app } from 'electron';
import { readFile } from 'node:fs/promises';
import { join, resolve, sep, extname } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
// The page may load only its own files. It never reaches the internet; AI calls will go through
// this process.
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; " +
  "form-action 'none'; frame-ancestors 'none'; object-src 'none'";
// ---------- serving the page ----------
const missing = () => new Response('Not found', { status: 404 });
export async function serve(req) {
  const u = new URL(req.url);
  if (u.host !== 'setstage') return missing();
  const root = join(app.getAppPath(), 'src');
  let f;
  try {
    f = resolve(root, '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
  } catch {
    return missing();
  }
  if (!f.startsWith(root + sep)) return missing();
  try {
    return new Response(await readFile(f), {
      headers: {
        'content-type': TYPES[extname(f)] || 'application/octet-stream',
        'content-security-policy': CSP,
        'x-content-type-options': 'nosniff',
      },
    });
  } catch {
    return missing();
  }
}
