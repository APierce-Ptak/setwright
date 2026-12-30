// Local preview server. Serves src/ to this computer only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';
const root = resolve(fileURLToPath(new URL('./src', import.meta.url))),
  types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
createServer(async (q, r) => {
  try {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname),
      f = resolve(root, '.' + (p === '/' ? '/index.html' : p));
    if (!f.startsWith(root + sep)) throw 0;
    const b = await readFile(f);
    r.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(b);
  } catch {
    r.writeHead(404).end('Not found');
  }
}).listen(8123, '127.0.0.1', () => console.log('Open http://localhost:8123'));
