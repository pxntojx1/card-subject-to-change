import { eventsOf, isOpen, nightOf, showsRan } from './eventindex';
import type { Feud, MatchSegment, MatchType, PendingMatch, ScheduledEvent, Segment, TalkSegment, World, Wrestler } from './types';
import { addInbox } from './inbox';
import { Rng, hashString } from './rng';
import { isSurprise } from './talkstyles';
import { bookedBetween, castOf, ensureBeats, isPhysical, rivalsOf, setsUpMatch, topSide, winningSide } from './beats';
import { hypeMatch } from './promote';
import { popularityIn } from './ratings/wrestler';
import { shiftRelation } from './relationships';
import { removeFromTeam, tagTeamOf } from './teams';
import { findFeud, freshFeudHeat } from './booking';
import { rosterForEvent } from './brands';
import { worksFor } from './deals';
import { clamp, newId, round1 } from './util';
import { formatDate } from './calendar';

/**
 * What a segment leaves behind once it has aired: who came out on top, feud heat,
 * momentum, injuries, matches it booked, and a few lines telling what happened.
 * The story text uses its own random stream so it never shifts the simulation.
 */

const names = (world: World, ids: string[]) => {
  const n = ids.map((id) => world.wrestlers[id]?.name ?? 'Someone');
  return n.length <= 1 ? n[0] ?? 'Someone' : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
};
const mom = (w: Wrestler, d: number) => { w.momentum = round1(clamp(w.momentum + d, -100, 100)); };
const tier = (r: number) => (r >= 70 ? 'great' : r >= 48 ? 'good' : 'bad');

type Tier = 'great' | 'good' | 'bad';
const MATCH_LINES: Record<Tier, string[]> = {
  great: ['Near fall after near fall. The crowd was on its feet.', 'An instant classic in the making.', 'They tore the house down.'],
  good: ['A solid back-and-forth contest.', 'Good action from bell to bell.'],
  bad: ['It never got going.', 'Sloppy in places. The crowd stayed quiet.'],
};

/** A line on how a match went (the result itself is shown separately). */
export function matchStory(_world: World, seg: MatchSegment, rating: number): string[] {
  const rng = new Rng(hashString(seg.id + ':story'));
  return [rng.pick(MATCH_LINES[tier(rating)])];
}

/** The match a challenge or contract signing sets up. */
function matchTypeFor(a: number, b: number): MatchType {
  const n = Math.max(a, b);
  return n >= 3 ? 'six_man' : n === 2 ? 'tag' : 'singles';
}

/** Put a match between two sides on an upcoming show of the promotion. */
function bookFeudMatch(world: World, promotionId: string, a: string[], b: string[], opts: { after: number; skip?: string; preferSpecial: boolean; blowoff?: boolean }) {
  const upcoming = [...eventsOf(world, promotionId)]
    .filter((e) => isOpen(e) && e.id !== opts.skip && e.day > opts.after)
    .sort((x, y) => x.day - y.day);
  const target = (opts.preferSpecial ? upcoming.find((e) => e.kind === 'special' && e.day - opts.after <= 42) : undefined) ?? upcoming[0];
  if (!target) return undefined;
  const card = (target.card ??= []);
  const all = [...a, ...b];
  const existing = card.find((s: Segment) => s.kind === 'match' && all.every((id) => s.sides.flat().includes(id))) as MatchSegment | undefined;
  if (existing) {
    if (!opts.blowoff) return undefined;
    existing.blowoff = true;
    return { event: target, seg: existing };
  }
  const feud = findFeud(world, a, b);
  const title = feud?.titleId ? world.titles[feud.titleId] : undefined;
  const m: MatchSegment = {
    kind: 'match', id: newId(world, 's'), matchType: matchTypeFor(a.length, b.length), sides: [[...a], [...b]], minutes: target.kind === 'special' ? 18 : 12,
    winner: 0, finish: 'clean', feudId: feud?.id, ...(opts.blowoff ? { blowoff: true } : {}),
    titleId: title && all.some((id) => title.holderIds.includes(id)) ? title.id : undefined,
  };
  // A blowoff closes the show; anything else goes before the main event.
  if (opts.blowoff) card.push(m); else card.splice(Math.max(0, card.length - 1), 0, m);
  return { event: target, seg: m };
}

/** Days the fans wait for a promised match once it has been put off. */
export const PENDING_GRACE = 21;

const sameSides = (p: PendingMatch, sides: string[][]) => {
  const flat = sides.flat();
  return p.sides.every((s) => s.every((id) => flat.includes(id))) && sides.length >= 2;
};

function addPendingMatch(world: World, promotionId: string, a: string[], b: string[], feudId: string | undefined, big: boolean, answer = false) {
  world.pendingMatches ??= [];
  if (world.pendingMatches.some((p) => sameSides(p, [a, b]))) return;
  world.pendingMatches.push({ id: newId(world, 'pm'), promotionId, sides: [[...a], [...b]], feudId, big, day: world.day, ...(answer ? { answer: true } : {}) });
}

/** The matches waiting for the player's decision right now (not put off). */
export const pendingToDecide = (world: World) => (world.pendingMatches ?? []).filter((p) => p.promotionId === world.playerPromotionId && p.deadline === undefined);

/** Where a pending match would land: the next show, or the next special within six weeks. */
export function pendingTarget(world: World, p: PendingMatch, where: 'show' | 'special') {
  const upcoming = [...eventsOf(world, p.promotionId)]
    .filter((e) => isOpen(e) && e.day > world.day)
    .sort((x, y) => x.day - y.day);
  return where === 'special' ? upcoming.find((e) => e.kind === 'special') : upcoming.find((e) => e.kind !== 'house_show') ?? upcoming[0];
}

/** Put a pending match on a card: the next show, the next special, or one show in particular. */
export function bookPending(world: World, id: string, where: 'show' | 'special' | ScheduledEvent) {
  const p = world.pendingMatches?.find((x) => x.id === id);
  if (!p) return undefined;
  const target = typeof where === 'string' ? pendingTarget(world, p, where) : where;
  if (!target) return undefined;
  const made = bookFeudMatch(world, p.promotionId, p.sides[0], p.sides[1], { after: target.day - 1, preferSpecial: target.kind === 'special' });
  // The promise stands until the match happens: taking it off the card doesn't make the fans forget.
  p.deadline = Math.max(p.deadline ?? 0, target.day);
  delete p.answer;
  return made?.event ?? target;
}

/** Nobody promised anything yet: an open challenge can go unanswered. */
export function declinePending(world: World, id: string) {
  world.pendingMatches = (world.pendingMatches ?? []).filter((p) => p.id !== id || !p.answer);
}

/** Put it off: the fans give you a few weeks, and you get a reminder. */
export function postponePending(world: World, id: string) {
  const p = world.pendingMatches?.find((x) => x.id === id);
  if (!p) return;
  p.deadline = world.day + PENDING_GRACE;
  addInbox(world, {
    category: 'show', title: `Book ${names(world, p.sides[0])} vs ${names(world, p.sides[1])}`,
    body: `The fans were promised ${names(world, p.sides[0])} vs ${names(world, p.sides[1])}. Put it on a card by ${formatDate(world.startDate, p.deadline, false)} or they will stop trusting what your shows promise.`,
  });
}

/** A match ran: any promise it keeps is done. */
export function keepPendingPromise(world: World, sides: string[][]) {
  if (!world.pendingMatches?.length) return;
  world.pendingMatches = world.pendingMatches.filter((p) => !sameSides(p, sides));
}

/** Daily: a put-off match that passed its deadline without being booked costs the fans' trust. */
export function dailyPendingMatches(world: World) {
  if (!world.pendingMatches?.length) return;
  const booked = (p: PendingMatch) => eventsOf(world, p.promotionId).some((e) => isOpen(e)
    && (e.card ?? []).some((s) => s.kind === 'match' && sameSides(p, s.sides)));
  world.pendingMatches = world.pendingMatches.filter((p) => {
    if (!world.promotions[p.promotionId] || p.sides.flat().some((id) => !world.wrestlers[id] || world.wrestlers[id].retired)) return false;
    if (p.deadline === undefined || world.day <= p.deadline) return true;
    if (booked(p)) return true;
    // Nobody blames you for an injury: the promise waits until they're back.
    const hurt = Math.max(0, ...p.sides.flat().map((id) => world.wrestlers[id].injuredUntil ?? 0));
    if (hurt >= world.day) { p.deadline = hurt + 14; return true; }
    // With no show since the promise, there was nowhere to keep it.
    if (!showsRan(world, p.promotionId, PENDING_GRACE).length) { p.deadline = world.day + 7; return true; }
    // Someone who left can't keep it for you.
    if (p.sides.flat().some((id) => !worksFor(world.wrestlers[id], p.promotionId))) return false;
    const promo = world.promotions[p.promotionId];
    for (const r of Object.keys(promo.popularity) as (keyof typeof promo.popularity)[]) promo.popularity[r] = Math.max(0, round1(promo.popularity[r] - (p.big ? 1.5 : 0.8)));
    const feud = p.feudId ? world.feuds[p.feudId] : undefined;
    if (feud && !feud.endedDay) feud.heat = clamp(feud.heat - 12);
    if (p.promotionId === world.playerPromotionId) addInbox(world, {
      category: 'show', title: 'The fans feel cheated',
      body: `${names(world, p.sides[0])} vs ${names(world, p.sides[1])} was promised and never happened. Your promotion lost popularity${feud ? ', and the feud cooled off' : ''}.`,
    });
    return false;
  });
}

/** The blowoff already booked for a feud, if any. */
export function bookedBlowoff(world: World, feud: Feud) {
  for (const e of eventsOf(world, feud.promotionId)) {
    if (!isOpen(e)) continue;
    const seg = e.card?.find((s): s is MatchSegment => s.kind === 'match' && !!s.blowoff
      && (s.feudId === feud.id || (feud.sideA.some((x) => s.sides.flat().includes(x)) && feud.sideB.some((x) => s.sides.flat().includes(x)))));
    if (seg) return { event: e, seg };
  }
  return undefined;
}

/** Book the match that ends a feud: on the next special within six weeks, otherwise the next show. */
export function bookBlowoff(world: World, feud: Feud) {
  return bookedBlowoff(world, feud) ?? bookFeudMatch(world, feud.promotionId, feud.sideA, feud.sideB, { after: world.day - 1, preferSpecial: true, blowoff: true });
}

export interface TalkOutcome {
  notes: string[];
  upperHand?: 0 | 1;
  /** Extra heat from the ending, on top of what the rating earns. */
  heat?: number;
}

/** Can the promise of a match between these two groups go on a card? */
const bookable = (a: string[], b: string[]) => a.length > 0 && b.length > 0 && a.length <= 3 && b.length <= 3;

/** Somebody from the roster who answers an open challenge: near their level, and a good story. */
function answerer(world: World, ev: ScheduledEvent, seg: TalkSegment, rng: Rng): Wrestler | undefined {
  const lead = world.wrestlers[seg.participants[0]];
  if (!lead || seg.participants.length !== 1) return undefined;
  const pop = popularityIn(lead, ev.region);
  const pool = rosterForEvent(world, ev)
    .filter((w) => w.id !== lead.id && w.gender === lead.gender && !w.managerOnly && !findFeud(world, [lead.id], [w.id]) && !tagTeamOf(world, lead.id)?.memberIds.includes(w.id))
    .map((w) => ({ w, s: -Math.abs(popularityIn(w, ev.region) - pop + 6) + (w.alignment !== lead.alignment ? 12 : 0) + w.attrs.charisma / 10 + rng.normal(0, 8) }))
    .sort((x, y) => y.s - x.s);
  return pool[0]?.w;
}

/** Chance that somebody gets hurt when a segment ends in violence. */
export function attackRisk(seg: TalkSegment, attackers: Wrestler[]): number {
  if (!seg.beats || !attackers.length) return 0;
  const base = { stand_tall: 0.04, sneak: 0.1, brawl: 0.06, betray: 0.05, save: 0.03 }[seg.beats.end as string] ?? 0;
  return base + (seg.beats.open === 'ambush' ? 0.03 : 0) + Math.max(0, Math.max(...attackers.map((w) => w.attrs.brawling)) - 60) / 300;
}

/**
 * Apply what a talking segment or angle changes in the world. Runs after the
 * rating and the usual popularity shift.
 */
export function applyTalkOutcome(world: World, ev: ScheduledEvent, seg: TalkSegment, rating: number, rng: Rng, extraRisk = 0): TalkOutcome {
  const beats = ensureBeats(world, seg, ev.promotionId, nightOf(ev));
  const notes: string[] = [];
  const ws = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean);
  const { a, b, savers } = castOf(seg);
  const twoSided = a.length > 0 && b.length > 0;
  const swing = (rating - 50) / 10;
  const up = Math.max(0, swing);
  const top = topSide(seg);
  const [over, under] = top === 1 ? [b, a] : [a, b];
  const friendly = beats.about === 'respect' && !isPhysical(beats);
  // Partners who argue aren't a feud yet: it takes a punch or a challenge.
  const partners = twoSided && !isPhysical(beats) && !setsUpMatch(beats)
    && Object.values(world.teams ?? {}).some((t) => t.disbandedDay === undefined && a.some((id) => t.memberIds.includes(id)) && b.some((id) => t.memberIds.includes(id)));
  const mine = ev.promotionId === world.playerPromotionId;

  // They were on the same side until tonight.
  const allied = beats.end === 'betray' && twoSided
    ? Object.values(world.teams ?? {}).filter((t) => t.disbandedDay === undefined && over.some((id) => t.memberIds.includes(id)) && under.some((id) => t.memberIds.includes(id)))
    : [];

  // A feud for these two sides, unless they parted as friends.
  const feudFor = (x: string[], y: string[]): Feud => {
    const existing = findFeud(world, x, y);
    if (existing) return existing;
    const f: Feud = { id: newId(world, 'f'), promotionId: ev.promotionId, sideA: [...x], sideB: [...y], heat: freshFeudHeat(world, x, y), startDay: world.day };
    world.feuds[f.id] = f;
    notes.push(`A new rivalry: ${names(world, x)} vs ${names(world, y)}.`);
    return f;
  };
  if (twoSided && !friendly && !partners && (!seg.feudId || world.feuds[seg.feudId]?.endedDay !== undefined)) seg.feudId = feudFor(a, b).id;

  // ---------------- who gains from it
  const surprise = ws(a).filter((w) => isSurprise(w, nightOf(ev))).length > 0;
  if (beats.open === 'return') for (const w of ws(a)) mom(w, isSurprise(w, nightOf(ev)) ? 8 + up : swing / 2);
  const holds = (w: Wrestler) => Object.values(world.titles).some((t) => t.holderIds.includes(w.id));
  if (beats.about === 'title') for (const w of ws(seg.participants).filter(holds)) mom(w, 2 + swing / 2);
  switch (beats.end) {
    case 'stand_tall':
      for (const w of ws(over)) mom(w, 4 + up);
      for (const w of ws(under)) mom(w, -2);
      break;
    case 'sneak':
      for (const w of ws(over)) mom(w, 3 + up);
      for (const w of ws(under)) mom(w, 1); // sympathy
      break;
    case 'betray':
      for (const w of ws(over)) mom(w, 3 + up);
      for (const w of ws(under)) mom(w, 3);
      break;
    case 'save':
      for (const w of ws(savers)) mom(w, 6 + up);
      for (const w of ws(over)) mom(w, -2);
      for (const w of ws(under)) mom(w, 1);
      break;
    case 'staredown': case 'brawl': case 'signing':
      for (const w of ws(seg.participants)) mom(w, 1 + up / 2);
      break;
    case 'last_word':
      if (twoSided) {
        for (const w of ws(over)) mom(w, 2 + swing / 2);
        for (const w of ws(under)) mom(w, -1);
      } else if (beats.open !== 'return' || !surprise) for (const w of ws(a)) mom(w, swing / 2);
      break;
    default:
      if (beats.open !== 'return' || !surprise) for (const w of ws(seg.participants)) mom(w, swing / 2);
      if (beats.end === 'challenge' && !twoSided) for (const w of ws(a).filter(holds)) mom(w, 2);
  }

  // ---------------- friends, enemies, partners
  if (twoSided && beats.end === 'betray') {
    for (const t of allied) for (const id of over) removeFromTeam(world, t, id, `${names(world, over)} turned on ${names(world, under)}.`);
    for (const x of over) for (const y of under) shiftRelation(world, x, y, -60);
    for (const t of allied) if (t.disbandedDay !== undefined) notes.push(`${t.name} are finished.`);
  } else if (twoSided && friendly && rating >= 50) {
    for (const x of a) for (const y of b) shiftRelation(world, x, y, 8);
    const f = findFeud(world, a, b);
    if (f) { f.heat = clamp(f.heat - 6); notes.push('The handshake took some of the heat out of the feud.'); }
  }

  // Whoever makes the save has made an enemy too.
  if (beats.end === 'save' && savers.length && over.length) {
    const f = feudFor(savers, over);
    if (f.id !== seg.feudId) f.heat = clamp(f.heat + Math.max(0, 4 + swing * 2));
    f.peakHeat = Math.max(f.peakHeat ?? 0, f.heat);
  }

  // ---------------- somebody can get hurt
  if (twoSided && isPhysical(beats)) {
    const attackers = beats.end === 'brawl' ? ws(seg.participants) : ws(over);
    const victims = beats.end === 'brawl' ? ws(seg.participants) : ws(under);
    if (victims.length && rng.chance(attackRisk(seg, attackers) + extraRisk)) {
      const victim = rng.pick(victims);
      const days = rng.int(7, 28);
      if ((victim.injuredUntil ?? -1) < world.day + days) { victim.injuredUntil = world.day + days; victim.outReason = 'injury'; }
      notes.push(`${victim.name} is injured from the attack and out about ${Math.round(days / 7)} week${days >= 11 ? 's' : ''}.`);
    }
  }

  // ---------------- what it sets up
  if (setsUpMatch(beats) && mine) {
    const already = twoSided && bookedBetween(world, ev.promotionId, a, b, ev.day + 1);
    if (twoSided && !already && bookable(a, b)) {
      addPendingMatch(world, ev.promotionId, a, b, seg.feudId, beats.end === 'signing');
      notes.push(`${names(world, a)} vs ${names(world, b)} is set. You choose where it happens.`);
    } else if (!twoSided && beats.end === 'challenge' && rating >= 45) {
      const x = answerer(world, ev, seg, rng);
      if (x) {
        addPendingMatch(world, ev.promotionId, a, [x.id], undefined, false, true);
        notes.push(`${x.name} wants to answer the open challenge from ${names(world, a)}.`);
      }
    }
  }
  // Selling a booked match works like an announcement, as good as the segment was.
  if (beats.about === 'hype' && rating >= 45) {
    const rivals = rivalsOf(world, seg);
    const next = bookedBetween(world, ev.promotionId, a, rivals, ev.day + 1, seg.id);
    if (next) {
      hypeMatch(world, ev, next.ev, next.seg, rating);
      notes.push(`It sold tickets for ${next.ev.name}.`);
    }
  }

  return { notes, upperHand: winningSide(seg) };
}
