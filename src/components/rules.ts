import type { SplitRule } from '../../shared/model';
export const RULE_TEXT: Record<SplitRule, { title: string; text: string }> = {
  equal: { title: 'Equal', text: 'Every flat pays the same.' },
  rooms: { title: 'By rooms', text: 'A two-room flat pays twice a one-room flat.' },
  appliances: { title: 'By heavy appliances', text: 'Each flat counts 1, plus the heavy appliances the building agreed it has (AC +1, freezer +¾, fridge +½…).' },
};
