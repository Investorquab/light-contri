// Vercel serverless entry: vercel.json rewrites every /api/* request here, with the
// original path in ?__path=, and this passes it to the shared handler.
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handle } from '../server/api.js';

export default async function (req: VercelRequest, res: VercelResponse) {
  const url = new URL(req.url || '/', 'http://x');
  const rewritten = url.searchParams.get('__path');
  url.searchParams.delete('__path');
  const path = rewritten !== null ? '/api/' + rewritten : url.pathname;
  const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
  const r = await handle({
    method: req.method || 'GET', path, query: Object.fromEntries(url.searchParams),
    body: typeof req.body === 'string' ? safeJson(req.body) : req.body, origin: `${proto}://${req.headers.host}`,
  });
  if (r.redirect) return res.redirect(302, r.redirect);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(r.status).json(r.json);
}
function safeJson(s: string) { try { return JSON.parse(s); } catch { return {}; } }
