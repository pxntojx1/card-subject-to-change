import type { RegionId } from './types';

export interface RegionInfo {
  id: RegionId;
  name: string;
  /** Relative market size (TV households, ticket demand). */
  market: number;
}

export const REGIONS: RegionInfo[] = [
  { id: 'usa', name: 'United States', market: 1.0 },
  { id: 'canada', name: 'Canada', market: 0.18 },
  { id: 'mexico', name: 'Mexico', market: 0.35 },
  { id: 'latam', name: 'South America', market: 0.3 },
  { id: 'uk', name: 'United Kingdom', market: 0.25 },
  { id: 'europe', name: 'Europe', market: 0.45 },
  { id: 'japan', name: 'Japan', market: 0.4 },
  { id: 'oceania', name: 'Oceania', market: 0.1 },
];

export const REGION_IDS = REGIONS.map((r) => r.id);
export const regionName = (id: RegionId) => REGIONS.find((r) => r.id === id)!.name;

/** Cultural closeness: how much popularity spills over between regions. */
export function regionAffinity(a: RegionId, b: RegionId): number {
  if (a === b) return 1;
  const groups: RegionId[][] = [
    ['usa', 'canada'],
    ['mexico', 'latam'],
    ['uk', 'europe'],
    ['japan'],
    ['oceania', 'uk'],
    ['usa', 'mexico'],
  ];
  return groups.some((g) => g.includes(a) && g.includes(b)) ? 0.5 : 0.2;
}

export function emptyRegionMap(value = 0): Record<RegionId, number> {
  return Object.fromEntries(REGION_IDS.map((r) => [r, value])) as Record<RegionId, number>;
}
