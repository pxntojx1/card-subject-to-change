// Keeping a long save small and fast.
//
// Other promotions' weekly shows are dropped after two years; their specials and all of the
// player's shows stay. Old shows keep their card, rating and money, but lose the per-segment detail (rating
// breakdowns, notes, stories, popularity changes) that only matters while the report is fresh.
// Finished feuds of other promotions are forgotten after a while; the player's are kept longer
// for the feud history page.

import type { World } from './types';

/** Days a show keeps its full report: the player's own shows, and everyone else's. */
export const DETAIL_DAYS = { mine: 365, others: 60 } as const;
/** Days other promotions' regular shows are kept at all; their specials stay for good. */
export const AI_SHOW_DAYS = 730;
/** Days a finished feud is remembered: the player's own, and everyone else's. */
export const FEUD_DAYS = { mine: 730, others: 120 } as const;

export function housekeeping(world: World) {
  const me = world.playerPromotionId;
  for (const e of Object.values(world.events)) {
    const r = e.result;
    if (!r) continue;
    if (e.promotionId !== me && e.kind !== 'special' && world.day - e.day >= AI_SHOW_DAYS) { delete world.events[e.id]; continue; }
    if (r.segments.length === 0) continue;
    const keep = e.promotionId === me ? DETAIL_DAYS.mine : DETAIL_DAYS.others;
    if (world.day - e.day < keep) continue;
    const first = r.segments[0];
    if (first.notes.length === 0 && Object.keys(first.breakdown).length === 0 && !first.story) continue;
    for (const s of r.segments) {
      s.breakdown = {};
      s.popularityChanges = {};
      s.notes = [];
      delete s.story;
    }
    delete r.buzz;
    if (e.promotionId !== me) delete r.costs;
  }
  for (const f of Object.values(world.feuds)) {
    if (f.endedDay === undefined) continue;
    const keep = f.promotionId === me ? FEUD_DAYS.mine : FEUD_DAYS.others;
    if (world.day - f.endedDay >= keep) delete world.feuds[f.id];
  }
}
