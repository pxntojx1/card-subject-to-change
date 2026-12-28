// Keeping a long save small and fast, without losing the record books.
//
// Career records, title lineages, awards and the Hall of Fame live on the wrestlers and titles,
// so they never depend on old shows. The player's shows and every special are kept for good:
// - after a while a show loses the per-segment detail of its report (rating breakdowns, notes,
//   stories, popularity changes) but keeps its card, ratings, results and money;
// - other promotions' regular shows from more than two years ago keep only their matches
//   (who, what, who won, the rating), which is all a match history needs, and a year later
//   they are dropped, unless a title changed hands there.
// Finished feuds of other promotions are forgotten after a while; the player's are kept longer
// for the feud history page.

import { removeEvent } from './eventindex';
import type { MatchSegment, World } from './types';

/** Days a show keeps its full report: the player's own shows, and everyone else's. */
export const DETAIL_DAYS = { mine: 365, others: 60 } as const;
/** Days before other promotions' regular shows are cut down to their matches. */
export const AI_SHOW_DAYS = 730;
/** Days before those shows are forgotten altogether. */
export const AI_SHOW_GONE_DAYS = 1095;
/** Days a finished feud is remembered: the player's own, and everyone else's. */
export const FEUD_DAYS = { mine: 730, others: 120 } as const;

export function housekeeping(world: World) {
  const me = world.playerPromotionId;
  // Shows the record books point at.
  const historic = new Set(Object.values(world.titles).flatMap((t) => t.history.flatMap((h) => [h.wonAt?.eventId, h.lostAt?.eventId])));
  for (const e of Object.values(world.events)) {
    const r = e.result;
    if (!r) continue;
    const age = world.day - e.day;
    if (age >= AI_SHOW_GONE_DAYS && e.promotionId !== me && e.kind !== 'special' && !historic.has(e.id)) { removeEvent(world, e); continue; }
    const keep = e.promotionId === me ? DETAIL_DAYS.mine : DETAIL_DAYS.others;
    if (age < keep) continue;
    const s0 = r.segments[0];
    if (s0 && (s0.notes.length || Object.keys(s0.breakdown).length || s0.story || s0.beats || s0.match || s0.after)) {
      for (const s of r.segments) {
        s.breakdown = {};
        s.popularityChanges = {};
        s.notes = [];
        delete s.story;
        delete s.beats;
        delete s.match;
        delete s.after;
      }
      delete r.buzz;
      if (e.promotionId !== me) delete r.costs;
    }
    if (e.promotionId !== me && e.kind !== 'special' && age >= AI_SHOW_DAYS && e.card && e.card.some((s) => s.kind !== 'match')) {
      // Keep the card and the results lined up: the report reads them by position.
      const keepIdx = e.card.map((s, i) => (s.kind === 'match' ? i : -1)).filter((i) => i >= 0);
      e.card = keepIdx.map((i) => {
        const m = e.card![i] as MatchSegment;
        return { kind: 'match', id: m.id, sides: m.sides, matchType: m.matchType, minutes: m.minutes, winner: m.winner, finish: m.finish, ...(m.titleId ? { titleId: m.titleId } : {}) };
      });
      r.segments = keepIdx.map((i) => r.segments[i]).filter(Boolean);
      delete e.announces;
    }
  }
  // Someone out of the business doesn't need their development charts.
  for (const w of Object.values(world.wrestlers)) {
    if (!w.retired || w.growth === undefined && w.attrHistory === undefined) continue;
    if (world.day - (w.retiredDay ?? 0) < 90) continue;
    delete w.attrHistory;
    delete w.growth;
    delete w.happiness;
  }
  for (const f of Object.values(world.feuds)) {
    if (f.endedDay === undefined) continue;
    const keep = f.promotionId === me ? FEUD_DAYS.mine : FEUD_DAYS.others;
    if (world.day - f.endedDay >= keep) delete world.feuds[f.id];
  }
}
