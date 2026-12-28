// Talking segments are rated in beats.ts, matches in match.ts; this file rates whole shows.

import { clamp, round1 } from '../util';
import { TOP, TOP_KNEE, softCap } from './match';

/** Share of a show's running time left for segments once ads and recaps are out. Entrances are counted per match. */
export const SHOW_TIME_SHARE = 0.85;

/** Minutes of entrances before a match: one per wrestler, at least two, and battle royals rush them. */
export function entranceMinutes(seg: { kind: string; sides?: string[][] }): number {
  if (seg.kind !== 'match' || !seg.sides) return 0;
  return Math.min(8, Math.max(2, seg.sides.flat().length));
}

/** Minutes an attack after the match keeps the cameras there. */
export const afterMinutes = (seg: { kind: string; after?: { save?: string[] } }) => (seg.kind === 'match' && seg.after ? 2 + (seg.after.save?.length ? 1 : 0) : 0);

/** Time a segment takes besides the bell-to-bell part: entrances, and whatever happens after. */
export const extraMinutes = (seg: { kind: string; sides?: string[][]; after?: { save?: string[] } }) => entranceMinutes(seg) + afterMinutes(seg);

/** Time a segment takes on the show, entrances included. */
export const slotMinutes = (seg: { kind: string; minutes: number; sides?: string[][]; after?: { save?: string[] } }) => seg.minutes + extraMinutes(seg);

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
