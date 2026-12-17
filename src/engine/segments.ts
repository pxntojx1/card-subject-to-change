import type { Feud, MatchSegment, MatchType, PendingMatch, ScheduledEvent, Segment, TalkSegment, World, Wrestler } from './types';
import { addInbox } from './inbox';
import { Rng, hashString } from './rng';
import { TALK_STYLES, isSurprise, styleOf, talkSides } from './talkstyles';
import { findFeud, freshFeudHeat } from './booking';
import { clamp, mean, newId, round1 } from './util';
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
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

type Tier = 'great' | 'good' | 'bad';
const LINES: Record<string, Record<Tier, string[]>> = {
  promo: {
    great: ['{a} had the crowd hanging on every word.', 'You could hear a pin drop, then the place exploded for {a}.'],
    good: ['{a} said what needed saying and got a solid reaction.', '{a} made their point. The crowd was with them.'],
    bad: ['{a} lost the crowd halfway through.', 'Fans went for drinks while {a} talked.'],
  },
  interview: {
    great: ['A quick backstage word from {a}, and it is already a clip everyone is sharing.'],
    good: ['{a} gave a short, sharp interview backstage.'],
    bad: ['{a} stumbled through a backstage interview.'],
  },
  angle: {
    great: ['A tense scene with {a}. It felt real.', '{a} sold every second of it.'],
    good: ['{a} played their part and moved the story along.'],
    bad: ['The scene with {a} looked rehearsed. Nobody bought it.'],
  },
  celebration: {
    great: ['Confetti, music, and {a} soaking it all in.', '{a} held the gold high and the arena roared.'],
    good: ['{a} showed off the title to a warm reaction.'],
    bad: ['{a} celebrated. The crowd mostly watched.'],
  },
  debut: {
    great: ['The lights went out, the music hit, and the building lost it: {a}!', 'Nobody saw {a} coming. The roof nearly came off.'],
    good: ['{a} made their entrance to a big reaction.'],
    bad: ['{a} came out to polite applause. Many did not know who it was.'],
  },
  faceoff: {
    great: ['{a} and {b} went nose to nose. Security had to step in.', 'Every line landed. {a} and {b} have the crowd split down the middle.'],
    good: ['{a} and {b} traded words in the ring.'],
    bad: ['{a} and {b} stood in the ring and talked past each other.'],
  },
  challenge: {
    great: ['{a} called out {b}, and {b} did not back down.', '{a} laid down the challenge. {b} answered right away.'],
    good: ['{a} challenged {b} to a match.'],
    bad: ['{a} challenged {b}. It did not feel like a big deal.'],
  },
  attack: {
    great: ['{a} came out of nowhere and laid out {b}.', '{b} never saw it coming. {a} left them in a heap.'],
    good: ['{a} jumped {b} from behind.'],
    bad: ['{a} attacked {b}. It looked slow and staged.'],
  },
  signing: {
    great: ['The table did not survive. {a} and {b} signed, then all hell broke loose.', 'Pens down, fists up: {a} and {b} had to be pulled apart.'],
    good: ['{a} and {b} signed the contract and stared each other down.'],
    bad: ['{a} and {b} signed some papers. That was it.'],
  },
};

Object.assign(LINES, {
  video: {
    great: ['A slick video package on {a}. The crowd was buzzing when it ended.'],
    good: ['A short video put {a} over as someone to watch.'],
    bad: ['A video on {a} aired. Nobody looked up from their phones.'],
  },
  open_challenge: {
    great: ['{a} told anyone in the back to come and try. The place came unglued.'],
    good: ['{a} laid down an open challenge.'],
    bad: ['{a} issued an open challenge. The crowd shrugged.'],
  },
  brawl: {
    great: ['{a} and {b} tore into each other. It took the whole locker room to pull them apart.', 'Fists flying, security everywhere: {a} and {b} could not be kept apart.'],
    good: ['{a} and {b} brawled until security separated them.'],
    bad: ['{a} and {b} scuffled. It looked staged.'],
  },
  save: {
    great: ['{b} had the numbers, until {a} hit the ring. The crowd went wild.'],
    good: ['{a} ran out and drove {b} off.'],
    bad: ['{a} came out to help. Nobody quite knew why.'],
  },
  betrayal: {
    great: ['{a} turned on {b}. The arena fell silent, then exploded.', 'Nobody saw it coming: {a} stabbed {b} in the back.'],
    good: ['{a} turned on {b} without warning.'],
    bad: ['{a} attacked {b}. The crowd did not seem to care.'],
  },
} satisfies Record<string, Record<Tier, string[]>>);

const UPPER = [
  '{w} came out on top. {l} was left looking up.',
  '{w} got the last word. {l} will want revenge.',
  'Round one goes to {w}.',
];

/** Lines that tell what happened in a talking segment or angle. */
export function talkStory(world: World, seg: TalkSegment, rating: number, upperHand?: 0 | 1): string[] {
  const rng = new Rng(hashString(seg.id + ':story'));
  const style = styleOf(seg);
  const [a, b] = talkSides(seg);
  const twoSided = Boolean(TALK_STYLES[style].twoSided) && a.length > 0 && b.length > 0;
  const v = { a: names(world, twoSided ? a : seg.participants), b: names(world, b) };
  const lines = [fill(rng.pick(LINES[style]?.[tier(rating)] ?? LINES.promo[tier(rating)]), v)];
  if (twoSided && upperHand !== undefined && style !== 'attack' && style !== 'save' && style !== 'betrayal') {
    const [w, l] = upperHand === 0 ? [a, b] : [b, a];
    lines.push(fill(rng.pick(UPPER), { w: names(world, w), l: names(world, l) }));
  }
  return lines;
}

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
  const upcoming = Object.values(world.events)
    .filter((e) => e.promotionId === promotionId && !e.result && e.id !== opts.skip && e.day > opts.after)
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

function addPendingMatch(world: World, promotionId: string, a: string[], b: string[], feudId: string | undefined, big: boolean) {
  world.pendingMatches ??= [];
  if (world.pendingMatches.some((p) => sameSides(p, [a, b]))) return;
  world.pendingMatches.push({ id: newId(world, 'pm'), promotionId, sides: [[...a], [...b]], feudId, big, day: world.day });
}

/** The matches waiting for the player's decision right now (not put off). */
export const pendingToDecide = (world: World) => (world.pendingMatches ?? []).filter((p) => p.promotionId === world.playerPromotionId && p.deadline === undefined);

/** Where a pending match would land: the next show, or the next special within six weeks. */
export function pendingTarget(world: World, p: PendingMatch, where: 'show' | 'special') {
  const upcoming = Object.values(world.events)
    .filter((e) => e.promotionId === p.promotionId && !e.result && e.day > world.day)
    .sort((x, y) => x.day - y.day);
  return where === 'special' ? upcoming.find((e) => e.kind === 'special') : upcoming.find((e) => e.kind !== 'house_show') ?? upcoming[0];
}

/** Put a pending match on a card. */
export function bookPending(world: World, id: string, where: 'show' | 'special') {
  const p = world.pendingMatches?.find((x) => x.id === id);
  if (!p) return undefined;
  const target = pendingTarget(world, p, where);
  if (!target) return undefined;
  const made = bookFeudMatch(world, p.promotionId, p.sides[0], p.sides[1], { after: target.day - 1, preferSpecial: where === 'special' });
  world.pendingMatches = world.pendingMatches!.filter((x) => x.id !== id);
  return made?.event ?? target;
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
  const booked = (p: PendingMatch) => Object.values(world.events).some((e) => !e.result && e.promotionId === p.promotionId
    && (e.card ?? []).some((s) => s.kind === 'match' && sameSides(p, s.sides)));
  world.pendingMatches = world.pendingMatches.filter((p) => {
    if (!world.promotions[p.promotionId] || p.sides.flat().some((id) => !world.wrestlers[id] || world.wrestlers[id].retired)) return false;
    if (p.deadline === undefined || world.day <= p.deadline) return true;
    if (booked(p)) return false;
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
  for (const e of Object.values(world.events)) {
    if (e.result || e.promotionId !== feud.promotionId) continue;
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
  story: string[];
  upperHand?: 0 | 1;
}

/**
 * Apply what a talking segment or angle changes in the world. Runs after the
 * rating and the usual popularity shift.
 */
export function applyTalkOutcome(world: World, ev: ScheduledEvent, seg: TalkSegment, rating: number, rng: Rng): TalkOutcome {
  const style = styleOf(seg);
  const info = TALK_STYLES[style];
  const notes: string[] = [];
  const ws = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean);
  const [a, b] = talkSides(seg);
  const twoSided = Boolean(info.twoSided) && a.length > 0 && b.length > 0;
  const swing = (rating - 50) / 10;

  // Two-sided segments start a rivalry if there isn't one.
  if (twoSided && !seg.feudId) {
    const existing = findFeud(world, a, b);
    if (existing) seg.feudId = existing.id;
    else {
      const f = { id: newId(world, 'f'), promotionId: ev.promotionId, sideA: [...a], sideB: [...b], heat: freshFeudHeat(world, a, b), startDay: world.day };
      world.feuds[f.id] = f;
      seg.feudId = f.id;
      notes.push(`A new rivalry: ${names(world, a)} vs ${names(world, b)}.`);
    }
  }

  let upperHand: 0 | 1 | undefined;
  if (twoSided && style === 'brawl') {
    // Nobody wins a pull-apart brawl: both look tough, the fans want more.
    for (const w of ws(seg.participants)) mom(w, 1 + Math.max(0, swing) / 2);
  } else if (twoSided && style === 'betrayal') {
    upperHand = 0;
    for (const w of ws(a)) mom(w, 3 + Math.max(0, swing));
    for (const w of ws(b)) mom(w, 3); // sympathy
  } else if (twoSided) {
    if (style === 'attack' || style === 'save') upperHand = 0;
    else {
      const skill = (ids: string[]) => mean(ws(ids).map((w) => info.skill(w.attrs)));
      // A signing usually breaks down into a brawl: then fists decide it.
      const brawl = style === 'signing' && rng.chance(0.6);
      const score = (ids: string[]) => (brawl ? mean(ws(ids).map((w) => w.attrs.brawling)) : skill(ids)) + rng.normal(0, 8);
      upperHand = score(a) >= score(b) ? 0 : 1;
      if (brawl) notes.push('It broke down into a brawl.');
    }
    const [win, lose] = upperHand === 0 ? [a, b] : [b, a];
    for (const w of ws(win)) mom(w, (style === 'save' ? 6 : 4) + Math.max(0, swing));
    for (const w of ws(lose)) mom(w, -2);
  } else if (style === 'celebration') {
    const champs = ws(seg.participants).filter((w) => Object.values(world.titles).some((t) => t.holderIds.includes(w.id)));
    for (const w of champs) mom(w, 4 + swing);
  } else if (style === 'open_challenge') {
    const champ = ws(seg.participants).some((w) => Object.values(world.titles).some((t) => t.holderIds.includes(w.id)));
    for (const w of ws(seg.participants)) mom(w, (champ ? 3 : 1) + swing / 2);
  } else if (style === 'debut') {
    for (const w of ws(seg.participants)) mom(w, isSurprise(w, ev.day) ? 8 + Math.max(0, swing) : swing / 2);
  } else {
    for (const w of ws(seg.participants)) mom(w, swing / 2);
  }

  // A sneak attack can put the victim on the shelf.
  if (style === 'attack' && twoSided) {
    const fury = Math.max(...ws(a).map((w) => w.attrs.brawling));
    if (rng.chance(0.1 + Math.max(0, fury - 60) / 300)) {
      const victim = rng.pick(ws(b));
      const days = rng.int(7, 28);
      if ((victim.injuredUntil ?? -1) < world.day + days) { victim.injuredUntil = world.day + days; victim.outReason = 'injury'; }
      notes.push(`${victim.name} is injured from the attack and out about ${Math.round(days / 7)} week${days >= 11 ? 's' : ''}.`);
    }
  }

  if ((style === 'challenge' || style === 'signing') && twoSided && ev.promotionId === world.playerPromotionId) {
    addPendingMatch(world, ev.promotionId, a, b, seg.feudId, style === 'signing');
    notes.push(`${names(world, a)} vs ${names(world, b)} is set. You choose where it happens.`);
  }

  return { notes, upperHand, story: talkStory(world, seg, rating, upperHand) };
}
