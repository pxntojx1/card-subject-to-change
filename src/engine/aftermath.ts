// What happens once the bell has rung.
//
// Any match can end with an attack: the loser who won't take it, the winner who won't stop,
// or somebody who came down for one of them. It is a short angle glued to a match, so it
// follows the same rules as the talking segments that end in violence (see beats.ts): it goes
// into the feud's memory, repeats wear thin, and somebody can get hurt. It costs show time,
// and only the first one on a card has its full effect.

import { ENDINGS, endingFit, rememberAngle } from './beats';
import { findFeud, recentBlowoff } from './booking';
import { startFeud } from './card';
import { sideName } from './teams';
import { worksFor } from './deals';
import { nightOf } from './eventindex';
import { isInjured } from './hurt';
import { fallOf } from './moves';
import { tasteAt } from './product';
import { afterMinutes } from './ratings/show';
import { relation } from './relationships';
import type { Rng } from './rng';
import { applyTalkOutcome, attackRisk } from './segments';
import type { AttackKind, EndBeat, MatchSegment, PostMatchAttack, ScheduledEvent, Segment, TalkSegment, World } from './types';
import { clamp, round1 } from './util';

interface AttackInfo {
  label: string;
  blurb: string;
  /** Feud heat after an ordinary match. */
  heat: number;
  /** Extra chance that somebody gets hurt. */
  risk: number;
  /** Condition the victims lose. */
  wear: number;
}

export const ATTACKS: Record<AttackKind, AttackInfo> = {
  beatdown: { label: 'Beatdown', blurb: 'The bell rings and one side keeps swinging until the other is left lying.', heat: 6, risk: 0, wear: 4 },
  sneak: { label: 'From behind', blurb: 'A cheap shot while the other side has its back turned. Best from a heel.', heat: 8, risk: 0.02, wear: 4 },
  weapon: { label: 'With a weapon', blurb: 'A chair, a belt, whatever is close. The most heat, and the easiest way to lose somebody for weeks.', heat: 10, risk: 0.09, wear: 9 },
  brawl: { label: 'Pull-apart brawl', blurb: 'Neither side stops at the bell. It takes security to end it, and nobody comes out on top.', heat: 8, risk: 0, wear: 3 },
};
export const ATTACK_ORDER: AttackKind[] = ['beatdown', 'sneak', 'weapon', 'brawl'];
/** Turning on your own side beats anything you can do to a rival. */
const BETRAYAL_HEAT = 12;
/** What the second attack on the same card is worth, then every one after that. */
const REPEATS = [1, 0.7, 0.4];

export interface AttackCast {
  by: string[];
  on: string[];
  save: string[];
  /** They were on the same side until tonight. */
  betrayal: boolean;
}

/** Partners, or friends: one friend in a gang isn't enough. */
const together = (world: World, a: string[], b: string[]) =>
  Object.values(world.teams ?? {}).some((t) => t.disbandedDay === undefined && a.some((id) => t.memberIds.includes(id)) && b.some((id) => t.memberIds.includes(id)))
  || a.every((x) => b.some((y) => relation(world, x, y) >= 35));

/** The two sides an attack is about: who lost and who won, or the first two when nobody does. */
export function attackSides(world: World, seg: MatchSegment): { loser: string[]; winner: string[] } {
  const won = seg.winner === null ? undefined : seg.sides[seg.winner];
  if (!won) return { loser: seg.sides[0] ?? [], winner: seg.sides[1] ?? [] };
  // With more than two sides, it's about whoever got beaten.
  const beaten = seg.sides.length > 2 ? fallOf(world, seg)?.on.id : undefined;
  return { loser: seg.sides.find((s, i) => i !== seg.winner && (!beaten || s.includes(beaten))) ?? [], winner: won };
}

/** Who does what to whom, once everyone who can't be there is out. Undefined when there's nobody left to do it. */
export function attackCast(world: World, ev: Pick<ScheduledEvent, 'promotionId' | 'day' | 'night'>, seg: MatchSegment): AttackCast | undefined {
  const x = seg.after;
  if (!x || seg.sides.length < 2) return undefined;
  const inMatch = seg.sides.flat();
  const there = (id: string) => {
    if (inMatch.includes(id)) return true;
    const w = world.wrestlers[id];
    return Boolean(w) && !w.retired && worksFor(w, ev.promotionId) && !isInjured(w, nightOf(ev));
  };
  const { loser, winner } = attackSides(world, seg);
  const by = [...new Set(x.from === 'loser' ? loser : x.from === 'winner' ? winner : x.by ?? [])].filter(there);
  const on = [...new Set(x.from === 'loser' ? winner : x.from === 'winner' ? loser : x.on ?? [])].filter((id) => inMatch.includes(id) && !by.includes(id));
  if (!by.length || !on.length) return undefined;
  // Nobody can save anyone from a fight both sides want.
  const save = x.kind === 'brawl' ? [] : [...new Set(x.save ?? [])].filter((id) => there(id) && !by.includes(id) && !on.includes(id));
  return { by, on, save, betrayal: x.kind !== 'brawl' && together(world, by, on) };
}

const endOf = (kind: AttackKind, c: AttackCast): EndBeat =>
  (c.betrayal ? 'betray' : c.save.length ? 'save' : kind === 'brawl' ? 'brawl' : kind === 'sneak' ? 'sneak' : 'stand_tall');

/** The attack as the angle it is, so feuds remember it like any other. */
export function attackAngle(world: World, ev: Pick<ScheduledEvent, 'promotionId' | 'day' | 'night'>, seg: MatchSegment): TalkSegment | undefined {
  const c = attackCast(world, ev, seg);
  if (!c) return undefined;
  return {
    kind: 'angle', id: `${seg.id}_after`, style: 'attack', participants: [...c.by, ...c.on, ...c.save], targets: c.on, ...(c.save.length ? { savers: c.save } : {}),
    minutes: afterMinutes(seg), beats: { open: 'ambush', about: 'match', end: endOf(seg.after!.kind, c), top: 0 },
  };
}

export interface AttackOutlook {
  cast: AttackCast;
  /** Points for the match's rating. */
  bonus: number;
  /** Heat for the feud between the two sides. */
  heat: number;
  /** Chance that somebody gets hurt, 0-1. */
  risk: number;
  minutes: number;
  why: { text: string; good: boolean }[];
}

/** What an attack after a match would do, for a match of this rating. Changes nothing. */
export function attackOutlook(world: World, ev: ScheduledEvent, seg: MatchSegment, rating: number): AttackOutlook | undefined {
  const cast = attackCast(world, ev, seg);
  const angle = attackAngle(world, ev, seg);
  if (!cast || !angle) return undefined;
  const info = ATTACKS[seg.after!.kind];
  const taste = tasteAt(world, ev);
  const fit = endingFit(world, angle, ev.promotionId, nightOf(ev));
  const why = [...fit.why];
  // The crowd only gasps the first time in a night.
  const at = (ev.card ?? []).findIndex((s) => s.id === seg.id);
  const before = (at < 0 ? ev.card ?? [] : ev.card!.slice(0, at)).filter((s) => s.kind === 'match' && s.after && !s.dark).length;
  if (before) why.push({ text: before === 1 ? 'There is already an attack after another match on this show.' : `There are already ${before} attacks after other matches on this show.`, good: false });
  const bloody = seg.after!.kind === 'weapon' ? (taste.violence - 50) / 25 : 0;
  if (bloody <= -0.8) why.push({ text: 'This crowd doesn\'t care for weapons.', good: false });
  const bonus = round1(clamp((taste.story - 50) / 25 + fit.bonus * 0.35 + bloody - before * 1.5, -4, 4));
  const base = cast.betrayal ? BETRAYAL_HEAT : info.heat * (cast.save.length ? 0.85 : 1);
  // A hot match has the crowd ready to boo; after a dead one they're looking for the exit.
  const heat = round1(base * clamp(0.4 + rating / 100, 0.5, 1.4) * fit.heat * REPEATS[Math.min(before, REPEATS.length - 1)] * (seg.dark ? 0.25 : 1));
  const ws = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean);
  const risk = attackRisk(angle, ws(seg.after!.kind === 'brawl' ? [...cast.by, ...cast.on] : cast.by)) + info.risk;
  return { cast, bonus, heat, risk, minutes: afterMinutes(seg), why };
}

/** What an attack adds to the match's rating. */
export const attackRating = (world: World, ev: ScheduledEvent, seg: MatchSegment) => (seg.after ? attackOutlook(world, ev, seg, 50)?.bonus ?? 0 : 0);

/** The attack happens: momentum, injuries, feuds, and a page in the feud's memory. */
export function runAttack(world: World, ev: ScheduledEvent, seg: MatchSegment, rating: number, rng: Rng): { cast: AttackCast; notes: string[] } | undefined {
  const x = attackOutlook(world, ev, seg, rating);
  const angle = attackAngle(world, ev, seg);
  if (!x || !angle) return undefined;
  const info = ATTACKS[seg.after!.kind];
  const ws = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean);
  const { notes } = applyTalkOutcome(world, ev, angle, rating, rng, info.risk);
  // Somebody who stops a betrayal has made an enemy too.
  if (x.cast.betrayal && x.cast.save.length) {
    const known = findFeud(world, x.cast.save, x.cast.by);
    const f = known ?? startFeud(world, ev.promotionId, x.cast.save, x.cast.by);
    if (f.id !== angle.feudId) f.heat = round1(clamp(f.heat + Math.max(0, 4 + (rating - 50) / 5)));
    f.peakHeat = Math.max(f.peakHeat ?? 0, f.heat);
    for (const w of ws(x.cast.save)) w.momentum = round1(clamp(w.momentum + 6 + Math.max(0, (rating - 50) / 10), -100, 100));
    if (!known) notes.push(`A new rivalry: ${sideName(world, x.cast.save)} vs ${sideName(world, x.cast.by)}.`);
  }
  for (const w of ws([...x.cast.by, ...x.cast.on, ...x.cast.save])) w.lastAppearanceDay = world.day;
  for (const w of ws(seg.after!.kind === 'brawl' ? [...x.cast.by, ...x.cast.on] : x.cast.on)) w.condition = clamp(w.condition - info.wear);
  const f = angle.feudId ? world.feuds[angle.feudId] : undefined;
  if (f && f.endedDay === undefined) {
    const was = f.heat;
    f.heat = round1(clamp(f.heat + x.heat));
    f.peakHeat = Math.max(f.peakHeat ?? 0, f.heat);
    const d = Math.round(f.heat - was);
    if (d) notes.push(`The attack after the match: feud heat +${d} (now ${Math.round(f.heat)}).`);
    rememberAngle(world, angle, rating, ev.name);
  }
  return { cast: x.cast, notes };
}

/** What's wrong with an attack booked after a match. */
export function attackIssues(world: World, ev: ScheduledEvent, seg: MatchSegment): string[] {
  const x = seg.after;
  if (!x || seg.sides.length < 2 || seg.sides.some((s) => !s.length)) return [];
  const out: string[] = [];
  const inMatch = seg.sides.flat();
  for (const id of new Set([...(x.from === 'pick' ? x.by ?? [] : []), ...(x.kind === 'brawl' ? [] : x.save ?? [])])) {
    const w = world.wrestlers[id];
    if (!w || inMatch.includes(id)) continue;
    if (w.retired || !worksFor(w, ev.promotionId)) out.push(`${w.name} is not under contract with us, so they won't show up after the match.`);
    else if (isInjured(w, nightOf(ev))) out.push(`${w.name} is hurt and won't show up after the match.`);
  }
  const cast = attackCast(world, ev, seg);
  if (!cast) return [...out, 'The attack after the match needs somebody to do it and somebody to take it.'];
  if (seg.dark) out.push('Only the people in the building will see the attack after a dark match.');
  if (seg.blowoff) {
    const f = seg.feudId ? world.feuds[seg.feudId] : findFeud(world, seg.sides[0], seg.sides.slice(1).flat());
    if (f && [[f.sideA, f.sideB], [f.sideB, f.sideA]].some(([a, b]) => cast.by.some((id) => a.includes(id)) && cast.on.some((id) => b.includes(id)))) {
      out.push('This match ends their feud, and the attack starts it again almost from zero. Let somebody else do it.');
    }
  } else if (cast.by.length && !findFeud(world, cast.by, cast.on) && recentBlowoff(world, cast.by, cast.on)) out.push('Their feud ended recently. A new one starts cold.');
  return out;
}

/**
 * An attack the assistant or a rival promotion would book: a heel in a feud who can't let it go,
 * or a rival with the night off who comes out for somebody. Undefined when it wouldn't work.
 */
export function pickAttack(world: World, ev: ScheduledEvent, seg: MatchSegment, dice: () => number, off: string[]): PostMatchAttack | undefined {
  if (seg.winner === null || seg.dark || seg.blowoff || seg.farewellOf || seg.stakes || seg.tournament || seg.runIn || seg.runIns?.length || seg.sides.length !== 2) return undefined;
  const heel = (ids: string[]) => ids.some((id) => world.wrestlers[id]?.alignment === 'heel');
  const inMatch = seg.sides.flat();
  const live = Object.values(world.feuds).filter((f) => f.promotionId === ev.promotionId && f.endedDay === undefined && f.heat >= 15);
  let who: Pick<PostMatchAttack, 'from' | 'by' | 'on'> | undefined;
  let feud = seg.feudId ? live.find((f) => f.id === seg.feudId) : undefined;
  let bitter = false;
  if (feud) {
    // Other companies settle their feuds on the big shows: an attack there would only open them again.
    if (ev.kind === 'special' && ev.promotionId !== world.playerPromotionId) return undefined;
    const { loser, winner } = attackSides(world, seg);
    bitter = heel(loser) || heel(winner);
    who = { from: !heel(loser) && heel(winner) ? 'winner' : 'loser' };
  } else for (const f of live) {
    const [hit, by] = [[f.sideA, f.sideB], [f.sideB, f.sideA]].find(([a, b]) => a.some((id) => inMatch.includes(id)) && b.every((id) => off.includes(id))) ?? [];
    if (!hit || !by) continue;
    feud = f; bitter = heel(by);
    who = { from: 'pick', by: [...by], on: hit.filter((id) => inMatch.includes(id)) };
    break;
  }
  if (!feud || !who) return undefined;
  const violent = tasteAt(world, ev).violence >= 55;
  const r = dice();
  const kinds: AttackKind[] = !bitter ? (feud.heat >= 40 ? ['brawl'] : ['beatdown']) : r < 0.4 ? ['sneak', 'beatdown'] : r < 0.75 ? ['beatdown', 'sneak'] : violent ? ['weapon', 'beatdown'] : feud.heat >= 40 ? ['brawl', 'beatdown'] : ['beatdown', 'sneak'];
  for (const kind of kinds) {
    const after: PostMatchAttack = { kind, ...who };
    const x = attackOutlook(world, ev, { ...seg, after }, 60);
    if (x && !x.cast.betrayal && !x.why.some((w) => !w.good)) return after;
  }
  return undefined;
}

/** Somebody who left comes out of the plans for after the match. */
export function dropFromAttack(seg: Segment, wid: string): boolean {
  const x = seg.kind === 'match' ? seg.after : undefined;
  if (!x || ![x.by, x.on, x.save].some((l) => l?.includes(wid))) return false;
  for (const k of ['by', 'on', 'save'] as const) if (x[k]) x[k] = x[k]!.filter((id) => id !== wid);
  if (x.from === 'pick' && (!x.by?.length || !x.on?.length)) delete (seg as MatchSegment).after;
  return true;
}

/** The people in an attack who weren't in the match. */
export const outsiders = (seg: MatchSegment, c: AttackCast): string[] => [...c.by, ...c.save].filter((id) => !seg.sides.flat().includes(id));

/** How an attack is told and what fans call it. */
export const attackEnd = (seg: MatchSegment, c: AttackCast): EndBeat => endOf(seg.after!.kind, c);
export const attackLabel = (kind: AttackKind, betrayal = false) => (betrayal ? ENDINGS.betray.label : ATTACKS[kind].label);
