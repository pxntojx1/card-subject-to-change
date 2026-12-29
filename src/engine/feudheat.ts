import { nightOf } from './eventindex';
import type { Feud, MatchSegment, ScheduledEvent, Segment, World, Wrestler } from './types';
import { onBrand } from './brands';
import { freshFeudHeat } from './booking';
import { isInjured } from './hurt';
import { tasteAt } from './product';
import { matchHeatDelta } from './talkstyles';
import { worksFor } from './deals';
import { clamp, newId, round1 } from './util';

/**
 * Feud heat from what happens around a match, beyond the feud it was booked for:
 * wrestlers running in on a rival's match, and rivals who end up in the same match.
 */

const active = (world: World) => Object.values(world.feuds).filter((f) => f.endedDay === undefined);
const across = (f: Feud, a: string[], b: string[]) =>
  (f.sideA.some((x) => a.includes(x)) && f.sideB.some((x) => b.includes(x))) || (f.sideB.some((x) => a.includes(x)) && f.sideA.some((x) => b.includes(x)));
const heatUp = (f: Feud, d: number) => {
  const before = f.heat;
  f.heat = round1(clamp(f.heat + d));
  f.peakHeat = Math.max(f.peakHeat ?? 0, f.heat);
  return f.heat - before;
};
const sideName = (world: World, ids: string[]) => ids.map((id) => world.wrestlers[id]?.name ?? '?').join(' & ');

/** Run-in heat per active feud the helper has with someone they attack. */
export const RUN_IN_HEAT = { won: 7, lost: 5 } as const;
/** Heat a run-in on a new rival starts their feud with. */
export const RUN_IN_NEW_FEUD = 8;

/** The individual run-ins that can actually happen: valid side, not in the match, not hurt. */
export function runInWrestlers(world: World, seg: MatchSegment, day: number): { w: Wrestler; side: number }[] {
  const inMatch = new Set(seg.sides.flat());
  return (seg.runIns ?? [])
    .filter((r) => r.side >= 0 && r.side < seg.sides.length && !inMatch.has(r.id))
    .map((r) => ({ w: world.wrestlers[r.id], side: r.side }))
    .filter((r) => r.w && !r.w.retired && !isInjured(r.w, day));
}

/** Feuds a run-in would heat up: the helper against anyone on the sides they attack. */
export function runInFeuds(world: World, seg: MatchSegment, helperId: string, side: number): Feud[] {
  const victims = seg.sides.filter((_, i) => i !== side).flat();
  return active(world).filter((f) => across(f, [helperId], victims));
}

const runInShare = (story: number, won: boolean) => (won ? (story - 50) / 30 - 0.3 : (story - 50) / 50);

/** What the individual run-ins add to (or take from) the match rating. Changes nothing. */
export function runInRating(world: World, ev: ScheduledEvent, seg: MatchSegment): number {
  const story = tasteAt(world, ev).story;
  const sum = runInWrestlers(world, seg, nightOf(ev)).reduce((s, { side }) => s + runInShare(story, seg.winner === side), 0);
  return round1(Math.max(-3, Math.min(4, sum)));
}

/**
 * Individual run-ins. Each one: a cheap win the story crowd likes (or a backfire),
 * heat on every feud the helper has with the people they attack, and a new feud
 * when there was none.
 */
export function individualRunIns(world: World, ev: ScheduledEvent, seg: MatchSegment): { bonus: number; notes: string[] } {
  const helpers = runInWrestlers(world, seg, nightOf(ev));
  if (!helpers.length) return { bonus: 0, notes: [] };
  const notes: string[] = [];
  for (const { w, side } of helpers) {
    w.lastAppearanceDay = world.day;
    const won = seg.winner === side;
    w.momentum = clamp(w.momentum + (won ? 3 : 1), -100, 100);
    const victims = seg.sides.filter((_, i) => i !== side).flat();
    notes.push(won ? `${w.name} ran in and made the difference for ${sideName(world, seg.sides[side])}.` : `${w.name} ran in, and it still wasn't enough.`);
    const feuds = runInFeuds(world, seg, w.id, side);
    for (const f of feuds) {
      const d = heatUp(f, won ? RUN_IN_HEAT.won : RUN_IN_HEAT.lost);
      notes.push(`${w.name}'s feud with ${sideName(world, (f.sideA.includes(w.id) ? f.sideB : f.sideA))} heats up: +${Math.round(d)}.`);
    }
    // Nothing between them yet: the run-in starts it.
    if (!feuds.length && victims.length && worksFor(w, ev.promotionId)) {
      const targets = victims.filter((id) => worksFor(world.wrestlers[id], ev.promotionId)).slice(0, 2);
      if (targets.length) {
        const f: Feud = { id: newId(world, 'f'), promotionId: ev.promotionId, sideA: [w.id], sideB: targets, heat: freshFeudHeat(world, [w.id], targets) + RUN_IN_NEW_FEUD, startDay: world.day };
        world.feuds[f.id] = f;
        notes.push(`A new rivalry: ${w.name} vs ${sideName(world, targets)}.`);
      }
    }
  }
  return { bonus: runInRating(world, ev, seg), notes };
}

/** A faction run-in also heats the helpers' own feuds with the people they attacked. */
export function factionRunInFeuds(world: World, seg: MatchSegment, helpers: Wrestler[], side: number, won: boolean): string[] {
  const notes: string[] = [];
  for (const w of helpers) for (const f of runInFeuds(world, seg, w.id, side)) {
    if (f.id === seg.feudId) continue;
    const d = heatUp(f, won ? RUN_IN_HEAT.won : RUN_IN_HEAT.lost);
    notes.push(`${w.name}'s feud heats up: +${Math.round(d)}.`);
  }
  return notes;
}

/** Feuds, other than the one the match is for, with people on both sides of it inside this match. */
export function feudsInMatch(world: World, seg: MatchSegment): { f: Feud; partners: boolean }[] {
  const all = seg.sides.flat();
  const out: { f: Feud; partners: boolean }[] = [];
  for (const f of active(world)) {
    if (f.id === seg.feudId || f.promotionId === undefined) continue;
    const a = f.sideA.filter((x) => all.includes(x));
    const b = f.sideB.filter((x) => all.includes(x));
    if (!a.length || !b.length) continue;
    const sideOf = (id: string) => seg.sides.findIndex((s) => s.includes(id));
    // Forced to team up: rivals on the same side.
    const partners = a.every((x) => b.every((y) => sideOf(x) === sideOf(y)));
    out.push({ f, partners });
  }
  return out;
}

/** Heat a feud gets when its rivals share a match it wasn't booked for. */
export function sharedMatchHeat(rating: number, decisive: boolean, partners: boolean): number {
  if (partners) return rating >= 35 ? 4 + Math.max(0, rating - 50) / 10 : 2; // they can't stand each other: it shows either way
  return round1(matchHeatDelta(rating, decisive, false) * 0.6);
}

/** Apply it after the match. */
export function applySharedMatchHeat(world: World, seg: MatchSegment, rating: number, decisive: boolean): string[] {
  const notes: string[] = [];
  for (const { f, partners } of feudsInMatch(world, seg)) {
    const d = heatUp(f, sharedMatchHeat(rating, decisive, partners));
    const who = `${sideName(world, f.sideA)} and ${sideName(world, f.sideB)}`;
    if (Math.round(d) !== 0) notes.push(partners
      ? `${who} had to team up, and could barely stand it: feud heat +${Math.round(d)}.`
      : `${who} crossed paths in this match: feud heat ${d > 0 ? '+' : ''}${Math.round(d)}.`);
  }
  return notes;
}

/** Share of its heat a feud loses when a show leaves it out, at most once in this many days. */
export const LEFT_OUT = { share: 0.1, days: 7, ends: 8 } as const;

/** Was a feud part of this segment: booked for it, or people from both sides in the middle of it? */
function feudIn(f: Feud, s: Segment): boolean {
  if (s.feudId === f.id) return true;
  const there = s.kind === 'match'
    ? [...s.sides.flat(), ...(s.runIns ?? []).map((r) => r.id), ...(s.after?.by ?? []), ...(s.after?.on ?? []), ...(s.after?.save ?? [])]
    : [...s.participants, ...(s.targets ?? [])];
  return f.sideA.some((x) => there.includes(x)) && f.sideB.some((x) => there.includes(x));
}

/**
 * After a show: the feuds it left out cool off. This is the only time a feud loses heat for being
 * ignored, so nothing is lost on days without a show, or the week after one. House shows don't
 * count: they aren't where stories are told.
 */
export function coolFeuds(world: World, ev: ScheduledEvent) {
  if (ev.kind === 'taping' || ev.kind === 'house_show' || !ev.result || !ev.card?.length) return;
  const cooled: string[] = [];
  const over: string[] = [];
  for (const f of active(world)) {
    if (f.promotionId !== ev.promotionId) continue;
    if (ev.card.some((s) => feudIn(f, s))) { f.seenDay = world.day; continue; }
    if (world.day - Math.max(f.startDay, f.seenDay ?? 0, f.cooledDay ?? 0) < LEFT_OUT.days) continue;
    const people = [...f.sideA, ...f.sideB].map((id) => world.wrestlers[id]).filter(Boolean);
    if (!people.some((w) => onBrand(world, w, ev))) continue;
    const before = f.heat;
    f.heat = round1(f.heat * (1 - LEFT_OUT.share));
    f.cooledDay = world.day;
    if (f.heat < LEFT_OUT.ends) f.endedDay = world.day;
    const who = `${sideName(world, f.sideA)} vs ${sideName(world, f.sideB)}`;
    if (f.endedDay !== undefined) over.push(who); else cooled.push(`${who} (-${Math.max(1, Math.round(before - f.heat))})`);
  }
  if (!cooled.length && !over.length || ev.promotionId !== world.playerPromotionId) return;
  const report = world.inbox.find((m) => m.day === world.day && m.ref?.type === 'event' && m.ref.id === ev.id);
  if (!report) return;
  if (cooled.length) report.body += `\nFeuds left out of the show lost heat: ${cooled.join(', ')}.`;
  if (over.length) report.body += `\nNobody cares about these feuds any more, so they're over: ${over.join(', ')}.`;
}
