import type { Feud, MatchSegment, MatchType, ScheduledEvent, Segment, TalkSegment, World, Wrestler } from './types';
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
  if (twoSided && upperHand !== undefined && style !== 'attack') {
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

function bookFollowUp(world: World, ev: ScheduledEvent, seg: TalkSegment, preferSpecial: boolean): string | undefined {
  if (ev.promotionId !== world.playerPromotionId) return undefined;
  const [a, b] = talkSides(seg);
  if (!a.length || !b.length) return undefined;
  const made = bookFeudMatch(world, ev.promotionId, a, b, { after: ev.day, skip: ev.id, preferSpecial });
  if (!made) return undefined;
  return `Match made: ${names(world, a)} vs ${names(world, b)} at ${made.event.name}, ${formatDate(world.startDate, made.event.day, false)}.`;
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
  if (twoSided) {
    if (style === 'attack') upperHand = 0;
    else {
      const skill = (ids: string[]) => mean(ws(ids).map((w) => info.skill(w.attrs)));
      // A signing usually breaks down into a brawl: then fists decide it.
      const brawl = style === 'signing' && rng.chance(0.6);
      const score = (ids: string[]) => (brawl ? mean(ws(ids).map((w) => w.attrs.brawling)) : skill(ids)) + rng.normal(0, 8);
      upperHand = score(a) >= score(b) ? 0 : 1;
      if (brawl) notes.push('It broke down into a brawl.');
    }
    const [win, lose] = upperHand === 0 ? [a, b] : [b, a];
    for (const w of ws(win)) mom(w, 4 + Math.max(0, swing));
    for (const w of ws(lose)) mom(w, -2);
  } else if (style === 'celebration') {
    const champs = ws(seg.participants).filter((w) => Object.values(world.titles).some((t) => t.holderIds.includes(w.id)));
    for (const w of champs) mom(w, 4 + swing);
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

  if (style === 'challenge' || style === 'signing') {
    const made = bookFollowUp(world, ev, seg, style === 'signing');
    if (made) notes.push(made);
  }

  return { notes, upperHand, story: talkStory(world, seg, rating, upperHand) };
}
