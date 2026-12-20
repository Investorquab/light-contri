// Vercel serverless entry: every /api/* request goes to the shared handler.
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handle } from '../server/api.js';

export default async function (req: VercelRequest, res: VercelResponse) {
  const url = new URL(req.url || '/', 'http://x');
  const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
  const r = await handle({
    method: req.method || 'GET', path: url.pathname, query: Object.fromEntries(url.searchParams),
    body: typeof req.body === 'string' ? safeJson(req.body) : req.body, origin: `${proto}://${req.headers.host}`,
  });
  if (r.redirect) return res.redirect(302, r.redirect);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(r.status).json(r.json);
}
function safeJson(s: string) { try { return JSON.parse(s); } catch { return {}; } }
