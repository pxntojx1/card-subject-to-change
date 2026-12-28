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
  homePop: number; money: number; matchStyle: MatchStyle; roster: number; womenOnly?: boolean;
  /** Minutes of regular show a week, and how many shows. */
  weekly: { shows: number; minutes: number };
}

/** How much show a week a company puts on, specials aside. */
export function weeklyShows(shows: { frequency: string; minutes: number }[]): PromotionSummary['weekly'] {
  const own = shows.filter((s) => s.frequency === 'weekly');
  return { shows: own.length, minutes: own.reduce((t, s) => t + s.minutes, 0) };
}

/** The promotions of the default world, for the new-game screen. */
export function defaultPromotions(): PromotionSummary[] {
  return (promotions as unknown as (Omit<PromotionSummary, 'homePop' | 'roster' | 'weekly'> & { popularity: Partial<Record<RegionId, number>>; shows: { kind: string; frequency: string; minutes: number }[] })[]).map((p) => ({
    id: p.id, name: p.name, abbr: p.abbr, size: p.size, homeRegion: p.homeRegion,
    homePop: p.popularity[p.homeRegion] ?? 0, money: p.money, matchStyle: p.matchStyle ?? 'workrate', ...(p.womenOnly ? { womenOnly: true } : {}),
    roster: (wrestlers as unknown as { promotion?: string }[]).filter((w) => w.promotion === p.id).length,
    weekly: weeklyShows(p.shows),
  }));
}
