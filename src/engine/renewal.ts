// How the other companies keep their rosters fresh.
//
// Left alone, every company would keep renewing the same people until they retired and no new
// star could ever break through. So a deal running out is a real decision: fading veterans and
// people going nowhere are let go, a bigger company may tempt a star away, and half the
// signings are prospects instead of names. Each company also picks a few young wrestlers to
// push: they win more, get title shots, and grow into the main event.

import { activePromotions, contractsOf, worksFor } from './deals';
import { addInbox } from './inbox';
import { ageOf } from './people';
import { potentialRating } from './potential';
import { overallRating, popularityIn } from './ratings/wrestler';
import type { Rng } from './rng';
import type { Promotion, World, Wrestler } from './types';
import { clamp } from './util';

/** Weeks a push lasts before the company looks again. */
const PUSH_DAYS = 210;

const rosterOf = (world: World, pid: string) => Object.values(world.wrestlers).filter((w) => !w.retired && worksFor(w, pid));

/** Chance another company lets someone go when their deal runs out. */
export function letGoChance(world: World, w: Wrestler, p: Promotion): number {
  const age = ageOf(w, world.day);
  let c = { jobber: 0.28, opener: 0.2, lower: 0.12, mid: 0.06, upper: 0.03, main: 0.01 }[w.cardPosition];
  if (age >= 36) c += (age - 35) * 0.045 * (w.cardPosition === 'main' ? 0.35 : w.cardPosition === 'upper' ? 0.6 : 1);
  // Kids with something about them get time.
  if (age <= 26) c *= potentialRating(w) >= 70 ? 0.2 : 0.7;
  const size = rosterOf(world, p.id).length;
  if (size < (p.rosterTarget ?? size) * 0.85) c *= 0.4;
  else if (size > (p.rosterTarget ?? size)) c *= 1.3;
  return clamp(c, 0, 0.85);
}

/** Lowest overall rating each size of company looks at when it scouts prospects. */
const PROSPECT_FLOOR: Record<Promotion['size'], number> = { local: 25, regional: 34, national: 40, global: 45 };

/** Prospects a company would sign, best first: what they are now and what the scouts see in them. */
export function prospects(world: World, p: Promotion, pool: Wrestler[], rng: Rng): Wrestler[] {
  return pool
    .filter((w) => ageOf(w, world.day) <= 27 && overallRating(w.attrs) >= PROSPECT_FLOOR[p.size])
    .map((w) => ({ w, s: 0.5 * overallRating(w.attrs) + 0.6 * potentialRating(w) + 0.15 * w.attrs.charisma + rng.normal(0, 7) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.w);
}

/** Tell the player when a name changes sides. */
export function noteMove(world: World, w: Wrestler, from: Promotion, to?: Promotion) {
  const pop = Math.max(popularityIn(w, from.homeRegion), to ? popularityIn(w, to.homeRegion) : 0);
  if (pop < 55) return;
  addInbox(world, to
    ? { category: 'news', title: `${w.name} jumps to ${to.name}`, body: `${w.name}'s deal with ${from.name} ran out and ${to.name} got their signature. It changes the picture for both companies.`, ref: { type: 'wrestler', id: w.id } }
    : { category: 'news', title: `${from.name} let ${w.name} go`, body: `${from.name} did not renew ${w.name}, who is now a free agent.`, ref: { type: 'wrestler', id: w.id } });
}

const PUSHES: Record<Promotion['size'], number> = { local: 1, regional: 2, national: 3, global: 3 };

/** Weekly: every other company keeps a few young wrestlers on the way up. */
export function weeklyPushes(world: World) {
  for (const p of activePromotions(world)) {
    if (p.id === world.playerPromotionId) { delete p.pushes; continue; }
    const mine = new Set(contractsOfPromotion(world, p.id));
    const kept = (p.pushes ?? []).filter((x) => x.until > world.day && mine.has(x.id) && world.wrestlers[x.id].cardPosition !== 'main');
    if (kept.length < PUSHES[p.size]) {
      const next = [...mine].map((id) => world.wrestlers[id])
        .filter((w) => ageOf(w, world.day) <= 30 && !w.managerOnly && w.cardPosition !== 'main' && !kept.some((x) => x.id === w.id))
        .map((w) => ({ w, s: potentialRating(w) + 0.3 * w.attrs.charisma + 0.3 * w.attrs.starQuality + 0.4 * overallRating(w.attrs) }))
        .sort((a, b) => b.s - a.s)[0];
      if (next) kept.push({ id: next.w.id, until: world.day + PUSH_DAYS });
    }
    p.pushes = kept;
  }
}

function contractsOfPromotion(world: World, pid: string): string[] {
  return rosterOf(world, pid).filter((w) => contractsOf(w).some((c) => c.promotionId === pid)).map((w) => w.id);
}

export const pushed = (p: Promotion | undefined, wid: string) => Boolean(p?.pushes?.some((x) => x.id === wid));
