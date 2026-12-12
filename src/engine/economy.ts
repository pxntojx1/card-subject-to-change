import type { PromotionSize, RegionId, VenueSize, Wrestler } from './types';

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

/** TV production cost per hour of televised show. */
export const TV_PRODUCTION_PER_HOUR: Record<PromotionSize, number> = {
  local: 1_000, regional: 8_000, national: 60_000, global: 250_000,
};

/** Ring crew, travel, security, staff per event. */
export const EVENT_OPERATIONS: Record<PromotionSize, number> = {
  local: 1_500, regional: 6_000, national: 40_000, global: 150_000,
};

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
