import type { CardPosition, World, Wrestler } from './types';
import { drawRating } from './ratings/wrestler';
import { worksFor } from './deals';

/**
 * Card position follows standing inside the promotion, not a fixed popularity:
 * a 40-popularity wrestler in a 12-popularity company is one of its top names.
 */
const TIERS: [CardPosition, number][] = [
  ['main', 0.08], ['upper', 0.15], ['mid', 0.27], ['lower', 0.22], ['opener', 0.14], ['jobber', 1],
];
const ORDER: CardPosition[] = TIERS.map(([t]) => t);
/** How far past a tier boundary someone has to move before their spot changes. */
const MARGIN = 0.03;

function tierAt(fraction: number): { tier: CardPosition; lo: number; hi: number } {
  let lo = 0;
  for (const [tier, share] of TIERS) {
    const hi = Math.min(1, lo + share);
    if (fraction < hi || tier === 'jobber') return { tier, lo, hi };
    lo = hi;
  }
  return { tier: 'jobber', lo, hi: 1 };
}

/** Rank one group (a roster, or one gender of it) and place each wrestler. */
function placeGroup(group: Wrestler[], score: (w: Wrestler) => number, out: Map<string, CardPosition>) {
  const sorted = [...group].sort((a, b) => score(b) - score(a));
  const n = sorted.length;
  sorted.forEach((w, i) => {
    // The middle of their slot in the ranking, 0 = top of the card.
    const f = n === 1 ? 0 : (i + 0.5) / n;
    const { tier, lo, hi } = tierAt(f);
    const cur = ORDER.indexOf(w.cardPosition);
    const next = ORDER.indexOf(tier);
    // Near a boundary, a neighbour keeps their spot so the card doesn't flicker week to week.
    const keep = Math.abs(cur - next) === 1 && (cur < next ? f - lo < MARGIN : hi - f < MARGIN);
    out.set(w.id, keep ? w.cardPosition : tier);
  });
}

/** Where everyone on a promotion's roster stands. Men and women are ranked in their own divisions. */
export function rosterPositions(world: World, promotionId: string): Map<string, CardPosition> {
  const p = world.promotions[promotionId];
  const out = new Map<string, CardPosition>();
  if (!p) return out;
  const roster = Object.values(world.wrestlers).filter((w) => !w.retired && worksFor(w, promotionId));
  const score = (w: Wrestler) => drawRating(w, p.homeRegion);
  const women = roster.filter((w) => w.gender === 'female');
  const men = roster.filter((w) => w.gender !== 'female');
  if (women.length >= 4 && men.length >= 4) {
    placeGroup(men, score, out);
    placeGroup(women, score, out);
  } else {
    placeGroup(roster, score, out);
  }
  return out;
}

/** Re-rank one promotion, or all of them. */
export function updateCardPositions(world: World, promotionId?: string) {
  for (const pid of promotionId ? [promotionId] : Object.keys(world.promotions)) {
    for (const [id, pos] of rosterPositions(world, pid)) world.wrestlers[id].cardPosition = pos;
  }
}
