// Runs the same app without Cloudflare: `npm start`. Uses only what ships with Node.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './app.js';

const ROOT = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const HEADERS = Object.fromEntries((await readFile(join(ROOT, '_headers'), 'utf8')).split('\n').filter((l) => /^\s+\S/.test(l))
  .map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));

export function start(env = process.env, port = Number(env.PORT ?? 3000)) {
  const server = createServer(async (q, s) => {
    try {
      const base = env.APP_URL ?? `http://localhost:${port}`;
      const url = new URL(q.url, base);
      const res = await handle(new Request(url, { method: q.method, headers: q.headers }), { ...env, APP_URL: base });
      if (res) {
        s.statusCode = res.status;
        res.headers.forEach((v, k) => k !== 'set-cookie' && s.setHeader(k, v));
        if (res.headers.getSetCookie().length) s.setHeader('set-cookie', res.headers.getSetCookie());
        return s.end(Buffer.from(await res.arrayBuffer()));
      }
      const name = normalize(decodeURIComponent(url.pathname)).replace(/\/$/, '/index.html').replace(/^\/friend$/, '/friend.html');
      const file = join(ROOT, name);
      if (!file.startsWith(ROOT) || !TYPES[extname(file)]) throw Object.assign(new Error(), { code: 'ENOENT' });
      const body = await readFile(file);
      s.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] }).end(body);
    } catch (e) {
      const missing = e.code === 'ENOENT';
      if (!missing) console.error(e.name);
      s.writeHead(missing ? 404 : 500, { 'content-type': 'text/plain' }).end(missing ? 'Asset not found. Probably legs.' : 'Something broke.');
    }
  });
  return new Promise((ok) => server.listen(port, () => ok(server)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await start();
  console.log(`On shift at ${process.env.APP_URL ?? `http://localhost:${process.env.PORT ?? 3000}`}`);
}
