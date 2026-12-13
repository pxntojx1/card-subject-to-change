import type { RegionId, World } from './types';
import { Rng } from './rng';
import { matchStyleOf, rateMatch } from './ratings/match';

export const COMPARE_MAX = 4;

export interface Matchup {
  a: string;
  b: string;
  /** Average rating over the runs, and the usual range (10th to 90th percentile). */
  avg: number;
  low: number;
  high: number;
}

/**
 * What a one-on-one between each pair would likely score on the player's TV,
 * in front of the player's crowd. Hidden chemistry is left out: the player only
 * learns it by putting them in the ring together.
 */
export function headToHead(world: World, ids: string[], opts: { minutes?: number; runs?: number; region?: RegionId } = {}): Matchup[] {
  const me = world.promotions[world.playerPromotionId];
  const style = matchStyleOf(world, me.id);
  const region = opts.region ?? me.homeRegion;
  const runs = opts.runs ?? 200;
  const out: Matchup[] = [];
  const ws = ids.map((id) => world.wrestlers[id]).filter(Boolean);
  for (let i = 0; i < ws.length; i++) {
    for (let j = i + 1; j < ws.length; j++) {
      const rng = new Rng(1234 + i * 31 + j);
      const ratings = Array.from({ length: runs }, () => rateMatch({
        sides: [[ws[i]], [ws[j]]], matchType: 'singles', minutes: opts.minutes ?? 12, finish: 'clean',
        region, style, seed: String(world.rosterSeed ?? world.seed), chemistry: () => 0,
      }, rng).rating).sort((x, y) => x - y);
      out.push({
        a: ws[i].id, b: ws[j].id,
        avg: ratings.reduce((s, r) => s + r, 0) / runs,
        low: ratings[Math.floor(runs * 0.1)],
        high: ratings[Math.floor(runs * 0.9)],
      });
    }
  }
  return out;
}
