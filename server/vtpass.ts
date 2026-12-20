// VTpass electricity vending (https://www.vtpass.com/documentation/). Sandbox by default.
// Without keys it simulates the same flow and marks every result as simulated.
import { randomInt } from 'node:crypto';

const base = () => (process.env.VTPASS_BASE_URL || 'https://sandbox.vtpass.com/api').replace(/\/$/, '');
export const vtpassLive = () => Boolean(process.env.VTPASS_API_KEY && process.env.VTPASS_SECRET_KEY);
// Used only in simulation, to turn naira into units. NERC's Band A rate; override with SIM_NAIRA_PER_KWH.
const simRate = () => Number(process.env.SIM_NAIRA_PER_KWH || 209.5);

export const DISCOS: { id: string; name: string }[] = [
  { id: 'ikeja-electric', name: 'Ikeja Electric (IKEDC)' },
  { id: 'eko-electric', name: 'Eko Electric (EKEDC)' },
  { id: 'abuja-electric', name: 'Abuja Electric (AEDC)' },
  { id: 'ibadan-electric', name: 'Ibadan Electric (IBEDC)' },
  { id: 'enugu-electric', name: 'Enugu Electric (EEDC)' },
  { id: 'portharcourt-electric', name: 'Port Harcourt Electric (PHED)' },
  { id: 'kano-electric', name: 'Kano Electric (KEDCO)' },
  { id: 'kaduna-electric', name: 'Kaduna Electric' },
  { id: 'jos-electric', name: 'Jos Electric (JED)' },
  { id: 'benin-electric', name: 'Benin Electric (BEDC)' },
];

/** VTpass wants request_id to start with the Lagos date and time, YYYYMMDDHHmm. */
export function requestId(now = new Date(), suffix = randomInt(1e8, 1e9).toString(36)): string {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g('year')}${g('month')}${g('day')}${g('hour')}${g('minute')}${suffix}`;
}

async function post(pathname: string, body: unknown) {
  const r = await fetch(base() + pathname, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': process.env.VTPASS_API_KEY!, 'secret-key': process.env.VTPASS_SECRET_KEY! },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  try { return JSON.parse(text) as Record<string, unknown>; } catch { throw new Error(`VTpass replied ${r.status}: ${text.slice(0, 120)}`); }
}

export interface MeterInfo { name: string; address?: string; simulated: boolean }

export async function verifyMeter(serviceID: string, meter: string): Promise<MeterInfo> {
  if (!/^\d{6,13}$/.test(meter)) throw new Error('A meter number is 6 to 13 digits.');
  if (!DISCOS.some((d) => d.id === serviceID)) throw new Error('Unknown DisCo.');
  if (!vtpassLive()) return { name: 'Test meter (simulated)', address: undefined, simulated: true };
  const j = await post('/merchant-verify', { billersCode: meter, serviceID, type: 'prepaid' });
  const c = (j.content ?? {}) as Record<string, unknown>;
  if (j.code !== '000' || c.error || c.WrongBillersCode) throw new Error(String(c.error || 'The DisCo did not recognise that meter number.'));
  return { name: String(c.Customer_Name ?? 'Meter found'), address: c.Address ? String(c.Address) : undefined, simulated: false };
}

export interface Vend { token: string; units: number | null; ref: string; simulated: boolean }

/** Pulls the token and units out of VTpass's reply; field names differ between DisCos. */
export function parseVend(j: Record<string, unknown>): { token: string | null; units: number | null } {
  const flat: Record<string, unknown> = { ...j, ...((j.content as object) ?? {}), ...(((j.content as Record<string, unknown>)?.transactions as object) ?? {}) };
  const raw = [flat.token, flat.Token, flat.mainToken, flat.purchased_code].find((x) => typeof x === 'string' && /\d{4}/.test(x)) as string | undefined;
  const digits = raw ? raw.replace(/^[^\d]*/, '').match(/[\d\s-]{16,}/)?.[0].replace(/\D/g, '') ?? null : null;
  const u = [flat.units, flat.Units, flat.mainTokenUnits].map((x) => (x == null ? NaN : parseFloat(String(x)))).find((x) => !Number.isNaN(x));
  return { token: digits, units: u ?? null };
}

export async function buyToken(serviceID: string, meter: string, amount: number, phone: string, simulate = false): Promise<Vend> {
  const ref = requestId();
  if (simulate || !vtpassLive()) {
    const token = Array.from({ length: 20 }, () => randomInt(10)).join('');
    return { token, units: Math.round((amount / simRate()) * 10) / 10, ref, simulated: true };
  }
  const j = await post('/pay', { request_id: ref, serviceID, billersCode: meter, variation_code: 'prepaid', amount, phone });
  const status = (((j.content as Record<string, unknown>)?.transactions as Record<string, unknown>)?.status as string) ?? '';
  if (j.code !== '000' || !/delivered|successful/i.test(status)) throw new Error(`Token not bought: ${String(j.response_description ?? status ?? j.code)}`);
  const { token, units } = parseVend(j);
  if (!token) throw new Error('Paid, but the reply had no token. Requery reference ' + ref);
  return { token, units, ref, simulated: false };
}

export function formatToken(t: string) { return t.replace(/(\d{4})(?=\d)/g, '$1 '); }
