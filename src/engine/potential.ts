// Current ability and potential. Every wrestler has an overall rating (OVR,
// what they are now) and a potential (the best OVR they can reach). The real
// potential is hidden: the player only sees an estimate from scouts and
// coaches, which gets sharper the longer the wrestler works for them.

import type { Attributes, Wrestler, World } from './types';
import { attributeCeiling, ageOf } from './people';
import { overallRating, popularityIn } from './ratings/wrestler';
import { hashString } from './rng';
import { clamp } from './util';
import { contractWith, worksFor } from './deals';

/** The real potential (hidden): OVR with every attribute at its ceiling. */
export function potentialRating(w: Wrestler): number {
  const maxed = { ...w.attrs };
  for (const k of Object.keys(maxed) as (keyof Attributes)[]) maxed[k] = Math.max(w.attrs[k], attributeCeiling(w, k));
  return Math.max(overallRating(w.attrs), overallRating(maxed));
}

/** How well the player's staff knows this wrestler, 0-1. */
export function knowledgeOf(world: World, w: Wrestler): number {
  const p = world.promotions[world.playerPromotionId];
  const trainee = p.academy?.trainees.find((t) => t.w.id === w.id);
  let k: number;
  if (trainee) k = 0.5 + Math.min(1, (world.day - trainee.joinedDay) / 112) * 0.45;
  else if (worksFor(w, p.id)) k = 0.45 + Math.min(1, (world.day - contractWith(w, p.id)!.startDay) / 280) * 0.5;
  else k = 0.15 + popularityIn(w, p.homeRegion) / 250;
  // Veterans have shown what they are.
  const age = ageOf(w, world.day);
  if (age >= 31) k = Math.max(k, 0.85);
  else if (age >= 28) k = Math.max(k, 0.6);
  return clamp(k, 0, 0.97);
}

export interface PotentialEstimate {
  low: number;
  high: number;
  mid: number;
  /** How sure the staff is. */
  confidence: 'Rough guess' | 'Scouted' | 'Well known' | 'Certain';
  verdict: string;
}

/** What the scouts think: a range around the real potential, narrower with knowledge. */
export function potentialEstimate(world: World, w: Wrestler): PotentialEstimate {
  const ovr = overallRating(w.attrs);
  const real = potentialRating(w);
  const k = knowledgeOf(world, w);
  const u = ((hashString(`${world.seed}:pot:${w.id}`) % 2001) / 1000) - 1; // fixed per wrestler, -1..1
  const mid = clamp(real + u * 14 * (1 - k), ovr, 99);
  const half = 2 + 12 * (1 - k);
  const low = Math.round(clamp(mid - half, ovr, 99));
  const high = Math.round(clamp(mid + half, low, 99));
  const confidence = k >= 0.9 ? 'Certain' : k >= 0.7 ? 'Well known' : k >= 0.45 ? 'Scouted' : 'Rough guess';
  const room = mid - ovr;
  const verdict = room < 3 ? (high - ovr <= 4 ? 'At their peak' : 'Might not grow much')
    : mid >= 80 ? 'Could be a main-eventer'
      : mid >= 70 ? 'Upper-card potential'
        : mid >= 60 ? 'Solid midcard potential'
          : mid >= 50 ? 'Could be a useful hand'
            : 'Limited upside';
  return { low, high, mid: Math.round(mid), confidence, verdict };
}

/** 0-5 stars in halves, for ability and potential. */
export function abilityStars(v: number): number {
  return clamp(Math.round(v / 10) / 2, 0.5, 5);
}
