// Static server for ./dist with SPA fallback. /api/* answers 503 (the gate has no API). Used by run.mjs and landing-check.mjs.
import {createServer} from 'node:http';
import {readFileSync, existsSync, statSync} from 'node:fs';
import {join, extname} from 'node:path';

const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml'};

export async function serveDist() {
  if (!existsSync('dist/index.html')) { console.error('dist/ is missing: run npm run build first'); process.exit(1); }
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) { res.writeHead(503, {'Content-Type': 'application/json'}); res.end('{"error":"gate has no API"}'); return; }
    let rel;
    try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
    if (rel.includes('..')) { res.writeHead(400); res.end(); return; }
    let file = join('dist', rel);
    if (!existsSync(file) || !statSync(file).isFile() || !extname(file)) file = 'dist/index.html';
    res.writeHead(200, {'Content-Type': MIME[extname(file)] || 'application/octet-stream'});
    res.end(readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return {server, base: 'http://127.0.0.1:' + server.address().port};
}
