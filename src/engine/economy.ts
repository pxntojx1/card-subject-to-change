import type { Promotion, PromotionSize, RegionId, ShowTemplate, VenueSize, Wrestler } from './types';

/** TV households in millions per region. */
export const HOUSEHOLDS: Record<RegionId, number> = {
  usa: 120, canada: 15, mexico: 35, latam: 60, uk: 28, europe: 120, japan: 50, oceania: 10,
};

export const VENUES: Record<VenueSize, { label: string; capacity: number; cost: number }> = {
  bar: { label: 'Bar / Small club', capacity: 300, cost: 500 },
  hall: { label: 'Hall / Gym', capacity: 1500, cost: 4_000 },
  arena: { label: 'Arena', capacity: 8_000, cost: 40_000 },
  big_arena: { label: 'Major arena', capacity: 16_000, cost: 90_000 },
  stadium: { label: 'Stadium', capacity: 50_000, cost: 400_000 },
};

/** Pay scale relative to a global promotion. */
export const SIZE_PAY: Record<PromotionSize, number> = {
  local: 0.05, regional: 0.15, national: 0.45, global: 1,
};

export type ProductionLevel = 1 | 2 | 3 | 4 | 5;

/**
 * How much goes into putting a show on: crew, ring, lights, sound, staff and travel per event,
 * plus the TV truck per hour when the show is televised. Fans expect more as the company grows.
 */
export const PRODUCTION: Record<ProductionLevel, { label: string; blurb: string; crew: number; tvPerHour: number }> = {
  1: { label: 'Bare bones', blurb: 'A ring, house lights and one camera on a tripod.', crew: 500, tvPerHour: 300 },
  2: { label: 'Basic', blurb: 'Entrance curtain, two cameras, a sound system and a ring announcer.', crew: 1_500, tvPerHour: 1_000 },
  3: { label: 'Standard', blurb: 'Entrance stage, lighting rig, commentary team and on-screen graphics.', crew: 6_000, tvPerHour: 8_000 },
  4: { label: 'Polished', blurb: 'Big stage, video wall, multi-camera crew and pyro on the big nights.', crew: 40_000, tvPerHour: 60_000 },
  5: { label: 'Blockbuster', blurb: 'Custom sets, full pyro, cinematic video packages and a touring crew.', crew: 150_000, tvPerHour: 250_000 },
};
export const PRODUCTION_LEVELS = [1, 2, 3, 4, 5] as ProductionLevel[];

/** What a company of each size runs by default (and what older saves get). */
export const DEFAULT_PRODUCTION: Record<PromotionSize, ProductionLevel> = { local: 2, regional: 3, national: 4, global: 5 };

export function productionOf(p: Promotion, show: Pick<ShowTemplate, 'production'>): ProductionLevel {
  return show.production ?? DEFAULT_PRODUCTION[p.size];
}

/** The production level fans expect, from how popular the company is at home: 1 at 0, 5 at 100. */
export function expectedProduction(p: Promotion): number {
  return 1 + (p.popularity[p.homeRegion] ?? 0) / 25;
}

/** How far a show's production is above (+) or below (-) what fans expect, -2 to +2. */
export function productionGap(p: Promotion, level: ProductionLevel): number {
  return Math.max(-2, Math.min(2, level - expectedProduction(p)));
}

export interface ShowCosts { venue: number; crew: number; tv: number; talent: number }

/** A show's fixed costs before the wrestlers paid per appearance. House shows travel light. */
export function showCosts(p: Promotion, show: Pick<ShowTemplate, 'production' | 'venueSize' | 'kind' | 'durationMinutes'>, televised: boolean): ShowCosts {
  const level = PRODUCTION[productionOf(p, show)];
  return {
    venue: VENUES[show.venueSize].cost,
    crew: Math.round(level.crew * (show.kind === 'house_show' ? 0.5 : 1)),
    tv: televised ? Math.round((show.durationMinutes / 60) * level.tvPerHour) : 0,
    talent: 0,
  };
}

export const PPV_PRICE = 40;
export const PPV_PROMOTION_SHARE = 0.5;

/** Local wage levels (US = 1): lucha libre and European scenes pay far less. */
export const REGION_WAGE: Record<RegionId, number> = {
  usa: 1, canada: 0.85, mexico: 0.4, latam: 0.35, uk: 0.6, europe: 0.6, japan: 0.8, oceania: 0.6,
};

/** Weekly salary a wrestler asks for at a promotion of a given size and home region. */
export function askingSalary(w: Wrestler, size: PromotionSize, region: RegionId = 'usa'): number {
  // Wrestlers price themselves on their best market.
  const pop = Math.max(...Object.values(w.popularity));
  const base = 500 + 4 * Math.pow(Math.max(pop, 5), 2.3);
  return Math.round((base * SIZE_PAY[size] * REGION_WAGE[region]) / 50) * 50 || 50;
}

/** TV audiences: 420K, 5.70M. */
export const formatViewers = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : `${Math.round(n)}`);

export function formatMoney(n: number): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  // One format everywhere, without trailing zeros: $400K, $1.5M, $1.47M.
  const trim = (x: string) => (x.includes('.') ? x.replace(/0+$/, '').replace(/\.$/, '') : x);
  if (a >= 1e6) return `${sign}$${trim((a / 1e6).toFixed(2))}M`;
  if (a >= 1e3) return `${sign}$${trim((a / 1e3).toFixed(1))}K`;
  return `${sign}$${Math.round(a)}`;
}

/**
 * Special-event buys: Σ households · (popularity/100)^4 · 0.83%.
 * The 4th power makes PPV a big-company business: pop 82 → ~450K US buys, pop 22 → ~2K.
 */
export function ppvBuysFor(popularity: Record<RegionId, number>): number {
  let buys = 0;
  for (const [r, hh] of Object.entries(HOUSEHOLDS)) buys += hh * 1e6 * Math.pow(popularity[r as RegionId] / 100, 4) * 0.0083;
  return buys;
}

/** What the average fan spends on merch at a show. */
export const MERCH_PER_HEAD: Record<PromotionSize, number> = { local: 4, regional: 6, national: 9, global: 12 };
