// Light Contri: the rules of a building's light pot. Pure functions, used by server and app.

export type SplitRule = 'equal' | 'rooms' | 'appliances';
export const APPLIANCES = ['AC', 'Freezer', 'Fridge', 'Water heater', 'Pressing iron', 'Electric cooker'] as const;
// Weight each heavy appliance adds on top of a flat's base weight of 1 (agreed by the building, shown in Rules).
export const APPLIANCE_WEIGHT: Record<string, number> = { AC: 1, Freezer: 0.75, Fridge: 0.5, 'Water heater': 0.75, 'Pressing iron': 0.25, 'Electric cooker': 1 };

export interface Member { id: string; name: string; flat: string; rooms: number; appliances: string[] }

export interface Share {
  memberId: string;
  base: number; // share from the split rule
  iouIn: number; // owed from last time (adds)
  iouOut: number; // credit from covering someone (subtracts)
  amount: number; // what this member pays now
  paid: boolean;
  paidAt?: number;
  paidBy?: string; // memberId who paid it (self or a neighbour covering)
  ref?: string;
  excused?: boolean; // away: pays nothing this time
}

export interface Purchase { token: string; units: number | null; amount: number; at: number; ref: string; simulated: boolean; meterName?: string }

export interface Pot {
  id: string;
  target: number;
  openedAt: number;
  rule: SplitRule;
  status: 'open' | 'buying' | 'bought' | 'failed';
  shares: Share[];
  purchase?: Purchase;
  error?: string;
}

export interface Iou { from: string; to: string; amount: number; potId: string; at: number; settledIn?: string }

export interface RuleChange { at: number; rule: SplitRule; by: string; note?: string }

export interface Building {
  id: string;
  name: string;
  disco: string; // VTpass serviceID, e.g. ikeja-electric
  meterNumber: string;
  meterName?: string;
  meterType: 'prepaid';
  rule: SplitRule;
  members: Member[];
  pots: Pot[]; // newest last
  ious: Iou[];
  outages: number[]; // "light don finish" taps (units ran out)
  ruleLog: RuleChange[];
  createdAt: number;
  sample?: boolean;
}

export const naira = (n: number) => '₦' + Math.round(n).toLocaleString('en-NG');

export function weightOf(m: Member, rule: SplitRule): number {
  if (rule === 'equal') return 1;
  if (rule === 'rooms') return Math.max(1, m.rooms);
  return 1 + m.appliances.reduce((a, x) => a + (APPLIANCE_WEIGHT[x] ?? 0), 0);
}

/** Splits target among members who aren't away, in whole naira, remainder to the largest weights. */
export function split(target: number, members: Member[], rule: SplitRule, away: string[] = []): Map<string, number> {
  const active = members.filter((m) => !away.includes(m.id));
  const out = new Map<string, number>(members.map((m) => [m.id, 0]));
  if (active.length === 0 || target <= 0) return out;
  const weights = active.map((m) => weightOf(m, rule));
  const total = weights.reduce((a, b) => a + b, 0);
  const raw = active.map((m, i) => ({ id: m.id, exact: (target * weights[i]) / total }));
  raw.forEach((r) => out.set(r.id, Math.floor(r.exact)));
  let left = target - raw.reduce((a, r) => a + Math.floor(r.exact), 0);
  const order = [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1) || a.id.localeCompare(b.id));
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) out.set(order[i].id, out.get(order[i].id)! + 1);
  return out;
}

/**
 * Opens a new pot. Open IOUs are settled first: the debtor pays the debt on top of their share and the
 * creditor pays that much less. A creditor's discount can't go below zero; anything left over carries
 * into a new IOU, so the pot still adds up to the target.
 */
export function openPot(b: Building, target: number, id: string, now: number, away: string[] = []): { pot: Pot; settled: Iou[]; carried: Iou[] } {
  const base = split(target, b.members, b.rule, away);
  const shares: Share[] = b.members.map((m) => ({ memberId: m.id, base: base.get(m.id)!, iouIn: 0, iouOut: 0, amount: 0, paid: false, excused: away.includes(m.id) }));
  const byId = new Map(shares.map((x) => [x.memberId, x]));
  const open = b.ious.filter((x) => !x.settledIn).sort((a, c) => a.at - c.at);
  const carried: Iou[] = [];
  for (const iou of open) {
    const debtor = byId.get(iou.from), creditor = byId.get(iou.to);
    iou.settledIn = id;
    if (!debtor || !creditor) continue; // member left the building
    const room = creditor.base + creditor.iouIn - creditor.iouOut; // most we can take off the creditor
    const now1 = Math.max(0, Math.min(iou.amount, room));
    debtor.iouIn += now1;
    creditor.iouOut += now1;
    if (iou.amount - now1 > 0) carried.push({ from: iou.from, to: iou.to, amount: iou.amount - now1, potId: iou.potId, at: now });
  }
  b.ious.push(...carried);
  for (const sh of shares) {
    sh.amount = sh.base + sh.iouIn - sh.iouOut;
    if (sh.amount === 0) { sh.paid = true; sh.paidAt = now; sh.paidBy = sh.memberId; }
  }
  const total = shares.reduce((a, x) => a + x.amount, 0);
  return { pot: { id, target: total, openedAt: now, rule: b.rule, status: 'open', shares }, settled: open, carried };
}

export function collected(p: Pot) { return p.shares.filter((s) => s.paid).reduce((a, s) => a + s.amount, 0); }
export function isFull(p: Pot) { return p.shares.every((s) => s.paid); }

/** Marks a share paid. If paid by someone else, records an IOU from the member to the payer. */
export function payShare(b: Building, pot: Pot, memberId: string, payerId: string, ref: string, now: number): Iou | null {
  const s = pot.shares.find((x) => x.memberId === memberId);
  if (!s) throw new Error('No such member in this pot');
  if (s.paid) return null;
  if (pot.status !== 'open') throw new Error('This pot is closed');
  if (!b.members.some((m) => m.id === payerId)) throw new Error('Payer is not in this building');
  s.paid = true; s.paidAt = now; s.paidBy = payerId; s.ref = ref;
  if (payerId !== memberId && s.amount > 0) {
    const iou: Iou = { from: memberId, to: payerId, amount: s.amount, potId: pot.id, at: now };
    b.ious.push(iou);
    return iou;
  }
  return null;
}

export interface Burn { purchases: number; avgDaysPerToken: number | null; nairaPerDay: number | null; unitsPerDay: number | null; spent30: number }

/** How long each token lasted (purchase to the next "light don finish" tap before the next purchase). */
export function burnRate(b: Building, now: number): Burn {
  const bought = b.pots.filter((p) => p.purchase).map((p) => p.purchase!).sort((a, c) => a.at - c.at);
  const outs = [...b.outages].sort((a, c) => a - c);
  const spans: { days: number; amount: number; units: number | null }[] = [];
  bought.forEach((pu, i) => {
    const next = bought[i + 1]?.at ?? Infinity;
    const end = outs.find((o) => o > pu.at && o <= next);
    if (end) spans.push({ days: (end - pu.at) / 86400000, amount: pu.amount, units: pu.units });
  });
  const days = spans.reduce((a, s) => a + s.days, 0);
  const amt = spans.reduce((a, s) => a + s.amount, 0);
  const withUnits = spans.filter((s) => s.units != null);
  const ud = withUnits.reduce((a, s) => a + s.days, 0);
  return {
    purchases: bought.length,
    avgDaysPerToken: spans.length ? days / spans.length : null,
    nairaPerDay: days > 0 ? amt / days : null,
    unitsPerDay: ud > 0 ? withUnits.reduce((a, s) => a + (s.units ?? 0), 0) / ud : null,
    spent30: bought.filter((p) => p.at > now - 30 * 86400000).reduce((a, p) => a + p.amount, 0),
  };
}

/** What each member actually paid in the last N days (including covering others). */
export function paidBy(b: Building, since: number): Map<string, number> {
  const m = new Map(b.members.map((x) => [x.id, 0]));
  for (const p of b.pots) for (const s of p.shares) if (s.paid && s.paidBy && (s.paidAt ?? 0) >= since) m.set(s.paidBy, (m.get(s.paidBy) ?? 0) + s.amount);
  return m;
}

export function openIous(b: Building) { return b.ious.filter((x) => !x.settledIn); }
export function currentPot(b: Building): Pot | undefined { return b.pots[b.pots.length - 1]; }

export function cleanText(s: unknown, max: number): string {
  return String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
