// Plain Node server for a VPS: serves the built app from dist/ and the API on /api.
import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { handle } from './api.js';

const PORT = Number(process.env.PORT || 8787);
const DIST = path.resolve(process.env.DIST_DIR || 'dist');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };

async function readBody(req: http.IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) { size += (c as Buffer).length; if (size > 100_000) throw new Error('Body too large'); chunks.push(c as Buffer); }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return {}; }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    try {
      const proto = (req.headers['x-forwarded-proto'] as string) || 'http';
      const r = await handle({ method: req.method || 'GET', path: url.pathname, query: Object.fromEntries(url.searchParams), body: await readBody(req), origin: `${proto}://${req.headers.host}` });
      if (r.redirect) { res.writeHead(302, { Location: r.redirect }); return res.end(); }
      res.writeHead(r.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(r.json));
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: (e as Error).message }));
    }
  }
  const safe = path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(DIST, safe);
  if (!file.startsWith(DIST)) { res.writeHead(400); return res.end(); }
  try { if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html'); } catch { file = path.join(DIST, 'index.html'); }
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': file.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(PORT, () => console.log(`Light Contri on http://localhost:${PORT}`));
