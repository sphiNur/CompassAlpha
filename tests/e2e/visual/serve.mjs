/**
 * Serves a built web app (a `dist` directory) for the visual tests: the
 * files as they are, and the page itself for any other address, as the
 * production server does. Plain Node, with nothing to install: it runs
 * inside the browser image, which has no bun.
 *
 *   node serve.mjs <dist> <port>
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const [dist, port] = [resolve(process.argv[2] ?? ''), Number(process.argv[3])];
if (!existsSync(join(dist, 'index.html')) || !port) {
  console.error('usage: node serve.mjs <dist with an index.html> <port>');
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  // The app's API is not here: the page under test calls none.
  if (path.startsWith('/trpc') || path.startsWith('/health') || path === '/ws') {
    res.writeHead(404).end();
    return;
  }
  let file = join(dist, path);
  if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) {
    file = join(dist, 'index.html');
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`serving ${dist} on http://127.0.0.1:${port}`));
