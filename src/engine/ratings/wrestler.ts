import type { Attributes, RegionId, Wrestler } from '../types';
import { clamp } from '../util';
import { REGIONS } from '../regions';

/**
 * WRESTLER RATINGS
 * ----------------
 * Every derived rating is a 0-100 weighted blend of attributes. Weights are
 * exported so the design doc, the Ratings Lab and the tests use the same numbers.
 */

/** In-ring: workers usually excel at one discipline, so the best skill counts most. */
export const SKILL_WEIGHTS = [0.55, 0.25, 0.12, 0.08];

export const IN_RING_WEIGHTS = {
  skill: 0.3, // best-weighted blend of technical/brawling/aerial/strength
  psychology: 0.25,
  selling: 0.15,
  safety: 0.1,
  conditioning: 0.2, // stamina + agility
};

export function skillBlend(a: Attributes): number {
  const skills = [a.technical, a.brawling, a.aerial, a.strength].sort((x, y) => y - x);
  return skills.reduce((s, v, i) => s + v * SKILL_WEIGHTS[i], 0);
}

export function inRingRating(a: Attributes): number {
  const w = IN_RING_WEIGHTS;
  return clamp(
    w.skill * skillBlend(a) +
      w.psychology * a.psychology +
      w.selling * a.selling +
      w.safety * a.safety +
      w.conditioning * (0.65 * a.stamina + 0.35 * a.agility),
  );
}

/** Talking: mic matters most, then charisma, then acting. */
export function promoRating(a: Attributes): number {
  return clamp(0.45 * a.mic + 0.35 * a.charisma + 0.2 * a.acting);
}

/** Aura: how much a performer *looks* like a star regardless of skill. */
export function starPowerRating(a: Attributes): number {
  return clamp(0.55 * a.starQuality + 0.45 * a.charisma);
}

/**
 * OVR: the single "how good is this performer" number shown in lists.
 * It deliberately ignores popularity: a great unknown indie worker has a high
 * OVR but low drawing power.
 */
export function overallRating(a: Attributes): number {
  return clamp(0.5 * inRingRating(a) + 0.25 * promoRating(a) + 0.25 * starPowerRating(a));
}

/** Market-weighted popularity across regions (or one region). */
export function popularityIn(w: Wrestler, region?: RegionId): number {
  if (region) return w.popularity[region];
  let total = 0;
  let weight = 0;
  for (const r of REGIONS) {
    total += w.popularity[r.id] * r.market;
    weight += r.market;
  }
  return total / weight;
}

/** Drawing power: popularity is king, star power and momentum help. */
export function drawRating(w: Wrestler, region?: RegionId): number {
  return clamp(0.7 * popularityIn(w, region) + 0.2 * starPowerRating(w.attrs) + 0.1 * (50 + w.momentum / 2));
}

export interface RatingSummary {
  ovr: number;
  inRing: number;
  promo: number;
  starPower: number;
  popularity: number;
  draw: number;
}

export function summarize(w: Wrestler, region?: RegionId): RatingSummary {
  return {
    ovr: overallRating(w.attrs),
    inRing: inRingRating(w.attrs),
    promo: promoRating(w.attrs),
    starPower: starPowerRating(w.attrs),
    popularity: popularityIn(w, region),
    draw: drawRating(w, region),
  };
}

/** Letter grades for UI badges. */
export function grade(value: number): string {
  const table: [number, string][] = [
    [95, 'A+'], [88, 'A'], [82, 'A-'], [77, 'B+'], [72, 'B'], [67, 'B-'],
    [62, 'C+'], [57, 'C'], [52, 'C-'], [46, 'D+'], [40, 'D'], [34, 'D-'],
  ];
  for (const [min, g] of table) if (value >= min) return g;
  return 'F';
}

/** Match rating (0-100) to the familiar 0-5 star scale in quarter steps. */
export function toStars(rating: number): number {
  return Math.round((clamp(rating) / 20) * 4) / 4;
}

export function starsLabel(rating: number): string {
  const s = toStars(rating);
  const whole = Math.floor(s);
  const frac = s - whole;
  const fracStr = frac === 0.25 ? '¼' : frac === 0.5 ? '½' : frac === 0.75 ? '¾' : '';
  if (whole === 0 && fracStr) return `${fracStr}★`;
  if (whole === 0) return 'DUD';
  return `${'★'.repeat(whole)}${fracStr}`;
}

/**
 * Mood on the night: unhappy workers hold back a little, delighted ones give a
 * bit extra. Deliberately small: a few points at the extremes.
 */
export function moraleEffect(morale = 65): number {
  if (morale < 40) return -(40 - morale) * 0.09; // down to -3.6
  if (morale > 75) return (morale - 75) * 0.06; // up to +1.5
  return 0;
}
