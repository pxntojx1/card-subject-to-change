// The game's own world lives in data/world/*.json: edit those files to change
// the default wrestlers, promotions, shows, titles and TV networks.
import type { MatchStyle, PromotionSize, RegionId } from '../types';
import settings from '../../../data/world/database.json';
import networks from '../../../data/world/networks.json';
import promotions from '../../../data/world/promotions.json';
import wrestlers from '../../../data/world/wrestlers.json';
import teams from '../../../data/world/teams.json';

/** The default database, in the same format as a custom one (a fresh copy every call). */
export function defaultDatabase(): Record<string, unknown> & { networks: unknown[]; promotions: unknown[]; wrestlers: unknown[] } {
  return structuredClone({ ...settings, networks, promotions, wrestlers, teams }) as never;
}

export interface PromotionSummary {
  id: string; name: string; abbr: string; size: PromotionSize; homeRegion: RegionId;
  homePop: number; money: number; matchStyle: MatchStyle;
}

/** The promotions of the default world, for the new-game screen. */
export function defaultPromotions(): PromotionSummary[] {
  return (promotions as unknown as (Omit<PromotionSummary, 'homePop'> & { popularity: Partial<Record<RegionId, number>> })[]).map((p) => ({
    id: p.id, name: p.name, abbr: p.abbr, size: p.size, homeRegion: p.homeRegion,
    homePop: p.popularity[p.homeRegion] ?? 0, money: p.money, matchStyle: p.matchStyle ?? 'workrate',
  }));
}
