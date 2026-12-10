import type { MatchStyle, PromotionSize, RegionId } from '../types';

/** A promotion the player makes up before starting a save. */
export interface OwnPromotion {
  name: string;
  abbr: string;
  size: PromotionSize;
  homeRegion: RegionId;
  matchStyle: MatchStyle;
  womenOnly: boolean;
  /** true: start with generated wrestlers; false: an empty roster to fill from free agents. */
  roster: boolean;
}

/** Starting popularity and prestige for a new promotion of each size. */
const START: Record<PromotionSize, { popularity: number; prestige: number }> = {
  local: { popularity: 12, prestige: 15 },
  regional: { popularity: 25, prestige: 30 },
  national: { popularity: 45, prestige: 50 },
  global: { popularity: 65, prestige: 70 },
};

/** Add the player's own promotion to a database (or mod) and make it the one they run. */
export function withOwnPromotion(db: Record<string, unknown>, own: OwnPromotion): Record<string, unknown> {
  const promotions = Array.isArray(db.promotions) ? db.promotions : [];
  const { roster, ...rest } = own;
  return {
    ...db,
    promotions: [...promotions, {
      ...rest,
      name: own.name.trim(),
      abbr: own.abbr.trim(),
      popularity: START[own.size].popularity,
      prestige: START[own.size].prestige,
      fillRoster: roster,
    }],
    playerPromotion: own.abbr.trim(),
  };
}

/** Why a new promotion can't be made, or '' if it can. */
export function ownPromotionProblem(own: OwnPromotion, taken: { name: string; abbr: string }[]): string {
  const name = own.name.trim();
  const abbr = own.abbr.trim();
  if (!name) return 'Give your promotion a name.';
  if (!abbr) return 'Give it a short abbreviation, like ACW.';
  if (abbr.length > 8) return 'Keep the abbreviation to 8 characters or fewer.';
  const lower = (s: string) => s.toLowerCase();
  if (taken.some((p) => lower(p.abbr) === lower(abbr))) return `${abbr} is already taken by another promotion.`;
  if (taken.some((p) => lower(p.name) === lower(name))) return `There is already a promotion called ${name}.`;
  return '';
}
