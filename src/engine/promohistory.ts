// Weekly popularity snapshots for every promotion, for the company and promotion pages.

import { activePromotions } from './deals';
import type { Promotion, RegionId, World } from './types';
import { round1 } from './util';

/** About five years of weekly points. */
const KEEP = 260;

function snap(world: World, p: Promotion) {
  const h = (p.popHistory ??= []);
  if (h.length && h[h.length - 1].day === world.day) return;
  h.push({ day: world.day, pop: Object.fromEntries(Object.entries(p.popularity).map(([r, v]) => [r, round1(v)])) as Record<RegionId, number> });
  if (h.length > KEEP) h.splice(0, h.length - KEEP);
}

/** Make sure every promotion has at least today's point (new games, old saves). */
export function ensurePromotionHistory(world: World) {
  for (const p of activePromotions(world)) if (!p.popHistory?.length) snap(world, p);
}

/** Weekly: record where every promotion stands. */
export function recordPromotionHistory(world: World) {
  for (const p of activePromotions(world)) snap(world, p);
}

/** A promotion's popularity in one region over time, today included. */
export function popularitySeries(world: World, p: Promotion, region: RegionId): { day: number; pop: number }[] {
  const pts = (p.popHistory ?? []).filter((x) => x.day < world.day).map((x) => ({ day: x.day, pop: x.pop[region] ?? 0 }));
  pts.push({ day: world.day, pop: round1(p.popularity[region]) });
  return pts;
}
