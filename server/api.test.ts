import { describe, it, expect, beforeEach } from 'vitest';
import { handle } from './api.js';
import { setStore, MemoryStore } from './store.js';
import { requestId, parseVend } from './vtpass.js';
import type { Building } from '../shared/model.js';

const call = (method: string, path: string, body?: unknown) => handle({ method, path, query: {}, body, origin: 'http://x' });

beforeEach(() => { setStore(new MemoryStore()); delete process.env.VTPASS_API_KEY; delete process.env.PAYSTACK_SECRET_KEY; });

describe('API (simulated VTpass and Paystack)', () => {
  it('demo: last two shares fill the pot and a token is bought once', async () => {
    const { json } = await call('POST', '/api/demo');
    const bid = (json as { id: string }).id;
    let b = (await call('GET', '/api/buildings/' + bid)).json as Building;
    expect(b.pots.at(-1)!.status).toBe('open');
    const unpaid = b.pots.at(-1)!.shares.filter((s) => !s.paid).map((s) => s.memberId);
    expect(unpaid).toEqual(['m5', 'm6']);
    b = (await call('POST', `/api/buildings/${bid}/pay`, { memberId: 'm5' })).json as Building;
    expect(b.pots.at(-1)!.status).toBe('open');
    b = (await call('POST', `/api/buildings/${bid}/pay`, { memberId: 'm6', payerId: 'm5' })).json as Building;
    const p = b.pots.at(-1)!;
    expect(p.status).toBe('bought');
    expect(p.purchase!.token).toMatch(/^\d{20}$/);
    expect(p.purchase!.simulated).toBe(true);
    expect(b.ious.at(-1)).toMatchObject({ from: 'm6', to: 'm5' });
    expect((await call('POST', `/api/buildings/${bid}/pay`, { memberId: 'm6' })).status).toBe(409);
  });

  it('concurrent last payments buy only one token', async () => {
    const bid = ((await call('POST', '/api/demo')).json as { id: string }).id;
    await Promise.all([call('POST', `/api/buildings/${bid}/pay`, { memberId: 'm5' }), call('POST', `/api/buildings/${bid}/pay`, { memberId: 'm6' })]);
    const b = (await call('GET', '/api/buildings/' + bid)).json as Building;
    expect(b.pots.at(-1)!.status).toBe('bought');
    expect(b.pots.filter((p) => p.status === 'buying')).toHaveLength(0);
  });

  it('creates a building, refuses rule change without the admin key, opens a pot', async () => {
    const r = await call('POST', '/api/buildings', { name: 'Test', disco: 'ikeja-electric', meterNumber: '1111111111111', rule: 'equal', members: [{ name: 'A' }, { name: 'B', rooms: 2 }] });
    const { id: bid, adminKey } = r.json as { id: string; adminKey: string };
    expect((await call('POST', `/api/buildings/${bid}/rule`, { rule: 'rooms', adminKey: 'nope' })).status).toBe(403);
    expect((await call('POST', `/api/buildings/${bid}/rule`, { rule: 'rooms', adminKey, by: 'A' })).status).toBe(200);
    const b = (await call('POST', `/api/buildings/${bid}/pots`, { target: 3000 })).json as Building;
    expect(b.pots[0].shares.map((s) => s.amount)).toEqual([1000, 2000]);
    expect(JSON.stringify(b)).not.toContain(adminKey);
    expect((await call('POST', `/api/buildings/${bid}/pots`, { target: 3000 })).status).toBe(409);
  });

  it('validates input', async () => {
    expect((await call('POST', '/api/buildings', { disco: 'ikeja-electric', meterNumber: '12', members: [{ name: 'A' }, { name: 'B' }] })).status).toBe(400);
    expect((await call('POST', '/api/buildings', { disco: 'ikeja-electric', meterNumber: '1111111111111', members: [{ name: 'A' }] })).status).toBe(400);
    expect((await call('GET', '/api/buildings/../../etc')).status).not.toBe(200);
    expect((await call('GET', '/api/buildings/nope-not-here')).status).toBe(404);
  });
});

describe('VTpass helpers', () => {
  it('request_id starts with Lagos time', () => {
    expect(requestId(new Date('2026-12-20T03:05:00Z'), 'abc')).toBe('202612200405abc');
  });
  it('reads tokens and units from different reply shapes', () => {
    expect(parseVend({ purchased_code: 'Token : 1234-5678-9012-3456-7890', units: '79.9 kWh' })).toEqual({ token: '12345678901234567890', units: 79.9 });
    expect(parseVend({ content: { transactions: { status: 'delivered' } }, mainToken: '42662136502463214452', mainTokenUnits: 16.2 })).toEqual({ token: '42662136502463214452', units: 16.2 });
    expect(parseVend({ token: 'none' }).token).toBeNull();
  });
});
