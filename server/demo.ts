import { randomBytes } from 'node:crypto';
import { openPot, payShare, type Building, type Member } from '../shared/model.js';

// A made-up building, clearly labelled as a sample. Each visitor gets their own copy.
const MEMBERS: Member[] = [
  { id: 'm1', name: 'Mama Tobi', flat: 'Flat 1', rooms: 2, appliances: ['Freezer'] },
  { id: 'm2', name: 'Matthew', flat: 'Flat 2', rooms: 1, appliances: [] },
  { id: 'm3', name: 'Sarah', flat: 'Flat 3', rooms: 1, appliances: ['Fridge'] },
  { id: 'm4', name: 'Chinedu', flat: 'Flat 4', rooms: 2, appliances: ['AC'] },
  { id: 'm5', name: 'Aisha', flat: 'Flat 5', rooms: 1, appliances: [] },
  { id: 'm6', name: 'Bayo', flat: 'Flat 6', rooms: 1, appliances: [] },
];

const H = 3600000, D = 24 * H;
const tok = (seed: number) => Array.from({ length: 20 }, (_, i) => String((seed * 7919 + i * 104729) % 10)).join('');

export function demoBuilding(now = Date.now()): Building {
  const b: Building = {
    id: 'demo-' + randomBytes(5).toString('hex'),
    name: 'No. 14 Adeyemi Close (sample)',
    disco: 'ikeja-electric', meterNumber: '1111111111111', meterName: 'Test meter (VTpass sandbox)', meterType: 'prepaid',
    rule: 'appliances', members: MEMBERS.map((m) => ({ ...m, appliances: [...m.appliances] })),
    pots: [], ious: [], outages: [],
    ruleLog: [
      { at: now - 22 * D, rule: 'equal', by: 'Mama Tobi', note: 'Started equal' },
      { at: now - 20 * D, rule: 'appliances', by: 'Building meeting', note: 'AC and freezer pay more, voted 5 to 1' },
    ],
    createdAt: now - 22 * D,
    sample: true,
  };
  // Three weeks: a pot every ~2 days, light runs out a few hours before the next pot opens.
  let t = now - 21 * D;
  let i = 0;
  while (t < now - 2 * D) {
    const target = [6000, 6000, 7000, 6000, 8000][i % 5];
    const away = i === 4 ? ['m4'] : []; // Chinedu travelled that week
    const { pot } = openPot(b, target, 'p' + i, t, away);
    b.pots.push(pot);
    for (const s of pot.shares) {
      if (s.paid) continue;
      const payer = i === 6 && s.memberId === 'm6' ? 'm5' : s.memberId; // Aisha covered Bayo once
      payShare(b, pot, s.memberId, payer, 'sim-' + i + s.memberId, t + (1 + Number(s.memberId[1])) * 20 * 60000);
    }
    const at = t + 3 * H;
    pot.status = 'bought';
    pot.purchase = { token: tok(i + 1), units: Math.round((pot.target / 209.5) * 10) / 10, amount: pot.target, at, ref: 'sample-' + i, simulated: true, meterName: b.meterName };
    const lasted = (1.6 + ((i * 37) % 10) / 20) * D;
    b.outages.push(at + lasted);
    t = at + lasted + 2 * H;
    i++;
  }
  // Tonight's pot: four flats have paid; Aisha and Bayo haven't.
  const { pot } = openPot(b, 6000, 'p' + i, now - 90 * 60000);
  b.pots.push(pot);
  for (const s of pot.shares) if (!s.paid && !['m5', 'm6'].includes(s.memberId)) payShare(b, pot, s.memberId, s.memberId, 'sim-now-' + s.memberId, now - (60 - Number(s.memberId[1]) * 8) * 60000);
  return b;
}
