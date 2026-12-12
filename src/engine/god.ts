// God mode: tools for players who want to shape their world by hand.

import type { Alignment, Gender, RegionId, Style, World, Wrestler } from './types';
import { Rng, hashString } from './rng';
import { generateWrestler } from './generate/wrestler';
import { REGION_IDS } from './regions';
import { clamp, newId } from './util';

export interface NewWrestler {
  name: string;
  gender: Gender;
  nationality: RegionId;
  style: Style;
  alignment: Alignment;
  age: number;
  /** Talent level 0-100 the attributes are rolled around. */
  level: number;
  /** Popularity in the home region. */
  popularity: number;
  /** Sign to the player's roster on a one-year deal, or leave as a free agent. */
  signToMe: boolean;
}

export function createWrestler(world: World, spec: NewWrestler): Wrestler {
  const rng = new Rng(hashString(`${world.seed}:god:${world.nextId}`));
  const w = generateWrestler(rng, {
    id: newId(world, 'w'), name: spec.name.trim() || undefined, gender: spec.gender, nationality: spec.nationality,
    style: spec.style, age: spec.age, level: clamp(spec.level, 1, 99), homePopularity: clamp(spec.popularity, 0, 100),
  }, world.day);
  w.alignment = spec.alignment;
  if (spec.signToMe) {
    const p = world.promotions[world.playerPromotionId];
    w.contract = { promotionId: p.id, type: 'written', amount: 500, startDay: world.day, endDay: world.day + 364, exclusive: true };
  } else delete w.contract;
  world.wrestlers[w.id] = w;
  return w;
}

/** Set any visible or hidden number on a wrestler (clamped to 0-100). */
export function godSet(w: Wrestler, group: 'attrs' | 'hidden', key: string, value: number) {
  (w[group] as unknown as Record<string, number>)[key] = Math.round(clamp(value, 0, 100));
}

/** Set popularity in one region; the others follow it a little. */
export function godSetPopularity(w: Wrestler, region: RegionId, value: number) {
  w.popularity[region] = Math.round(clamp(value, 0, 100));
}

export const GOD_REGIONS = REGION_IDS;
