/** Key for "have we seen this exact match recently?" (any sides, any order). */
export function matchupKey(sides: string[][]): string {
  return sides.map((s) => [...s].sort().join('+')).sort().join(' vs ');
}

/** A rematch inside this many days needs a reason, or the crowd hardly cares. */
export const REMATCH_DAYS = 28;

export interface RematchCheck {
  days?: number;
  /** Same match too soon with nothing new: the crowd barely cares. */
  stale: boolean;
  /** Why a quick rematch is still fine. */
  reason?: 'blowoff' | 'stipulation' | 'heat';
}

type MatchLike = { sides: string[][]; matchType: string; stakes?: string; blowoff?: boolean };
type WorldLike = {
  day: number;
  recentMatchups?: Record<string, number>;
  matchupInfo?: Record<string, { type: string; stakes?: string; heat?: number }>;
};

/**
 * Is this the same match again within four weeks? It still works as a blowoff,
 * with a new stipulation, or when the feud got hotter since they last met.
 */
export function rematchCheck(world: WorldLike, seg: MatchLike, feudHeat?: number): RematchCheck {
  const key = matchupKey(seg.sides);
  const last = world.recentMatchups?.[key];
  if (last === undefined || world.day - last >= REMATCH_DAYS) return { stale: false };
  const days = world.day - last;
  const info = world.matchupInfo?.[key];
  if (seg.blowoff) return { days, stale: false, reason: 'blowoff' };
  if (info && (info.type !== seg.matchType || (info.stakes ?? '') !== (seg.stakes ?? ''))) return { days, stale: false, reason: 'stipulation' };
  if (info && feudHeat !== undefined && info.heat !== undefined && feudHeat >= info.heat + 3) return { days, stale: false, reason: 'heat' };
  return { days, stale: true };
}

/** Remember how this matchup looked, for the next rematch check. */
export function recordMatchup(world: WorldLike, seg: MatchLike, feudHeat?: number) {
  const key = matchupKey(seg.sides);
  world.recentMatchups ??= {};
  world.matchupInfo ??= {};
  world.recentMatchups[key] = world.day;
  world.matchupInfo[key] = { type: seg.matchType, stakes: seg.stakes, heat: feudHeat };
}

/** Repeat weight for a stale rematch: with REPEAT_PENALTY 3, about 12 rating points. */
export const STALE_REPEAT = 4;
