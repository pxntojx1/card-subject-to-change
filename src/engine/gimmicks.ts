// Gimmicks: the character a wrestler plays. How well it suits them sets a rating that adds to
// their matches and promos and to how fast they get over. A gimmick wears out over the years
// unless the wrestler is a big star, and can be changed (repackaged) at a cost.

import type { Attributes, Wrestler, World } from './types';
import { Rng, hashString } from './rng';
import { ageOf } from './people';
import { clamp } from './util';
import { worksFor } from './deals';

export type GimmickKind =
  | 'monster' | 'technician' | 'daredevil' | 'showoff' | 'hero' | 'brawler' | 'underdog' | 'enforcer'
  | 'veteran' | 'snob' | 'comedy' | 'mystic' | 'athlete' | 'rebel' | 'masked';

interface GimmickDef { label: string; blurb: string; attrs: Partial<Record<keyof Attributes, number>>; align?: 'face' | 'heel' }

export const GIMMICKS: Record<GimmickKind, GimmickDef> = {
  monster: { label: 'Monster', blurb: 'Big, scary, unstoppable. Needs power and presence.', attrs: { strength: 2, toughness: 1.5, starQuality: 1 } },
  technician: { label: 'Mat technician', blurb: 'Holds, counters and ring smarts.', attrs: { technical: 2, psychology: 1.5 } },
  daredevil: { label: 'Daredevil', blurb: 'Risks everything off the top rope.', attrs: { aerial: 2, agility: 1.5, charisma: 0.5 }, align: 'face' },
  showoff: { label: 'Cocky show-off', blurb: 'Loves the sound of their own voice. Fans love to hate it.', attrs: { charisma: 1.5, mic: 1.5, starQuality: 1 }, align: 'heel' },
  hero: { label: "People's hero", blurb: 'The one the crowd stands behind.', attrs: { charisma: 2, starQuality: 1.5, mic: 0.5 }, align: 'face' },
  brawler: { label: 'Street brawler', blurb: 'Fists first, questions later.', attrs: { brawling: 2, toughness: 1.5 } },
  underdog: { label: 'Underdog', blurb: 'Takes a beating and keeps getting up.', attrs: { selling: 2, agility: 1, charisma: 1 }, align: 'face' },
  enforcer: { label: 'Enforcer', blurb: 'Muscle for hire, does the dirty work.', attrs: { strength: 1.5, brawling: 1.5, toughness: 1 }, align: 'heel' },
  veteran: { label: 'Grizzled veteran', blurb: 'Been there, done it. Only works for older hands.', attrs: { psychology: 2, technical: 1, mic: 0.5 } },
  snob: { label: 'Rich snob', blurb: 'Looks down on everyone, especially the fans.', attrs: { mic: 2, acting: 1.5 }, align: 'heel' },
  comedy: { label: 'Comedy act', blurb: 'Gets laughs. Hard to take seriously in a title match.', attrs: { acting: 2, charisma: 1.5 } },
  mystic: { label: 'Dark mystic', blurb: 'Eerie entrances and mind games.', attrs: { acting: 2, starQuality: 1, psychology: 0.5 }, align: 'heel' },
  athlete: { label: 'Pure athlete', blurb: 'Fast, strong, tireless.', attrs: { stamina: 1.5, agility: 1.5, strength: 1 }, align: 'face' },
  rebel: { label: 'Rebel', blurb: 'Answers to nobody, least of all the office.', attrs: { charisma: 1.5, mic: 1.5, brawling: 1 } },
  masked: { label: 'Masked mystery', blurb: 'The mask is the character. Only for masked wrestlers.', attrs: { aerial: 1, agility: 1, starQuality: 1.5 } },
};
export const GIMMICK_KINDS = Object.keys(GIMMICKS) as GimmickKind[];

/** Weeks after a change before another is allowed. */
export const REPACKAGE_COOLDOWN = 8;

/** How well a gimmick suits the wrestler, before wear: 0-100. */
export function gimmickFit(world: World, w: Wrestler, kind: GimmickKind): number {
  const g = GIMMICKS[kind];
  let sum = 0, wt = 0;
  for (const [k, v] of Object.entries(g.attrs) as [keyof Attributes, number][]) { sum += w.attrs[k] * v; wt += v; }
  let fit = (sum / wt) * 0.8 + w.attrs.charisma * 0.2;
  if (g.align && w.alignment !== g.align) fit -= w.alignment === 'tweener' ? 6 : 15;
  if (kind === 'masked' && !w.masked) fit -= 35;
  if (kind === 'veteran' && ageOf(w, world.day) < 34) fit -= 20;
  if (kind === 'monster' && w.attrs.strength < 60) fit -= 10;
  return Math.round(clamp(fit));
}

/** Weeks the current gimmick has been running. */
export function gimmickWeeks(world: World, w: Wrestler): number {
  return w.gimmick ? Math.max(0, Math.floor((world.day - w.gimmick.since) / 7)) : 0;
}

/** Wear: two years in, a gimmick starts to feel stale; stars wear theirs out half as fast. New ones take a month to catch on. */
export function gimmickWear(world: World, w: Wrestler): number {
  const weeks = gimmickWeeks(world, w);
  if (weeks < 4) return 5;
  const star = Math.max(...Object.values(w.popularity)) >= 70;
  return Math.min(25, Math.max(0, weeks - 104) / (star ? 12 : 6));
}

/** The rating the crowd gives the act right now, 0-100. */
export function gimmickRating(world: World, w: Wrestler): number {
  if (!w.gimmick) return 50;
  return Math.round(clamp(gimmickFit(world, w, w.gimmick.kind) - gimmickWear(world, w)));
}

export function gimmickLabel(r: number): string {
  return r >= 80 ? 'Perfect fit' : r >= 65 ? 'Works well' : r >= 50 ? 'Fine' : r >= 35 ? 'Not working' : 'A bad fit';
}

/** Best gimmicks for them, best first. */
export function gimmickOptions(world: World, w: Wrestler): { kind: GimmickKind; fit: number }[] {
  return GIMMICK_KINDS.map((kind) => ({ kind, fit: gimmickFit(world, w, kind) })).sort((a, b) => b.fit - a.fit);
}

/** Bonus a segment gets from its wrestlers' gimmicks (matches count it less than promos). */
export function gimmickBonus(world: World, ws: Wrestler[], talk: boolean): number {
  if (!ws.length) return 0;
  const avg = ws.reduce((s, w) => s + gimmickRating(world, w), 0) / ws.length;
  const b = talk ? (avg - 55) / 12 : (avg - 55) / 20;
  return Math.round(clamp(b, talk ? -2.5 : -1.5, talk ? 2.5 : 1.5) * 10) / 10;
}

/** A good gimmick makes the crowd take to someone faster. */
export function gimmickPull(world: World, w: Wrestler): number {
  return 0.75 + gimmickRating(world, w) / 200;
}

/** Why a change isn't possible right now, if it isn't. */
export function repackageProblem(world: World, w: Wrestler, kind: GimmickKind): string | null {
  if (w.gimmick?.kind === kind) return 'That is already their gimmick.';
  if (w.gimmick && gimmickWeeks(world, w) < REPACKAGE_COOLDOWN) return `They only just changed; wait ${REPACKAGE_COOLDOWN - gimmickWeeks(world, w)} more weeks.`;
  if (w.contract?.clauses?.creative && gimmickFit(world, w, kind) < gimmickRating(world, w)) return 'Their creative control lets them refuse a worse character.';
  return null;
}

/** Repackage: a new character. Stars lose some of what they built; a dud act is a relief to drop. */
export function repackage(world: World, w: Wrestler, kind: GimmickKind, force = false): string {
  const problem = repackageProblem(world, w, kind);
  if (problem && !force) return problem;
  const old = gimmickRating(world, w);
  (w.formerGimmicks ??= []).push(w.gimmick?.kind ?? kind);
  if (w.formerGimmicks.length > 6) w.formerGimmicks.shift();
  w.gimmick = { kind, since: world.day };
  w.momentum = 0;
  if (old >= 60) {
    for (const r of Object.keys(w.popularity) as (keyof typeof w.popularity)[]) w.popularity[r] = Math.round(w.popularity[r] * 0.92 * 10) / 10;
    w.morale = clamp(w.morale - 6);
    return `${w.name} is now a ${GIMMICKS[kind].label.toLowerCase()}. They liked the old act, and some fans miss it.`;
  }
  if (old < 40) w.morale = clamp(w.morale + 3);
  return `${w.name} is now a ${GIMMICKS[kind].label.toLowerCase()}. Expect it to take a month to catch on.`;
}

/** Everyone gets a gimmick that suits them, already running for a while. */
export function ensureGimmicks(world: World) {
  for (const w of Object.values(world.wrestlers)) {
    if (w.gimmick) continue;
    const rng = new Rng(hashString(`${world.seed}:gimmick:${w.id}`));
    const top = gimmickOptions(world, w).slice(0, 3);
    const pick = rng.chance(0.6) ? top[0] : top[rng.int(0, top.length - 1)];
    w.gimmick = { kind: pick.kind, since: world.day - rng.int(0, 160) * 7 };
  }
}

/** AI promotions repackage acts that clearly don't work. */
export function weeklyGimmicks(world: World) {
  ensureGimmicks(world);
  const rng = new Rng(hashString(`${world.seed}:gimmicks:${world.day}`));
  for (const w of Object.values(world.wrestlers)) {
    if (!w.contract || w.retired || worksFor(w, world.playerPromotionId)) continue;
    if (gimmickRating(world, w) >= 45 || gimmickWeeks(world, w) < 26 || !rng.chance(0.04)) continue;
    const best = gimmickOptions(world, w).find((o) => o.kind !== w.gimmick?.kind);
    if (best && best.fit > gimmickRating(world, w) + 10) repackage(world, w, best.kind, true);
  }
}
