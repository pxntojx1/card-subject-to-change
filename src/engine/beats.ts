// Segments told in three beats.
//
// Every talking segment or angle is built from how it starts, what it's about and how it
// ends. Each beat leans on different skills, and each fits some situations better than
// others: a title promo needs a title, "their last match" needs a last match, a contract
// signing for two people who barely know each other falls flat. The ending decides what
// stays behind (who came out on top, how hot the feud gets, who might get hurt), and a feud
// remembers how its last segments went: repeat an ending and the crowd has seen it before,
// raise the stakes and it feels like a story.

import { findFeud } from './booking';
import { eventsBetween, isOpen, nightOf } from './eventindex';
import { matchupKey } from './matchups';
import { relation } from './relationships';
import { sideName } from './teams';
import { BEAT_LINES, type LineTier } from './beatlines';
import { Rng, hashString } from './rng';
import type {
  AboutBeat, Attributes, EndBeat, Feud, FeudAngle, MatchSegment, OpenBeat, ScheduledEvent, SegmentBeats, TalkSegment, TalkStyle, World, Wrestler,
} from './types';
import { clamp, mean, round1 } from './util';
import { ageOf } from './people';
import { moraleEffect, popularityIn, starPowerRating } from './ratings/wrestler';
import { SURPRISE_DAYS, TALK_STYLES, isSurprise, talkHeatDelta } from './talkstyles';

type Skill = Partial<Record<keyof Attributes, number>>;

interface BeatInfo {
  label: string;
  blurb: string;
  /** Skills this beat leans on; the weights add up to 1. */
  skill: Skill;
  /** Multiplies the heat a feud gets from the segment. */
  heat: number;
  /** Minutes it adds: at least, at most. */
  minutes: [number, number];
  /** Needs somebody on the other side. */
  two?: boolean;
}

export const OPENINGS: Record<OpenBeat, BeatInfo> = {
  alone: { label: 'Alone in the ring', blurb: 'The music hits, they take the mic, and it is all on them.', skill: { mic: 0.45, charisma: 0.45, starQuality: 0.1 }, heat: 1, minutes: [1, 2] },
  interrupted: { label: 'Interrupted', blurb: 'One is talking when the other\'s music hits.', skill: { charisma: 0.5, mic: 0.3, acting: 0.2 }, heat: 1.1, minutes: [1, 3], two: true },
  face: { label: 'Face to face', blurb: 'Both are already in the ring, a mic each.', skill: { mic: 0.35, charisma: 0.35, acting: 0.3 }, heat: 1.1, minutes: [1, 3], two: true },
  ambush: { label: 'Ambush', blurb: 'No talking. One side jumps the other.', skill: { brawling: 0.5, acting: 0.3, charisma: 0.2 }, heat: 1.2, minutes: [0, 1], two: true },
  backstage: { label: 'Backstage', blurb: 'A camera catches them away from the ring. Kind to weak talkers.', skill: { acting: 0.55, charisma: 0.25, mic: 0.2 }, heat: 0.85, minutes: [0, 1] },
  video: { label: 'Video package', blurb: 'Pre-taped and edited. It never flops badly and never steals the show.', skill: { charisma: 0.45, starQuality: 0.35, acting: 0.2 }, heat: 0.8, minutes: [0, 1] },
  return: { label: 'Debut or return', blurb: 'The lights go out. Somebody the crowd did not expect walks through the curtain.', skill: { starQuality: 0.5, charisma: 0.4, acting: 0.1 }, heat: 1, minutes: [1, 2] },
};

export const SUBJECTS: Record<AboutBeat, BeatInfo> = {
  self: { label: 'Themselves', blurb: 'Who they are and why you should care.', skill: { mic: 0.45, charisma: 0.35, acting: 0.2 }, heat: 0.8, minutes: [1, 2] },
  title: { label: 'The title', blurb: 'Who deserves the gold.', skill: { mic: 0.4, charisma: 0.35, starQuality: 0.25 }, heat: 1.1, minutes: [1, 2] },
  match: { label: 'Their last match', blurb: 'What happened between them, and what is still not settled.', skill: { mic: 0.55, acting: 0.45 }, heat: 1.2, minutes: [1, 2] },
  personal: { label: 'Something personal', blurb: 'Family, old friendships, things you can\'t take back. It needs history.', skill: { acting: 0.5, mic: 0.5 }, heat: 1.3, minutes: [1, 3] },
  mock: { label: 'Mockery', blurb: 'Laughing at the other side. A heel\'s favourite game.', skill: { charisma: 0.6, mic: 0.4 }, heat: 1.1, minutes: [1, 2] },
  respect: { label: 'Respect', blurb: 'Kind words and a handshake. Good for reputations, bad for bad blood.', skill: { mic: 0.45, acting: 0.35, charisma: 0.2 }, heat: 0.4, minutes: [1, 2] },
  hype: { label: 'The match ahead', blurb: 'Selling a match that is already booked. It works like free advertising.', skill: { mic: 0.5, charisma: 0.5 }, heat: 0.9, minutes: [1, 2] },
};

interface EndInfo extends BeatInfo {
  /** How far things went, 1 to 5: feuds should climb. */
  level: number;
  /** Someone comes out on top. */
  winner?: boolean;
  effect: string;
}

export const ENDINGS: Record<EndBeat, EndInfo> = {
  last_word: { label: 'The last word', blurb: 'One line, mic down, music.', skill: { mic: 0.55, charisma: 0.45 }, heat: 1, minutes: [0, 1], level: 1, winner: true, effect: 'A little momentum for whoever gets it.' },
  walk_off: { label: 'Walks away', blurb: 'They leave the other side standing there. Unfinished business.', skill: { acting: 0.6, charisma: 0.4 }, heat: 0.8, minutes: [0, 1], level: 1, two: true, effect: 'Little heat now, but the feud\'s next segment hits harder.' },
  staredown: { label: 'Staredown', blurb: 'Nose to nose. Nobody blinks.', skill: { starQuality: 0.5, acting: 0.5 }, heat: 1.3, minutes: [0, 1], level: 2, two: true, effect: 'Heat without giving anything away. Nobody comes out on top.' },
  challenge: { label: 'A challenge', blurb: 'A match gets laid down and accepted.', skill: { mic: 0.5, charisma: 0.5 }, heat: 1.2, minutes: [0, 1], level: 2, effect: 'Sets up the match: you choose where it happens.' },
  signing: { label: 'Contract signing', blurb: 'A table, two pens, and it rarely ends calmly.', skill: { acting: 0.45, mic: 0.35, charisma: 0.2 }, heat: 1.6, minutes: [2, 4], level: 3, two: true, effect: 'Sets up a big match: you choose where it happens.' },
  stand_tall: { label: 'Someone stands tall', blurb: 'It gets physical and one side is left lying.', skill: { brawling: 0.5, acting: 0.3, starQuality: 0.2 }, heat: 1.7, minutes: [0, 1], level: 3, two: true, winner: true, effect: 'Momentum for the winner, less for the loser. Small injury risk.' },
  save: { label: 'The save', blurb: 'One side is getting beaten down until help arrives.', skill: { charisma: 0.4, acting: 0.3, brawling: 0.3 }, heat: 1.4, minutes: [0, 2], level: 3, two: true, winner: true, effect: 'A big pop for whoever runs in, and a feud with the side they run off.' },
  sneak: { label: 'Sneak attack', blurb: 'A cheap shot from behind when it looked over.', skill: { acting: 0.6, brawling: 0.4 }, heat: 2, minutes: [0, 1], level: 4, two: true, winner: true, effect: 'Huge heat. The victim gets sympathy, and can get hurt.' },
  brawl: { label: 'Pull-apart brawl', blurb: 'Fists fly until security and half the locker room pull them apart.', skill: { brawling: 0.6, acting: 0.4 }, heat: 1.9, minutes: [0, 2], level: 4, two: true, effect: 'Huge heat and nobody comes out on top. Either side can get hurt.' },
  betray: { label: 'Betrayal', blurb: 'They were on the same side. Not any more.', skill: { acting: 0.7, charisma: 0.3 }, heat: 2.3, minutes: [0, 2], level: 5, two: true, winner: true, effect: 'The hottest start a feud can get, if they really were partners or friends.' },
};

export const OPEN_ORDER: OpenBeat[] = ['alone', 'interrupted', 'face', 'backstage', 'ambush', 'return', 'video'];
export const ABOUT_ORDER: AboutBeat[] = ['self', 'title', 'match', 'personal', 'mock', 'respect', 'hype'];
export const END_ORDER: EndBeat[] = ['last_word', 'staredown', 'walk_off', 'challenge', 'signing', 'stand_tall', 'brawl', 'sneak', 'save', 'betray'];

const PHYSICAL = new Set<EndBeat>(['stand_tall', 'brawl', 'sneak', 'betray', 'save']);
export const isPhysical = (b: SegmentBeats) => b.open === 'ambush' || PHYSICAL.has(b.end);
export const needsRival = (b: SegmentBeats) => Boolean(OPENINGS[b.open].two || ENDINGS[b.end].two);
export const setsUpMatch = (b: SegmentBeats) => b.end === 'challenge' || b.end === 'signing';

// ------------------------------------------------------------------ who is in it

/** The lead side, the other side, and whoever makes the save. */
export function castOf(seg: TalkSegment): { a: string[]; b: string[]; savers: string[] } {
  const savers = seg.beats?.end === 'save' ? (seg.savers ?? []).filter((id) => seg.participants.includes(id)) : [];
  const b = (seg.targets ?? []).filter((id) => seg.participants.includes(id) && !savers.includes(id));
  return { a: seg.participants.filter((id) => !b.includes(id) && !savers.includes(id)), b, savers };
}

/**
 * Who has the upper hand at the end: 0 = the lead side, 1 = the other. Undefined when nobody
 * does. In "the save" it's whoever was doing the beating until help arrived.
 */
export function topSide(seg: TalkSegment): 0 | 1 | undefined {
  const b = seg.beats;
  if (!b || !ENDINGS[b.end].winner) return undefined;
  return castOf(seg).b.length ? b.top ?? 0 : 0;
}

/** The side that leaves as the winner: nobody does when a save ends it. */
export const winningSide = (seg: TalkSegment) => (seg.beats?.end === 'save' || !castOf(seg).b.length ? undefined : topSide(seg));

/** The feud a segment belongs to: the chosen one, or the one these people already have. */
export function feudOfTalk(world: World, seg: TalkSegment): Feud | undefined {
  const f = seg.feudId ? world.feuds[seg.feudId] : undefined;
  if (f && !f.endedDay) return f;
  const { a, b } = castOf(seg);
  return a.length && b.length ? findFeud(world, a, b) : undefined;
}

/** The people the lead side has a problem with, in the building or not. */
export function rivalsOf(world: World, seg: TalkSegment): string[] {
  const { a, b } = castOf(seg);
  if (b.length) return b;
  const f = feudOfTalk(world, seg);
  if (!f) return [];
  return a.some((id) => f.sideA.includes(id)) ? f.sideB : a.some((id) => f.sideB.includes(id)) ? f.sideA : [];
}

// ------------------------------------------------------------------ what fits

export interface Fit { bonus: number; why?: string }
export interface BeatOption<K extends string> { id: K; fit: Fit; blocked?: string }

interface Facts {
  a: Wrestler[]; b: Wrestler[]; savers: Wrestler[]; rivals: Wrestler[];
  lead?: Wrestler;
  feud?: Feud; heat: number;
  day: number;
  /** Their last meeting in the ring: days ago, and whether it settled anything. */
  last?: { days: number };
  /** A match between them that is already on a card. */
  booked?: { ev: ScheduledEvent; seg: MatchSegment };
  champion: boolean; contender: boolean;
  allies: boolean; hateful: boolean;
  angles: FeudAngle[];
}

const has = (xs: string[], w: Wrestler[]) => w.some((x) => xs.includes(x.id));
const best = (ws: Wrestler[], f: (w: Wrestler) => number) => (ws.length ? Math.max(...ws.map(f)) : 0);
const promoSkill = (a: Attributes) => 0.45 * a.mic + 0.35 * a.charisma + 0.2 * a.acting;

/** A booked match between two groups on a show that hasn't run, from this day on. */
export function bookedBetween(world: World, promotionId: string, a: string[], b: string[], day: number, skipSeg?: string) {
  if (!a.length) return undefined;
  for (const ev of eventsBetween(world, day, day + 42)) {
    if (ev.promotionId !== promotionId || !isOpen(ev)) continue;
    const seg = ev.card?.find((s): s is MatchSegment => s.kind === 'match' && s.id !== skipSeg
      && s.sides.some((x) => x.some((id) => a.includes(id)))
      && (!b.length || s.sides.some((x) => x.some((id) => b.includes(id)) && !x.some((id) => a.includes(id)))));
    if (seg) return { ev, seg };
  }
  return undefined;
}

function factsOf(world: World, seg: TalkSegment, promotionId: string, day: number): Facts {
  const c = castOf(seg);
  const ws = (ids: string[]) => ids.map((id) => world.wrestlers[id]).filter(Boolean);
  const a = ws(c.a); const b = ws(c.b); const savers = ws(c.savers);
  const rivalIds = rivalsOf(world, seg);
  const rivals = ws(rivalIds);
  const feud = feudOfTalk(world, seg);
  const titles = Object.values(world.titles).filter((t) => !t.retired);
  const holds = (w: Wrestler) => titles.some((t) => t.holderIds.includes(w.id));
  let last: Facts['last'];
  if (a.length && rivals.length) {
    const key = matchupKey([c.a, rivalIds]);
    const d = world.recentMatchups?.[key] ?? (feud?.lastMatchDay);
    if (d !== undefined && day - d <= 28 && day - d >= 0) last = { days: day - d };
  }
  const pairs = a.flatMap((x) => b.map((y) => [x, y] as const));
  return {
    a, b, savers, rivals, day, feud, heat: feud?.heat ?? 0,
    lead: [...a].sort((x, y) => promoSkill(y.attrs) - promoSkill(x.attrs))[0],
    last, booked: rivals.length || a.length ? bookedBetween(world, promotionId, c.a, rivalIds, day, seg.id) : undefined,
    champion: [...a, ...b].some(holds),
    contender: Boolean(feud?.titleId && titles.some((t) => t.id === feud.titleId)) || (a.some(holds) && rivals.length > 0) || (rivals.some(holds) && a.length > 0),
    allies: pairs.length > 0 && (Object.values(world.teams ?? {}).some((t) => has(t.memberIds, a) && has(t.memberIds, b)) || pairs.some(([x, y]) => relation(world, x.id, y.id) >= 35)),
    hateful: pairs.some(([x, y]) => relation(world, x.id, y.id) <= -35)
      || Object.values(world.teams ?? {}).some((t) => t.disbandedDay !== undefined && has(t.memberIds, a) && has(t.memberIds, rivals)),
    angles: feud?.angles ?? [],
  };
}

function openFit(id: OpenBeat, x: Facts): Fit {
  const mic = x.lead ? promoSkill(x.lead.attrs) : 60;
  switch (id) {
    case 'alone':
      return mic >= 75 ? { bonus: 2, why: 'Good enough to carry a crowd alone.' } : mic < 45 ? { bonus: -4, why: 'A weak talker left alone out there.' } : { bonus: 0 };
    case 'interrupted': {
      const pop = (ws: Wrestler[]) => best(ws, (w) => popularityIn(w));
      return pop(x.b) > pop(x.a) + 5 ? { bonus: 3, why: 'The bigger name does the interrupting. The crowd wakes up.' } : { bonus: 1.5 };
    }
    case 'face':
      return x.heat >= 35 ? { bonus: 3, why: 'The crowd has waited to see them share a ring.' } : x.heat < 15 && x.b.length ? { bonus: -1, why: 'They have no history yet.' } : { bonus: 1 };
    case 'ambush': {
      const l = x.angles[x.angles.length - 1];
      return l && x.day - l.day <= 14 && l.open === 'ambush' ? { bonus: -4, why: 'Another ambush so soon. The crowd saw it coming.' } : { bonus: 2 };
    }
    case 'backstage':
      return mic < 50 ? { bonus: 2, why: 'Away from the crowd, a weak talker looks fine.' } : mic >= 72 ? { bonus: -3, why: 'A talker this good should be in front of the crowd.' } : { bonus: -1 };
    case 'video':
      return { bonus: -1 };
    case 'return': {
      const n = x.a.filter((w) => isSurprise(w, x.day)).length;
      return n ? { bonus: clamp(9 + 3 * n, 0, 18), why: 'The crowd won\'t see it coming.' } : { bonus: -12, why: `They were on TV in the last ${SURPRISE_DAYS} days. No surprise at all.` };
    }
  }
}

function aboutFit(id: AboutBeat, x: Facts, b?: SegmentBeats): Fit {
  const heels = x.a.filter((w) => w.alignment === 'heel').length;
  const heel = heels > x.a.length / 2;
  switch (id) {
    case 'self':
      return x.heat >= 45 ? { bonus: -2, why: 'With a feud this hot, the crowd wants to hear about the rival.' } : { bonus: 0 };
    case 'title':
      return x.contender && x.champion ? { bonus: 4, why: 'Champion and challenger. This is what it\'s all for.' }
        : x.champion || x.contender ? { bonus: 3, why: 'There is gold in the room.' }
          : { bonus: -9, why: 'Nobody here is near a title.' };
    case 'match':
      return x.last ? { bonus: x.last.days <= 10 ? 4 : 2.5, why: x.last.days <= 1 ? 'The match is still fresh in everybody\'s mind.' : `They wrestled ${x.last.days} days ago. It still stings.` }
        : { bonus: -7, why: 'They haven\'t wrestled in the last four weeks. Which match?' };
    case 'personal':
      return x.hateful ? { bonus: 5, why: 'They have real history. Every word lands.' }
        : x.allies ? { bonus: 3, why: 'They know each other too well.' }
        : x.heat >= 45 ? { bonus: 4, why: 'The feud is hot enough for it to feel real.' }
          : x.heat >= 25 ? { bonus: 1 }
            : { bonus: -5, why: 'They have no history. It comes out of nowhere.' };
    case 'mock':
      return !x.rivals.length ? { bonus: -4, why: 'There is nobody to laugh at.' }
        : best(x.a, (w) => w.attrs.charisma) < 45 ? { bonus: -4, why: 'It takes charisma to be funny.' }
          : heel ? { bonus: 3, why: 'The crowd loves to hate a heel who laughs at them.' } : { bonus: 0 };
    case 'respect':
      // Kind words that end in violence: the oldest trap in the book, and it still works.
      if (b && ['sneak', 'betray', 'stand_tall'].includes(b.end) && x.b.length) return { bonus: 4, why: 'The kind words were a trap.' };
      return x.heat >= 50 ? { bonus: -5, why: 'They hate each other. Nobody buys it.' }
        : heel ? { bonus: -4, why: 'A heel being nice? The crowd waits for the punch.' }
          : x.a.concat(x.b).some((w) => ageOf(w, x.day) >= 38) ? { bonus: 3.5, why: 'A veteran\'s respect means something.' } : { bonus: 1 };
    case 'hype':
      return x.booked ? { bonus: 3, why: `Sells their match at ${x.booked.ev.name}.` } : { bonus: -7, why: 'They have no match booked. There is nothing to sell.' };
  }
}

function endFit(id: EndBeat, x: Facts, b: SegmentBeats): Fit {
  const top = b.top === 1 ? x.b : x.a;
  const under = b.top === 1 ? x.a : x.b;
  const heel = top.some((w) => w.alignment === 'heel');
  const pop = (ws: Wrestler[]) => best(ws, (w) => popularityIn(w));
  switch (id) {
    case 'last_word': return { bonus: 0 };
    case 'walk_off': return { bonus: 0 };
    case 'staredown':
      return x.heat >= 40 ? { bonus: 3, why: 'Two people this heated, inches apart. The place holds its breath.' } : { bonus: 0.5 };
    case 'challenge':
      return x.rivals.length && x.booked ? { bonus: -4, why: `They already have a match booked at ${x.booked.ev.name}.` }
        : !x.b.length ? (x.champion ? { bonus: 4, why: 'An open challenge with a title on the line.' } : { bonus: -1, why: 'An open challenge means more with a title.' })
          : { bonus: 1 };
    case 'signing':
      return x.booked && x.rivals.length ? { bonus: 1 } : x.heat >= 35 ? { bonus: 3, why: 'A feud this hot deserves a big match.' } : { bonus: -3, why: 'Nobody is asking for this match yet.' };
    case 'stand_tall':
      return pop(under) - pop(top) >= 25 && top.length <= under.length ? { bonus: -4, why: 'Hard to believe they could leave someone that big lying.' } : { bonus: 1 };
    case 'save':
      return !x.savers.length ? { bonus: -8, why: 'Nobody comes to make the save.' }
        : best(x.savers, (w) => popularityIn(w)) >= pop(top) ? { bonus: 4, why: 'A star running in. The roof comes off.' } : { bonus: 2 };
    case 'sneak':
      return heel ? { bonus: 3, why: 'A cheap shot from a heel. Exactly what the crowd loves to hate.' } : { bonus: -3, why: 'The crowd doesn\'t cheer for a face who hits from behind.' };
    case 'brawl':
      return x.heat >= 40 ? { bonus: 4, why: 'It has been building to this.' } : x.heat < 20 ? { bonus: -4, why: 'Too much, too soon. The crowd doesn\'t know why they\'re fighting.' } : { bonus: 1 };
    case 'betray':
      return x.allies ? { bonus: 9, why: 'They were on the same side. Nobody sees it coming.' } : { bonus: -8, why: 'They were never friends. There is nothing to betray.' };
  }
}

const SIDE_NEEDED = 'Add somebody on the other side first.';

/** Every choice for the three beats, how well it fits right now, and what rules it out. */
export function beatOptions(world: World, seg: TalkSegment, promotionId: string, day: number) {
  const x = factsOf(world, seg, promotionId, day);
  const b = seg.beats ?? DEFAULT_BEATS;
  const two = x.b.length > 0;
  const opt = <K extends string>(id: K, info: BeatInfo, fit: Fit): BeatOption<K> => ({ id, fit, ...(info.two && !two ? { blocked: SIDE_NEEDED } : {}) });
  return {
    open: OPEN_ORDER.map((id) => opt(id, OPENINGS[id], openFit(id, x))),
    about: ABOUT_ORDER.map((id) => opt(id, SUBJECTS[id], aboutFit(id, x, b))),
    end: END_ORDER.map((id) => opt(id, ENDINGS[id], endFit(id, x, b))),
  };
}

/** What will hurt this segment, worst first. */
export function beatWarnings(world: World, seg: TalkSegment, promotionId: string, day: number): string[] {
  const b = seg.beats;
  if (!b) return [];
  const x = factsOf(world, seg, promotionId, day);
  return [openFit(b.open, x), aboutFit(b.about, x, b), endFit(b.end, x, b), storyFit(world, seg, day)]
    .filter((f) => f.why && f.bonus <= -4)
    .sort((p, q) => p.bonus - q.bonus)
    .map((f) => f.why!)
    .slice(0, 2);
}

// ------------------------------------------------------------------ the feud's memory

/** Days a feud's crowd remembers how the last segments went. */
const MEMORY_DAYS = 35;

export interface StoryFit extends Fit { heat: number }

/** What the feud's recent segments do to this one: escalation, repetition, one-way traffic. */
export function storyFit(world: World, seg: TalkSegment, day: number): StoryFit {
  const b = seg.beats;
  const f = feudOfTalk(world, seg);
  const past = (f?.angles ?? []).filter((x) => day - x.day <= MEMORY_DAYS && day - x.day >= 0);
  if (!b || !f || !past.length) return { bonus: 0, heat: 1 };
  const last = past[past.length - 1];
  const level = ENDINGS[b.end].level;
  if (past.slice(-2).some((x) => x.end === b.end) && b.end !== 'last_word') return { bonus: -4, heat: 0.6, why: 'They ended a segment this way not long ago. The crowd has seen it.' };
  // Who has been getting the better of it lately.
  const lead = castOf(seg).a.some((id) => f.sideB.includes(id)) ? 1 : 0;
  const top = winningSide(seg);
  const winner = top === undefined ? undefined : top === 0 ? lead : 1 - lead;
  const wins = past.filter((x) => x.top !== undefined).slice(-2);
  if (winner !== undefined && wins.length === 2 && wins.every((x) => x.top === winner)) return { bonus: -2, heat: 0.7, why: 'It\'s always the same side on top. The crowd stops believing in the other.' };
  if (last.end === 'walk_off') return { bonus: 3, heat: 1.25, why: 'Last time somebody walked away. Now it gets answered.' };
  if (winner !== undefined && wins.length && wins[wins.length - 1].top !== winner) return { bonus: 2, heat: 1.15, why: 'Payback for last time.' };
  if (level > ENDINGS[last.end].level) return { bonus: 2, heat: 1.1, why: 'The feud keeps climbing.' };
  if (level <= ENDINGS[last.end].level - 2 && day - last.day <= 14) return { bonus: -1, heat: 0.9, why: 'A step back after how it ended last time.' };
  return { bonus: 0, heat: 1 };
}

/** How well an ending suits these people right now, and what the feud remembers: for an attack after a match. */
export function endingFit(world: World, seg: TalkSegment, promotionId: string, day: number): { bonus: number; heat: number; why: { text: string; good: boolean }[] } {
  const end = endFit(seg.beats!.end, factsOf(world, seg, promotionId, day), seg.beats!);
  const story = storyFit(world, seg, day);
  return { bonus: end.bonus + story.bonus, heat: story.heat, why: [end, story].filter((f) => f.why).map((f) => ({ text: f.why!, good: f.bonus > 0 })) };
}

/** Write a segment into its feud's memory. */
export function rememberAngle(world: World, seg: TalkSegment, rating: number, eventName: string) {
  const f = feudOfTalk(world, seg);
  if (!f || !seg.beats) return;
  const lead = castOf(seg).a.some((id) => f.sideB.includes(id)) ? 1 : 0;
  const top = winningSide(seg);
  (f.angles ??= []).push({
    day: world.day, open: seg.beats.open, about: seg.beats.about, end: seg.beats.end, rating: Math.round(rating), eventName,
    ...(top !== undefined ? { top: (top === 0 ? lead : 1 - lead) as 0 | 1 } : {}),
  });
  if (f.angles.length > 12) f.angles.splice(0, f.angles.length - 12);
}

/**
 * What a feud's segments are worth to the match that ends it: variety on the way there, and
 * a winner who spent the build getting beaten down.
 */
export function buildUp(feud: Feud, winner?: 0 | 1): { bonus: number; why?: string } {
  const past = feud.angles ?? [];
  const good = past.filter((x) => x.rating >= 50);
  const kinds = new Set(good.map((x) => x.end)).size;
  let bonus = Math.min(4, Math.max(0, kinds - 1) * 1.2 + Math.min(1, good.length / 6));
  let why = bonus >= 2.5 ? 'Weeks of build paid off.' : undefined;
  const tops = past.filter((x) => x.top !== undefined);
  if (winner !== undefined && tops.length >= 2) {
    const lost = tops.filter((x) => x.top !== winner).length;
    if (lost / tops.length >= 0.6) { bonus += 1.5; why = 'After weeks of being beaten down, they got the last laugh.'; }
  }
  return { bonus: round1(bonus), why };
}

// ------------------------------------------------------------------ old styles and defaults

export const DEFAULT_BEATS: SegmentBeats = { open: 'alone', about: 'self', end: 'last_word' };

/** The one-word style a set of beats amounts to; social posts, storylines and reports read it. */
export function styleFromBeats(b: SegmentBeats, hasRival: boolean, champion = false): TalkStyle {
  if (b.end === 'betray') return 'betrayal';
  if (b.end === 'save') return 'save';
  if (b.end === 'brawl') return 'brawl';
  if (b.end === 'signing') return 'signing';
  if (b.end === 'sneak' || b.end === 'stand_tall' || b.open === 'ambush') return 'attack';
  if (b.end === 'challenge') return hasRival ? 'challenge' : 'open_challenge';
  if (b.open === 'return') return 'debut';
  if (b.open === 'video') return 'video';
  if (hasRival && b.open !== 'backstage') return 'faceoff';
  if (b.about === 'title' && champion) return 'celebration';
  if (b.open === 'backstage') return hasRival ? 'angle' : 'interview';
  return 'promo';
}

/** Beats for a segment that only says its style (older saves, templates, the computer's shorthand). */
export function beatsForStyle(style: TalkStyle): SegmentBeats {
  switch (style) {
    case 'interview': return { open: 'backstage', about: 'self', end: 'last_word' };
    case 'faceoff': return { open: 'face', about: 'self', end: 'staredown' };
    case 'challenge': return { open: 'interrupted', about: 'self', end: 'challenge' };
    case 'open_challenge': return { open: 'alone', about: 'self', end: 'challenge' };
    case 'celebration': return { open: 'alone', about: 'title', end: 'last_word' };
    case 'angle': return { open: 'backstage', about: 'self', end: 'last_word' };
    case 'attack': return { open: 'ambush', about: 'self', end: 'stand_tall', top: 0 };
    case 'signing': return { open: 'face', about: 'self', end: 'signing' };
    case 'debut': return { open: 'return', about: 'self', end: 'last_word' };
    case 'video': return { open: 'video', about: 'self', end: 'last_word' };
    case 'brawl': return { open: 'face', about: 'self', end: 'brawl' };
    case 'save': return { open: 'ambush', about: 'self', end: 'save', top: 0 };
    case 'betrayal': return { open: 'face', about: 'self', end: 'betray', top: 0 };
    default: return { ...DEFAULT_BEATS };
  }
}

/** Set a segment's beats, keeping kind, style and length in step with them. */
export function withBeats(world: World, seg: TalkSegment, beats: SegmentBeats, keepMinutes = false): TalkSegment {
  const next: TalkSegment = { ...seg, beats };
  const { b } = castOf(next);
  const champ = next.participants.some((id) => Object.values(world.titles).some((t) => t.holderIds.includes(id)));
  next.style = styleFromBeats(beats, b.length > 0, champ);
  next.kind = TALK_STYLES[next.style].kind;
  if (beats.end !== 'save' && next.savers) {
    next.participants = next.participants.filter((id) => !next.savers!.includes(id));
    delete next.savers;
  }
  const [lo, hi] = idealMinutes(beats);
  if (!keepMinutes) next.minutes = clamp(next.minutes, lo, hi);
  return next;
}

/**
 * Give a segment beats if it has none, from its style. What it's about is worked out from the
 * situation: the title if one is involved, their last match if it was recent, and so on.
 */
export function ensureBeats(world: World, seg: TalkSegment, promotionId: string, day: number): SegmentBeats {
  if (seg.beats) return seg.beats;
  const style = seg.style ?? seg.kind;
  const b = beatsForStyle(style);
  // An old "save" had the rescuers on the lead side and no victim; the lead side drives the other off.
  if (style === 'save') Object.assign(b, { end: 'stand_tall', top: 0 });
  const x = factsOf(world, { ...seg, beats: b }, promotionId, day);
  if (b.about === 'self' && x.rivals.length) {
    b.about = (['personal', 'match', 'title', 'hype'] as AboutBeat[])
      .map((id) => ({ id, s: aboutFit(id, x).bonus }))
      .sort((p, q) => q.s - p.s).find((o) => o.s >= 2.5)?.id ?? 'self';
  }
  if (needsRival(b) && !x.b.length) {
    if (OPENINGS[b.open].two) b.open = 'alone';
    if (ENDINGS[b.end].two) b.end = 'last_word';
  }
  seg.beats = b;
  return b;
}

/** Shortest and longest a segment with these beats should run. */
export function idealMinutes(b: SegmentBeats): [number, number] {
  const parts = [OPENINGS[b.open].minutes, SUBJECTS[b.about].minutes, ENDINGS[b.end].minutes];
  const lo = parts.reduce((s, p) => s + p[0], 0);
  const hi = parts.reduce((s, p) => s + p[1], 0);
  return [Math.max(1, lo), Math.max(3, hi + 1)];
}

/** How much a feud heats up for the same rating, compared with a plain promo. */
export function beatsHeat(b: SegmentBeats): number {
  return round1(clamp(OPENINGS[b.open].heat * SUBJECTS[b.about].heat * ENDINGS[b.end].heat, 0.2, 2.7));
}

/** Heat this segment would add to its feud at a given rating, with the feud's memory counted. */
export function segmentHeat(world: World, seg: TalkSegment, rating: number, day: number): number {
  if (!seg.beats) return 0;
  const d = talkHeatDelta(beatsHeat(seg.beats), rating);
  return round1(d > 0 ? d * storyFit(world, seg, day).heat : d);
}

// ------------------------------------------------------------------ rating

export interface BeatScore { beat: 'open' | 'about' | 'end'; id: string; score: number }

const skillOf = (w: Wrestler, s: Skill) => Object.entries(s).reduce((t, [k, v]) => t + w.attrs[k as keyof Attributes] * v!, 0);
/** How much the crowd's interest counts against the performers' skill. */
const CROWD = 0.42;

/**
 * SEGMENT RATING (0-100)
 *   Each beat scores (1-c)·skill + c·crowd + fit; they add up 25/40/35 (an ambush or a video
 *   shifts the weight), then the feud's memory, a length penalty and a little luck.
 */
export function rateBeats(world: World, seg: TalkSegment, ev: Pick<ScheduledEvent, 'promotionId' | 'day' | 'night' | 'region'>, rng: Rng, voice: (w: Wrestler) => Wrestler = (w) => w) {
  const b = ensureBeats(world, seg, ev.promotionId, nightOf(ev));
  const x = factsOf(world, seg, ev.promotionId, nightOf(ev));
  const talkers = new Map([...x.a, ...x.b, ...x.savers].map((w) => [w.id, voice(w)]));
  const v = (ws: Wrestler[]) => ws.map((w) => talkers.get(w.id)!);
  const all = [...x.a, ...x.b, ...x.savers];
  const notes: string[] = [];

  const top = topSide(seg) === 1 ? x.b : x.a;
  const both = [...x.a, ...x.b];
  const cast = {
    open: b.open === 'interrupted' ? [...x.b, ...x.a] : b.open === 'face' ? both : x.a,
    about: b.open === 'interrupted' || b.open === 'face' ? both : x.a,
    end: b.end === 'save' ? [...x.savers, ...top] : ENDINGS[b.end].winner ? top : both,
  };
  const scripted = seg.scripted && canScript(b);
  const group = (ws: Wrestler[], s: Skill, script: boolean) => {
    if (!ws.length) return 40;
    const xs = v(ws).map((w) => { const k = clamp(skillOf(w, s)); return (script ? 0.55 * k + 25 : k) + moraleEffect(w.morale); });
    // The best one leads it.
    return mean(xs) + 0.4 * (Math.max(...xs) - mean(xs));
  };
  const pop = best(all, (w) => popularityIn(w, ev.region));
  const star = best(all, (w) => starPowerRating(w.attrs));
  const crowd = clamp(0.55 * pop + 0.2 * star + 0.25 * Math.max(20, x.heat));

  const fits = { open: openFit(b.open, x), about: aboutFit(b.about, x, b), end: endFit(b.end, x, b) };
  // An ambush is about the violence, whatever the reason.
  if (b.open === 'ambush') fits.about = { bonus: Math.max(-2, fits.about.bonus / 2), why: fits.about.bonus > 0 ? fits.about.why : undefined };
  const skill = {
    open: group(cast.open, OPENINGS[b.open].skill, Boolean(scripted) && b.open !== 'ambush'),
    about: group(cast.about, SUBJECTS[b.about].skill, Boolean(scripted)),
    end: group(cast.end, ENDINGS[b.end].skill, Boolean(scripted) && !PHYSICAL.has(b.end)),
  };
  const score = (k: 'open' | 'about' | 'end') => {
    const raw = (1 - CROWD) * skill[k] + CROWD * crowd + fits[k].bonus * 1.4;
    // Edited footage has no bad takes, and no magic either.
    return b.open === 'video' ? 0.55 * raw + 26 : raw;
  };
  const w = b.open === 'ambush' ? { open: 0.4, about: 0.12, end: 0.48 } : b.open === 'video' ? { open: 0.4, about: 0.5, end: 0.1 } : b.open === 'return' ? { open: 0.5, about: 0.2, end: 0.3 } : { open: 0.25, about: 0.4, end: 0.35 };
  const s = { open: score('open'), about: score('about'), end: score('end') };
  const contrast = x.a.length && x.b.length && x.a[0].alignment !== x.b[0].alignment && [x.a[0].alignment, x.b[0].alignment].every((k) => k !== 'tweener') ? 2 : 0;
  const story = storyFit(world, seg, nightOf(ev));

  const [lo, hi] = idealMinutes(b);
  let length = 0;
  if (seg.minutes > hi) { length = (seg.minutes - hi) * (skill.about < 70 ? 2.5 : 1); notes.push('The segment dragged.'); }
  if (seg.minutes < lo) { length += (lo - seg.minutes) * 3; notes.push('It felt rushed.'); }
  if (scripted) notes.push('Scripted word for word: safe, but it sounded rehearsed.');
  // The two things that helped or hurt it most.
  for (const f of [story, fits.end, fits.about, fits.open].filter((f) => f.why && Math.abs(f.bonus) >= 2).sort((p, q) => Math.abs(q.bonus) - Math.abs(p.bonus)).slice(0, 2)) notes.push(f.why!);

  const noise = rng.normal(0, 3);
  const base = s.open * w.open + s.about * w.about + s.end * w.end;
  const fit = round1((fits.open.bonus * w.open + fits.about.bonus * w.about + fits.end.bonus * w.end) * 1.4);
  const extra = contrast + story.bonus - length + noise;
  const rating = round1(clamp(base + extra));
  const beats: BeatScore[] = (['open', 'about', 'end'] as const).map((k) => ({ beat: k, id: b[k], score: Math.round(clamp(s[k] + (extra - noise) / 2 + noise)) }));
  return {
    rating, beats, heat: story.heat,
    breakdown: {
      talk: round1(skill.open * w.open + skill.about * w.about + skill.end * w.end), crowd: round1(crowd), ...(fit ? { style: fit } : {}),
      ...(story.bonus ? { Story: story.bonus } : {}), length: -round1(length), noise: round1(noise),
    } as Record<string, number>,
    notes,
  };
}

/** Segments a script can help: anything where somebody talks live. */
export const canScript = (b: SegmentBeats) => b.open !== 'ambush' && b.open !== 'video';

// ------------------------------------------------------------------ the computer's choices

const FREQ: { open: Partial<Record<OpenBeat, number>>; about: Partial<Record<AboutBeat, number>>; end: Partial<Record<EndBeat, number>> } = {
  open: { alone: 5, interrupted: 4, face: 3, backstage: 3, ambush: 1.6, video: 0.8 },
  about: { self: 3, title: 2, match: 3, personal: 2.5, mock: 2, respect: 0.6, hype: 3 },
  end: { last_word: 4, staredown: 3, walk_off: 1.4, stand_tall: 2, brawl: 1.2, sneak: 1.4 },
};

/**
 * A booker's pick of beats for a segment: whatever fits, leaning towards what hasn't been
 * done lately, so rival companies tell stories too. `keepEnd` fixes the ending.
 */
export function pickBeats(world: World, seg: TalkSegment, promotionId: string, day: number, rng: Rng, fixed: Partial<SegmentBeats> = {}): SegmentBeats {
  const { b } = castOf(seg);
  const heels = (ids: string[]) => ids.filter((id) => world.wrestlers[id]?.alignment === 'heel').length;
  const { a } = castOf(seg);
  const choose = <K extends string>(opts: BeatOption<K>[], freq: Partial<Record<K, number>>, extra: (id: K) => number = () => 0): K => {
    const list = opts.filter((o) => !o.blocked && freq[o.id]).map((o) => [o.id, freq[o.id]! * Math.exp(clamp(o.fit.bonus + extra(o.id), -8, 8) / 2.5)] as [K, number]);
    return rng.weighted(list);
  };
  const probe = (beats: SegmentBeats): TalkSegment => ({ ...seg, beats });
  // A face doesn't jump people; when somebody comes out on top by force it's usually the heel.
  const top: 0 | 1 = b.length && heels(b) > heels(a) ? 1 : b.length && heels(a) === heels(b) && rng.chance(0.4) ? 1 : 0;
  const beats: SegmentBeats = { ...DEFAULT_BEATS, top, ...fixed };
  let o = beatOptions(world, probe(beats), promotionId, day);
  if (!fixed.about) beats.about = choose(o.about, FREQ.about);
  if (!fixed.open) beats.open = choose(o.open, top === 1 ? { ...FREQ.open, ambush: 0 } : FREQ.open);
  // Challenges are for the booker to make: on the player's shows the assistant leaves them alone.
  const endings = promotionId === world.playerPromotionId ? FREQ.end : { ...FREQ.end, challenge: 1, signing: 0.6 };
  if (!fixed.end) {
    o = beatOptions(world, probe(beats), promotionId, day);
    beats.end = beats.open === 'video' ? 'last_word' : choose(o.end, endings, (id) => storyFit(world, probe({ ...beats, end: id }), day).bonus);
  }
  // Even things out: the side that lost the last two gets one back.
  if (ENDINGS[beats.end].winner && fixed.top === undefined && b.length) {
    const flip = { ...beats, top: (1 - (beats.top ?? 0)) as 0 | 1 };
    if (storyFit(world, probe(flip), day).bonus > storyFit(world, probe(beats), day).bonus + 2 && beats.end !== 'sneak') beats.top = flip.top;
  } else if (!ENDINGS[beats.end].winner) delete beats.top;
  return beats;
}

// ------------------------------------------------------------------ telling it

const tierOf = (r: number): LineTier => (r >= 68 ? 'great' : r >= 45 ? 'good' : 'bad');

const listNames = (world: World, ids: string[]) => (ids.length ? sideName(world, ids) : 'Someone');

/** A line for each beat, matching how well it went. Uses its own dice, so it never shifts the simulation. */
export function tellBeats(world: World, seg: TalkSegment, scores: BeatScore[], promotionId: string, day: number): { beat: BeatScore['beat']; id: string; score: number; text: string }[] {
  const b = seg.beats;
  if (!b) return [];
  const rng = new Rng(hashString(seg.id + ':story'));
  const { a, b: other, savers } = castOf(seg);
  const x = factsOf(world, seg, promotionId, day);
  const top = topSide(seg);
  const rivals = x.rivals.map((w) => w.id);
  const title = Object.values(world.titles).find((t) => !t.retired && (t.id === x.feud?.titleId || [...a, ...rivals].some((id) => t.holderIds.includes(id))));
  const v: Record<string, string> = {
    a: listNames(world, a), b: listNames(world, other), r: listNames(world, rivals), s: listNames(world, savers),
    w: listNames(world, top === 1 ? other : a), l: listNames(world, top === 1 ? a : other),
    title: title?.name ?? '', next: x.booked?.ev.name ?? '',
  };
  const about = b.about === 'title' ? (title ? 'title' : 'gold')
    : b.about === 'hype' ? (x.booked && rivals.length ? 'hype' : 'ahead')
      : b.about === 'self' || rivals.length ? b.about
        : ({ match: 'self', personal: 'secret', mock: 'boast', respect: 'thanks' } as Partial<Record<AboutBeat, string>>)[b.about] ?? 'self';
  const keys = {
    open: `open.${b.open}`,
    about: `about.${about}`,
    end: b.end === 'last_word' && other.length ? 'end.last_word.two' : b.end === 'challenge' && !other.length ? 'end.challenge.open' : `end.${b.end}`,
  };
  return scores
    // Nobody makes a speech in the middle of a mugging.
    .filter((s) => !(s.beat === 'about' && b.open === 'ambush' && b.about === 'self'))
    .map((s) => ({ ...s, text: rng.pick(BEAT_LINES[keys[s.beat]][tierOf(s.score)]).at(0)!.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '') }));
}
