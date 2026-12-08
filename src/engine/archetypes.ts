import type { Alignment, Attributes, RegionId, Style, Wrestler } from './types';
import { REGION_IDS } from './regions';

/**
 * Controlled test wrestlers for calibration, tests and the Ratings Lab.
 * All attributes = `level`, popularity flat in every region.
 */
export function archetype(
  id: string,
  level: number,
  opts: { pop?: number; style?: Style; alignment?: Alignment; consistency?: number; attrs?: Partial<Attributes> } = {},
): Wrestler {
  const a = {} as Attributes;
  for (const k of ['technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety', 'stamina', 'strength', 'agility', 'toughness', 'charisma', 'mic', 'acting', 'starQuality'] as (keyof Attributes)[]) {
    a[k] = level;
  }
  Object.assign(a, opts.attrs);
  const pop = opts.pop ?? level;
  return {
    id, name: id, gender: 'male', birthDay: -10000, nationality: 'usa', style: opts.style ?? 'allrounder',
    alignment: opts.alignment ?? 'face', cardPosition: 'mid', attrs: a,
    hidden: { potential: level, consistency: opts.consistency ?? 70, professionalism: 70, ego: 50, injuryProneness: 30 },
    popularity: Object.fromEntries(REGION_IDS.map((r) => [r, pop])) as Record<RegionId, number>,
    momentum: 0, condition: 100, morale: 70,
  };
}

export interface Scenario {
  name: string;
  description: string;
  a: Wrestler;
  b: Wrestler;
  minutes: number;
  heat?: number;
  title?: number;
  finish?: 'clean' | 'dq' | 'squash';
  /** Expected average rating window (the design target). */
  expect: [number, number];
}

/** The calibration targets the formula must hit. */
export const SCENARIOS: Scenario[] = [
  {
    name: 'Dream main event',
    description: 'Two elite workers (90), huge stars (85 pop), hot feud, world title, 25 min',
    a: archetype('EliteFace', 90, { pop: 85 }), b: archetype('EliteHeel', 90, { pop: 85, alignment: 'heel' }),
    minutes: 25, heat: 85, title: 90, expect: [82, 95],
  },
  {
    name: 'Great workers, unknown',
    description: 'Elite in-ring (88) but indie-level popularity (25), 20 min, no feud',
    a: archetype('IndieA', 88, { pop: 25 }), b: archetype('IndieB', 88, { pop: 25, alignment: 'heel' }),
    minutes: 20, heat: 15, expect: [66, 78],
  },
  {
    name: 'Big stars, limited workers',
    description: 'Popular (85) but poor in-ring (45) attractions, 15 min',
    a: archetype('StarA', 45, { pop: 85, attrs: { charisma: 85, starQuality: 90, mic: 80 } }),
    b: archetype('StarB', 45, { pop: 80, alignment: 'heel', attrs: { charisma: 85, starQuality: 85 } }),
    minutes: 15, heat: 60, expect: [50, 64],
  },
  {
    name: 'Solid midcard',
    description: 'Average workers (60), average popularity (50), 12 min',
    a: archetype('MidA', 60, { pop: 50 }), b: archetype('MidB', 60, { pop: 50, alignment: 'heel' }),
    minutes: 12, heat: 25, expect: [50, 62],
  },
  {
    name: 'Undercard filler',
    description: 'Below-average workers (40), low popularity (20), 8 min',
    a: archetype('LowA', 40, { pop: 20 }), b: archetype('LowB', 40, { pop: 20, alignment: 'heel' }),
    minutes: 8, heat: 10, expect: [28, 42],
  },
  {
    name: 'Rookies, too long',
    description: 'Green workers (30, stamina 30) asked to go 20 min',
    a: archetype('RookA', 30, { pop: 10 }), b: archetype('RookB', 30, { pop: 10, alignment: 'heel' }),
    minutes: 20, heat: 5, expect: [0, 22],
  },
  {
    name: 'Elite carries rookie',
    description: 'Elite worker (90) with a green rookie (35), 12 min',
    a: archetype('Carry', 90, { pop: 70 }), b: archetype('Green', 35, { pop: 15, alignment: 'heel' }),
    minutes: 12, heat: 10, expect: [48, 62],
  },
  {
    name: 'Elite, rushed',
    description: 'Elite workers (90) given only 4 minutes',
    a: archetype('RushA', 90, { pop: 80 }), b: archetype('RushB', 90, { pop: 80, alignment: 'heel' }),
    minutes: 4, heat: 40, expect: [54, 60],
  },
  {
    name: 'Star squash',
    description: 'Top star (85 pop) squashes a jobber in 3 min',
    a: archetype('Star', 75, { pop: 85 }), b: archetype('Jobber', 35, { pop: 5, alignment: 'heel' }),
    minutes: 3, finish: 'squash', expect: [44, 53],
  },
  {
    name: 'Good match, DQ finish',
    description: 'Solid upper-midcard (72), 15 min, but a DQ finish',
    a: archetype('DqA', 72, { pop: 60 }), b: archetype('DqB', 72, { pop: 60, alignment: 'heel' }),
    minutes: 15, heat: 40, finish: 'dq', expect: [56, 68],
  },
];
