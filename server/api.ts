// All API routes. Used by the Vercel function (api/handler.ts) and the Node server (server/node.ts).
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { getStore, type Stored } from './store.js';
import { verifyMeter, buyToken, vtpassLive, DISCOS } from './vtpass.js';
import { paystackLive, startCheckout, verifyPayment } from './paystack.js';
import { demoBuilding } from './demo.js';
import { openPot, payShare, isFull, currentPot, cleanText, APPLIANCES, type Building, type Member, type SplitRule } from '../shared/model.js';

export interface Req { method: string; path: string; query: Record<string, string>; body: unknown; origin: string }
export interface Res { status: number; json?: unknown; redirect?: string }

const ok = (json: unknown): Res => ({ status: 200, json });
const bad = (status: number, error: string): Res => ({ status, json: { error } });
const id = (n = 8) => randomBytes(n).toString('hex');
const RULES: SplitRule[] = ['equal', 'rooms', 'appliances'];
const publicView = (s: Stored) => s.b; // adminKey never leaves the server

async function load(bid: string) {
  if (!/^[\w-]{6,40}$/.test(bid)) return null;
  return getStore().get(bid);
}

/** Read, change, write with a version check; retries if two people acted at once. */
async function update(bid: string, fn: (b: Building, s: Stored) => void | Res): Promise<Stored | Res> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const s = await load(bid);
    if (!s) return bad(404, 'Building not found');
    const r = fn(s.b, s);
    if (r && 'status' in r) return r;
    const next = { ...s, v: s.v + 1 };
    if (await getStore().put(next, s.v)) return next;
    await new Promise((r2) => setTimeout(r2, 40 + attempt * 60));
  }
  return bad(409, 'Too many people at once. Try again.');
}
const isRes = (x: Stored | Res): x is Res => 'status' in x && !('b' in x);

function sameKey(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** When the last share is in, one request wins the right to buy the token. */
async function maybeBuy(bid: string): Promise<Stored | Res> {
  let claimed = false;
  const s1 = await update(bid, (b) => {
    const p = currentPot(b);
    if (p && p.status === 'open' && isFull(p)) { p.status = 'buying'; claimed = true; }
  });
  if (isRes(s1) || !claimed) return s1;
  const p = currentPot(s1.b)!;
  try {
    let v;
    try {
      v = await buyToken(s1.b.disco, s1.b.meterNumber, p.target, '08011111111');
    } catch (e) {
      // The sample building is for trying the app. If the VTpass account refuses the
      // product, it falls back to a token clearly marked SIMULATED. Real buildings fail and can retry.
      if (!s1.b.sample || !/not whitelisted/i.test((e as Error).message)) throw e;
      v = await buyToken(s1.b.disco, s1.b.meterNumber, p.target, '08011111111', true);
    }
    return update(bid, (b) => {
      const q = b.pots.find((x) => x.id === p.id)!;
      q.status = 'bought';
      q.purchase = { token: v.token, units: v.units, amount: q.target, at: Date.now(), ref: v.ref, simulated: v.simulated, meterName: b.meterName };
      delete q.error;
    });
  } catch (e) {
    return update(bid, (b) => {
      const q = b.pots.find((x) => x.id === p.id)!;
      q.status = 'failed';
      q.error = (e as Error).message.slice(0, 200);
    });
  }
}

function parseMembers(raw: unknown): Member[] | string {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 40) return 'Add between 2 and 40 flats.';
  const out: Member[] = raw.map((m: Record<string, unknown>, i) => ({
    id: 'm' + (i + 1),
    name: cleanText(m.name, 30),
    flat: cleanText(m.flat, 20) || 'Flat ' + (i + 1),
    rooms: Math.max(1, Math.min(6, Math.floor(Number(m.rooms) || 1))),
    appliances: Array.isArray(m.appliances) ? (m.appliances as string[]).filter((a) => (APPLIANCES as readonly string[]).includes(a)) : [],
  }));
  if (out.some((m) => !m.name)) return 'Every flat needs a name.';
  return out;
}

export async function handle(req: Req): Promise<Res> {
  const parts = req.path.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const M = req.method.toUpperCase();
  try {
    if (M === 'GET' && parts[0] === 'config')
      return ok({ vtpass: vtpassLive() ? 'sandbox' : 'simulated', paystack: paystackLive() ? 'test' : 'simulated', store: getStore().kind, discos: DISCOS });

    if (M === 'POST' && parts[0] === 'meter' && parts[1] === 'verify') {
      const info = await verifyMeter(String(body.disco), String(body.meterNumber ?? '').trim());
      return ok(info);
    }

    if (M === 'POST' && parts[0] === 'demo') {
      const b = demoBuilding();
      const s: Stored = { b, adminKey: 'demo', v: 1 };
      await getStore().put(s, 0);
      return ok({ id: b.id });
    }

    if (M === 'POST' && parts[0] === 'buildings' && parts.length === 1) {
      const members = parseMembers(body.members);
      if (typeof members === 'string') return bad(400, members);
      const rule = RULES.includes(body.rule as SplitRule) ? (body.rule as SplitRule) : 'equal';
      const info = await verifyMeter(String(body.disco), String(body.meterNumber ?? '').trim());
      const now = Date.now();
      const b: Building = {
        id: id(6), name: cleanText(body.name, 40) || 'Our building', disco: String(body.disco), meterNumber: String(body.meterNumber).trim(),
        meterName: info.name, meterType: 'prepaid', rule, members, pots: [], ious: [], outages: [],
        ruleLog: [{ at: now, rule, by: members[0].name, note: 'Building set up' }], createdAt: now,
      };
      const adminKey = id(12);
      await getStore().put({ b, adminKey, v: 1 }, 0);
      return ok({ id: b.id, adminKey });
    }

    if (parts[0] === 'buildings' && parts[1]) {
      const bid = parts[1];
      const action = parts[2];
      if (M === 'GET' && !action) {
        const s = await load(bid);
        return s ? ok(publicView(s)) : bad(404, 'Building not found');
      }
      if (M !== 'POST') return bad(405, 'Method not allowed');

      if (action === 'pots') {
        const target = Math.round(Number(body.target));
        if (!(target >= 500 && target <= 500000)) return bad(400, 'Pot target must be between ₦500 and ₦500,000.');
        const r = await update(bid, (b) => {
          const p = currentPot(b);
          if (p && (p.status === 'open' || p.status === 'buying')) return bad(409, 'There is already an open pot.');
          const away = Array.isArray(body.away) ? (body.away as string[]).filter((x) => b.members.some((m) => m.id === x)) : [];
          if (away.length >= b.members.length) return bad(400, 'Someone has to be home to pay.');
          b.pots.push(openPot(b, target, 'p' + id(3), Date.now(), away).pot);
        });
        if (isRes(r)) return r;
        return ok(publicView(await maybeBuy(bid) as Stored));
      }

      if (action === 'pay') {
        const memberId = String(body.memberId), payerId = String(body.payerId || body.memberId);
        const s = await load(bid);
        if (!s) return bad(404, 'Building not found');
        const p = currentPot(s.b);
        const share = p?.shares.find((x) => x.memberId === memberId);
        if (!p || p.status !== 'open' || !share) return bad(409, 'No open pot for this flat.');
        if (share.paid) return bad(409, 'Already paid.');
        if (!s.b.members.some((m) => m.id === payerId)) return bad(400, 'Unknown payer.');
        if (paystackLive() && !s.b.sample) {
          const ref = `LC${bid}${p.id}${memberId}${id(3)}`.replace(/[^\w]/g, '');
          const url = await startCheckout(share.amount, ref, `${req.origin}/api/paystack/callback`, { buildingId: bid, potId: p.id, memberId, payerId });
          return ok({ checkoutUrl: url });
        }
        const r = await update(bid, (b) => {
          const q = currentPot(b)!;
          if (q.id !== p.id || q.status !== 'open') return bad(409, 'The pot closed while you were paying.');
          payShare(b, q, memberId, payerId, 'sim-' + id(4), Date.now());
        });
        if (isRes(r)) return r;
        return ok(publicView(await maybeBuy(bid) as Stored));
      }

      if (action === 'retry') {
        const r = await update(bid, (b) => { const p = currentPot(b); if (!p || p.status !== 'failed') return bad(409, 'Nothing to retry.'); p.status = 'open'; });
        if (isRes(r)) return r;
        return ok(publicView(await maybeBuy(bid) as Stored));
      }

      if (action === 'outage') {
        const r = await update(bid, (b) => {
          const last = b.outages[b.outages.length - 1] ?? 0;
          const bought = b.pots.filter((p) => p.purchase).map((p) => p.purchase!.at);
          const lastBuy = bought[bought.length - 1] ?? 0;
          if (last > lastBuy) return bad(409, 'Already marked. It counts once per token.');
          b.outages.push(Date.now());
        });
        return isRes(r) ? r : ok(publicView(r));
      }

      if (action === 'rule') {
        const rule = body.rule as SplitRule;
        if (!RULES.includes(rule)) return bad(400, 'Unknown rule.');
        const r = await update(bid, (b, s) => {
          if (!b.sample && !sameKey(String(body.adminKey ?? ''), s.adminKey)) return bad(403, 'Only the person who set up the building can change the rule.');
          b.rule = rule;
          b.ruleLog.push({ at: Date.now(), rule, by: cleanText(body.by, 30) || 'Admin', note: cleanText(body.note, 80) || undefined });
        });
        return isRes(r) ? r : ok(publicView(r));
      }
      return bad(404, 'Unknown action');
    }

    if (M === 'GET' && parts[0] === 'paystack' && parts[1] === 'callback') {
      const ref = String(req.query.reference ?? req.query.trxref ?? '');
      if (!/^\w{6,100}$/.test(ref)) return bad(400, 'Bad reference');
      const v = await verifyPayment(ref);
      const bid = v.meta?.buildingId;
      if (!v.ok || !bid) return { status: 302, redirect: `/b/${bid ?? ''}?paid=0` };
      const r = await update(bid, (b) => {
        const p = b.pots.find((x) => x.id === v.meta.potId);
        const s = p?.shares.find((x) => x.memberId === v.meta.memberId);
        if (!p || !s || s.paid) return; // already recorded (refresh, or webhook got there first)
        if (Math.round(v.amount) !== Math.round(s.amount)) return bad(400, 'Amount does not match the share.');
        payShare(b, p, v.meta.memberId, v.meta.payerId, ref, Date.now());
      });
      if (!isRes(r)) await maybeBuy(bid);
      return { status: 302, redirect: `/b/${bid}?paid=1` };
    }

    return bad(404, 'Not found');
  } catch (e) {
    return bad(400, (e as Error).message);
  }
}
