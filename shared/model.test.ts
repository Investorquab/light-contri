import { describe, it, expect } from 'vitest';
import { split, openPot, payShare, isFull, collected, burnRate, weightOf, type Building, type Member } from './model.js';

const M = (id: string, rooms = 1, appliances: string[] = []): Member => ({ id, name: id, flat: id, rooms, appliances });
const bld = (members: Member[], rule: Building['rule'] = 'equal'): Building => ({ id: 'b', name: 'B', disco: 'ikeja-electric', meterNumber: '1111111111111', meterType: 'prepaid', rule, members, pots: [], ious: [], outages: [], ruleLog: [], createdAt: 0 });
const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

describe('split', () => {
  it('splits equally in whole naira and always adds up', () => {
    const s = split(2000, [M('a'), M('b'), M('c')], 'equal');
    expect(sum(s)).toBe(2000);
    expect([...s.values()].sort()).toEqual([666, 667, 667]);
  });
  it('weights by rooms and by agreed appliances', () => {
    expect([...split(3000, [M('a', 1), M('b', 2)], 'rooms').values()]).toEqual([1000, 2000]);
    expect(weightOf(M('a', 1, ['AC']), 'appliances')).toBe(2);
    const s = split(3000, [M('a', 1, ['AC']), M('b')], 'appliances');
    expect(s.get('a')).toBe(2000);
    expect(s.get('b')).toBe(1000);
  });
  it('excuses members who are away', () => {
    const s = split(2000, [M('a'), M('b'), M('c')], 'equal', ['c']);
    expect(s.get('c')).toBe(0);
    expect(s.get('a')! + s.get('b')!).toBe(2000);
  });
  it('handles nobody active', () => { expect(sum(split(2000, [M('a')], 'equal', ['a']))).toBe(0); });
});

describe('pot and IOUs', () => {
  it('fills when everyone pays and records an IOU when a neighbour covers', () => {
    const b = bld([M('a'), M('b'), M('c'), M('d')]);
    const { pot } = openPot(b, 2000, 'p1', 1);
    b.pots.push(pot);
    payShare(b, pot, 'a', 'a', 'r1', 2);
    payShare(b, pot, 'b', 'b', 'r2', 2);
    payShare(b, pot, 'c', 'c', 'r3', 2);
    expect(isFull(pot)).toBe(false);
    const iou = payShare(b, pot, 'd', 'a', 'r4', 3);
    expect(iou).toEqual({ from: 'd', to: 'a', amount: 500, potId: 'p1', at: 3 });
    expect(isFull(pot)).toBe(true);
    expect(collected(pot)).toBe(2000);
    expect(payShare(b, pot, 'd', 'd', 'r5', 4)).toBeNull(); // already paid
  });
  it('settles the IOU first in the next pot and still adds up to the target', () => {
    const b = bld([M('a'), M('b'), M('c'), M('d')]);
    b.ious.push({ from: 'd', to: 'a', amount: 500, potId: 'p1', at: 3 });
    const { pot, settled } = openPot(b, 2000, 'p2', 10);
    expect(settled).toHaveLength(1);
    const by = Object.fromEntries(pot.shares.map((s) => [s.memberId, s.amount]));
    expect(by).toEqual({ a: 0, b: 500, c: 500, d: 1000 });
    expect(pot.target).toBe(2000);
    expect(pot.shares.find((s) => s.memberId === 'a')!.paid).toBe(true); // nothing to pay
  });
  it('carries credit bigger than the creditor share into a new IOU', () => {
    const b = bld([M('a'), M('b')]);
    b.ious.push({ from: 'b', to: 'a', amount: 1500, potId: 'p1', at: 1 });
    const { pot, carried } = openPot(b, 2000, 'p2', 10);
    expect(pot.shares.map((s) => s.amount)).toEqual([0, 2000]);
    expect(pot.target).toBe(2000);
    expect(carried).toEqual([{ from: 'b', to: 'a', amount: 500, potId: 'p1', at: 10 }]);
  });
  it('refuses payments into a closed pot or from outsiders', () => {
    const b = bld([M('a'), M('b')]);
    const { pot } = openPot(b, 1000, 'p', 1);
    expect(() => payShare(b, pot, 'a', 'zz', 'r', 2)).toThrow();
    pot.status = 'bought';
    expect(() => payShare(b, pot, 'a', 'a', 'r', 2)).toThrow();
  });
});

describe('burn rate', () => {
  it('measures how long tokens last between purchase and "light don finish"', () => {
    const D = 86400000;
    const b = bld([M('a')]);
    b.pots = [
      { id: '1', target: 2000, openedAt: 0, rule: 'equal', status: 'bought', shares: [], purchase: { token: 't', units: 10, amount: 2000, at: 0, ref: 'x', simulated: true } },
      { id: '2', target: 3000, openedAt: 0, rule: 'equal', status: 'bought', shares: [], purchase: { token: 't', units: 15, amount: 3000, at: 3 * D, ref: 'y', simulated: true } },
    ];
    b.outages = [2 * D, 6 * D];
    const r = burnRate(b, 7 * D);
    expect(r.avgDaysPerToken).toBe(2.5);
    expect(r.nairaPerDay).toBe(1000);
    expect(r.unitsPerDay).toBe(5);
    expect(r.spent30).toBe(5000);
  });
});
