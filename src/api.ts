import type { Building } from '../shared/model';

export interface Config { vtpass: 'sandbox' | 'simulated'; paystack: 'test' | 'simulated'; store: string; discos: { id: string; name: string }[] }

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  let j: unknown = null;
  try { j = await r.json(); } catch { /* not json */ }
  if (!r.ok) throw new Error((j as { error?: string })?.error || `Something went wrong (${r.status}). Check your connection and try again.`);
  return j as T;
}

export const api = {
  config: () => req<Config>('GET', 'config'),
  verify: (disco: string, meterNumber: string) => req<{ name: string; address?: string; simulated: boolean }>('POST', 'meter/verify', { disco, meterNumber }),
  demo: () => req<{ id: string }>('POST', 'demo'),
  create: (body: unknown) => req<{ id: string; adminKey: string }>('POST', 'buildings', body),
  building: (id: string) => req<Building>('GET', 'buildings/' + id),
  openPot: (id: string, target: number, away: string[]) => req<Building>('POST', `buildings/${id}/pots`, { target, away }),
  pay: (id: string, memberId: string, payerId: string) => req<Building | { checkoutUrl: string }>('POST', `buildings/${id}/pay`, { memberId, payerId }),
  retry: (id: string) => req<Building>('POST', `buildings/${id}/retry`),
  outage: (id: string) => req<Building>('POST', `buildings/${id}/outage`),
  rule: (id: string, rule: string, adminKey: string, by: string, note: string) => req<Building>('POST', `buildings/${id}/rule`, { rule, adminKey, by, note }),
};

export const local = {
  me: (bid: string) => localStorage.getItem('lc.me.' + bid),
  setMe: (bid: string, m: string | null) => (m ? localStorage.setItem('lc.me.' + bid, m) : localStorage.removeItem('lc.me.' + bid)),
  admin: (bid: string) => localStorage.getItem('lc.admin.' + bid) || '',
  setAdmin: (bid: string, k: string) => localStorage.setItem('lc.admin.' + bid, k),
  recent: (): { id: string; name: string }[] => { try { return JSON.parse(localStorage.getItem('lc.recent') || '[]'); } catch { return []; } },
  addRecent: (id: string, name: string) => {
    const list = local.recent().filter((x) => x.id !== id);
    localStorage.setItem('lc.recent', JSON.stringify([{ id, name }, ...list].slice(0, 6)));
  },
};
