import type { Alignment, Attributes, CardPosition, Gender, RegionId, Style, Wrestler } from '../types';
import type { Rng } from '../rng';
import { clamp } from '../util';
import { REGION_IDS, regionAffinity } from '../regions';
import { ringName } from './names';

/** Style probabilities by region: lucha in Mexico flies, Japan is strong style, etc. */
const STYLE_BY_REGION: Record<RegionId, [Style, number][]> = {
  usa: [['allrounder', 3], ['brawler', 3], ['entertainer', 3], ['powerhouse', 2], ['highflyer', 2], ['technician', 2], ['hardcore', 1]],
  canada: [['technician', 3], ['allrounder', 3], ['brawler', 2], ['highflyer', 1], ['powerhouse', 1]],
  mexico: [['highflyer', 6], ['technician', 2], ['brawler', 2], ['allrounder', 2], ['hardcore', 1]],
  latam: [['highflyer', 3], ['brawler', 3], ['allrounder', 2], ['technician', 1]],
  uk: [['technician', 5], ['brawler', 2], ['allrounder', 2], ['highflyer', 1]],
  europe: [['technician', 3], ['allrounder', 3], ['powerhouse', 2], ['brawler', 2]],
  japan: [['allrounder', 4], ['technician', 3], ['brawler', 3], ['highflyer', 2], ['hardcore', 1]],
  oceania: [['powerhouse', 3], ['brawler', 3], ['allrounder', 2]],
};

/** Attribute offsets per style (added to the wrestler's base level). */
export const STYLE_BIAS: Record<Style, Partial<Attributes>> = {
  technician: { technical: 18, psychology: 8, aerial: -10, strength: -5, charisma: -5 },
  brawler: { brawling: 18, toughness: 10, aerial: -15, technical: -5 },
  highflyer: { aerial: 22, agility: 15, strength: -12, toughness: -5, safety: -5 },
  powerhouse: { strength: 22, toughness: 10, aerial: -20, agility: -10, stamina: -5 },
  allrounder: { technical: 6, brawling: 6, aerial: 4, psychology: 4 },
  entertainer: { charisma: 15, mic: 15, acting: 12, technical: -10, aerial: -8 },
  hardcore: { brawling: 12, toughness: 20, safety: -15, technical: -10 },
};

const ATTR_KEYS: (keyof Attributes)[] = [
  'technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety',
  'stamina', 'strength', 'agility', 'toughness',
  'charisma', 'mic', 'acting', 'starQuality',
];

export interface WrestlerSeed {
  id: string;
  nationality?: RegionId;
  gender?: Gender;
  style?: Style;
  /** Overall talent level 0-100 the attributes are rolled around. */
  level?: number;
  age?: number;
  /** Popularity in the home region; spills over to other regions. */
  homePopularity?: number;
  name?: string;
}

/**
 * Age curve: in-ring peaks ~30-36, psychology keeps improving, physical decline after 36.
 * Returns an offset added to physical / experience-based attributes.
 */
function ageOffsets(age: number) {
  const physical = age < 24 ? -4 : age <= 34 ? 0 : -(age - 34) * 1.6;
  const experience = Math.min(12, (age - 22) * 1.1);
  return { physical, experience };
}

export function rollAttributes(rng: Rng, level: number, style: Style, age: number): Attributes {
  const bias = STYLE_BIAS[style];
  const { physical, experience } = ageOffsets(age);
  const out = {} as Attributes;
  for (const k of ATTR_KEYS) {
    let v = level + (bias[k] ?? 0) + rng.normal(0, 9);
    if (k === 'stamina' || k === 'agility' || k === 'aerial' || k === 'strength') v += physical;
    if (k === 'psychology' || k === 'selling' || k === 'mic' || k === 'safety') v += experience;
    out[k] = Math.round(clamp(v, 1, 99));
  }
  return out;
}

/** How far past their current level a wrestler of this age can still grow; r is 0-1. Young wrestlers have the most room. */
export function youthRoom(age: number, r: number): number {
  const [lo, hi] = age <= 20 ? [14, 34] : age <= 23 ? [10, 28] : age <= 26 ? [5, 20] : age <= 29 ? [0, 10] : [-5, 5];
  return lo + r * (hi - lo);
}

export function cardPositionFor(popularity: number): CardPosition {
  if (popularity >= 75) return 'main';
  if (popularity >= 60) return 'upper';
  if (popularity >= 45) return 'mid';
  if (popularity >= 32) return 'lower';
  if (popularity >= 20) return 'opener';
  return 'jobber';
}

export function generateWrestler(rng: Rng, seed: WrestlerSeed, today = 0): Wrestler {
  const nationality = seed.nationality ?? rng.weighted<RegionId>([
    ['usa', 8], ['canada', 1.5], ['mexico', 4], ['latam', 1.5], ['uk', 2], ['europe', 2], ['japan', 4], ['oceania', 1],
  ]);
  const gender: Gender = seed.gender ?? (rng.chance(0.3) ? 'female' : 'male');
  const style = seed.style ?? rng.weighted(STYLE_BY_REGION[nationality]);
  const age = seed.age ?? Math.round(clamp(rng.normal(30, 6), 19, 50));
  // Talent: most are average, a few are great.
  const level = seed.level ?? clamp(rng.normal(52, 13), 20, 92);
  const attrs = rollAttributes(rng, level, style, age);

  // Popularity correlates with talent and age (time to get known), with luck.
  const home =
    seed.homePopularity ??
    clamp(level * 0.6 + (age - 20) * 0.8 + rng.normal(0, 12) - 10, 1, 95);
  const popularity = Object.fromEntries(
    REGION_IDS.map((r) => [r, Math.round(clamp(home * regionAffinity(nationality, r) + rng.normal(0, 2), 0, 100))]),
  ) as Record<RegionId, number>;

  const alignment: Alignment = rng.weighted([['face', 45], ['heel', 45], ['tweener', 10]]);
  return {
    id: seed.id,
    name: seed.name ?? ringName(rng, nationality, gender, style),
    gender,
    birthDay: today - Math.round(age * 365.25) - rng.int(0, 364),
    nationality,
    style,
    alignment,
    cardPosition: cardPositionFor(home),
    attrs,
    hidden: {
      potential: Math.round(clamp(level + youthRoom(age, rng.next()), 1, 99)),
      consistency: Math.round(clamp(rng.normal(60, 15), 5, 99)),
      professionalism: Math.round(clamp(rng.normal(60, 18), 5, 99)),
      ego: Math.round(clamp(rng.normal(45 + home * 0.3, 15), 5, 99)),
      injuryProneness: Math.round(clamp(rng.normal(35, 15), 1, 99)),
    },
    popularity,
    momentum: 0,
    condition: 100,
    morale: 65,
  };
}

