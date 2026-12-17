import type { RegionId, TalkStyle, Wrestler } from '../types';
import type { Rng } from '../rng';
import { clamp, mean, round1 } from '../util';
import { TOP, TOP_KNEE, softCap } from './match';
import { moraleEffect, popularityIn, starPowerRating } from './wrestler';
import { TALK_STYLES, styleModifier, type TalkContext } from '../talkstyles';

/** Share of a show's running time left for segments once ads and recaps are out. Entrances are counted per match. */
export const SHOW_TIME_SHARE = 0.85;

/** Minutes of entrances before a match: one per wrestler, at least two, and battle royals rush them. */
export function entranceMinutes(seg: { kind: string; sides?: string[][] }): number {
  if (seg.kind !== 'match' || !seg.sides) return 0;
  return Math.min(8, Math.max(2, seg.sides.flat().length));
}

/** Time a segment takes on the show, entrances included. */
export const slotMinutes = (seg: { kind: string; minutes: number; sides?: string[][] }) => seg.minutes + entranceMinutes(seg);

/**
 * PROMO / ANGLE RATING (0-100)
 *   raw = (1-c)·Talk + c·Crowd + style bonus + Noise, then a length penalty.
 * Each style (see talkstyles.ts) picks the skills that count, the crowd weight c
 * and its ideal length.
 */
export interface TalkInput {
  kind: 'promo' | 'angle';
  style?: TalkStyle;
  participants: Wrestler[];
  minutes: number;
  feudHeat?: number;
  region?: RegionId;
  /** Facts about the people in it (champions, surprises, face vs heel). */
  context?: TalkContext;
  /** Written word for word by the office. */
  scripted?: boolean;
}

export function rateTalkSegment(input: TalkInput, rng: Rng) {
  const ps = input.participants;
  const notes: string[] = [];
  const info = TALK_STYLES[input.style ?? input.context?.style ?? input.kind];
  // A script lifts weak talkers toward the middle and holds great ones back.
  const script = (x: number) => (input.scripted ? 0.55 * x + 25 : x);
  const talk = ps.map((w) => script(clamp(info.skill(w.attrs))) + moraleEffect(w.morale));
  if (input.scripted) notes.push('Scripted word for word: safe, but it sounded rehearsed.');
  // The best talker leads the segment.
  const talkScore = mean(talk) + 0.4 * (Math.max(...talk) - mean(talk));
  const pop = Math.max(...ps.map((w) => popularityIn(w, input.region)));
  const star = Math.max(...ps.map((w) => starPowerRating(w.attrs)));
  const crowd = clamp(0.55 * pop + 0.2 * star + 0.25 * (input.feudHeat ?? 20));

  // Too long drags (worse with weak talkers), too short feels rushed.
  const [lo, hi] = info.ideal;
  let lengthPenalty = 0;
  if (input.minutes > hi) lengthPenalty = (input.minutes - hi) * (talkScore < 70 ? 2.5 : 1);
  if (lengthPenalty > 0) notes.push('The segment dragged.');
  if (input.minutes < lo) { lengthPenalty += (lo - input.minutes) * 3; notes.push('It felt rushed.'); }

  const mod = input.context ? styleModifier(input.context) : { bonus: 0 };
  if (mod.note) notes.push(mod.note);

  const noise = rng.normal(0, 3);
  const raw = (1 - info.crowd) * talkScore + info.crowd * crowd + mod.bonus - lengthPenalty + noise;
  return {
    rating: round1(clamp(raw)),
    breakdown: { talk: round1(talkScore), crowd: round1(crowd), ...(mod.bonus ? { style: round1(mod.bonus) } : {}), length: -round1(lengthPenalty), noise: round1(noise) },
    notes,
  };
}

/**
 * SHOW RATING (0-100, letter grade)
 *   Weighted mean of segment ratings, weighted by minutes with
 *   main event ×2.0 and opener ×1.25 (first and last impressions matter),
 *   minus flow penalties (3+ talk segments in a row, empty time, overrun).
 */
export function rateShow(
  segments: { kind: string; minutes: number; rating: number; entrance?: number }[],
  showMinutes: number,
): { rating: number; notes: string[] } {
  const notes: string[] = [];
  if (segments.length === 0) return { rating: 0, notes: ['Nothing happened.'] };
  let total = 0;
  let weight = 0;
  segments.forEach((s, i) => {
    let w = Math.max(2, s.minutes);
    if (i === segments.length - 1) w *= 2;
    else if (i === 0) w *= 1.25;
    total += s.rating * w;
    weight += w;
  });
  let rating = total / weight;

  let talkRun = 0;
  for (const s of segments) {
    talkRun = s.kind === 'match' ? 0 : talkRun + 1;
    if (talkRun === 3) {
      rating -= 3;
      notes.push('Too many talking segments in a row.');
    }
  }
  const used = segments.reduce((s, x) => s + x.minutes + (x.entrance ?? 0), 0);
  // Ads and recaps take the rest of the time; less than that means dead air.
  const budget = showMinutes * SHOW_TIME_SHARE;
  if (used < budget * 0.8) {
    rating -= 4;
    notes.push('The show felt thin.');
  } else if (used > budget * 1.1) {
    rating -= 3;
    notes.push('The show ran long and rushed the finish.');
  }
  if (segments[segments.length - 1].kind !== 'match') rating -= 2;
  return { rating: round1(clamp(softCap(rating, TOP, TOP_KNEE))), notes };
}
