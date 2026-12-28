// Storylines: angles told over weeks, in phases, with a twist.
//
// A storyline is a script (a betrayal, an underdog's rise, a title chase...) with a cast.
// Each phase asks for one thing on a show: two of them teaming up, an attack, a win, a
// face-off. When a show delivers it, the phase is done: the segment plays hotter, the
// story gets hotter, and the twist phases change things for real (someone turns, a feud
// starts, a rematch gets ordered). Leave a phase hanging for weeks and the fans drift
// away; if their interest runs out, the story is dropped.

import { nightOf, showsRan } from './eventindex';
import { attackCast } from './aftermath';
import { addInbox } from './inbox';
import { ageOf, personalityOf } from './people';
import { popularityIn } from './ratings/wrestler';
import { relation, setRelation } from './relationships';
import { Rng, hashString } from './rng';
import { removeFromTeam, stableOf, tagTeamOf, teamsIn } from './teams';
import { activePromotions, worksFor } from './deals';
import { rosterForEvent } from './brands';
import { castOf, ensureBeats, topSide, withBeats } from './beats';
import { isInjured } from './hurt';
import type {
  Alignment, Feud, MatchSegment, ScheduledEvent, Segment, SegmentResult, TalkSegment, TalkStyle, World, Wrestler,
} from './types';
import { clamp, mean, newId, round1 } from './util';

export type StoryKind = 'betrayal' | 'underdog' | 'mystery' | 'title_chase' | 'torch' | 'faction_war';

export interface Storyline {
  id: string;
  promotionId: string;
  kind: StoryKind;
  /** Role → wrestler id (faction war: role → a member who leads the faction). */
  cast: Record<string, string>;
  /** Faction war: role → team id. */
  factions?: Record<string, string>;
  titleId?: string;
  feudId?: string;
  /** Index of the current phase in `phases`. */
  phase: number;
  /** The script; twists can add phases on the way. */
  phases: PhaseId[];
  /** Day the current phase started. */
  phaseDay: number;
  /** Days of that wait with no show to move the story on: they don't count against it. */
  idleDays?: number;
  startDay: number;
  /** 0-100: how much the fans care right now. */
  heat: number;
  peakHeat: number;
  /** Ratings of the segments that delivered each phase. */
  beats: { day: number; phase: PhaseId; rating: number; eventName: string }[];
  log: { day: number; text: string }[];
  endedDay?: number;
  outcome?: 'finished' | 'dropped';
}

type Need =
  | { type: 'team_up'; a: string; b: string }
  | { type: 'together'; a: string; b: string }
  | { type: 'talk'; who: string }
  | { type: 'attack'; by: string; on: string }
  | { type: 'win'; who: string; notAgainst?: string }
  | { type: 'beat'; who: string; over: string }
  | { type: 'clash'; a: string; b: string; title?: boolean; minSide?: number };

export type PhaseId =
  | 'united' | 'cracks' | 'turn' | 'fallout' | 'settle'
  | 'fight' | 'upset' | 'fluke' | 'rematch'
  | 'ambush' | 'who' | 'reveal' | 'payback'
  | 'earn' | 'earn2' | 'challenge' | 'title_match' | 'robbed'
  | 'team' | 'lessons' | 'jealous' | 'torch'
  | 'invasion' | 'retaliation' | 'trade' | 'war';

interface PhaseDef {
  title: string;
  /** What to book, in words; `n` gives a role's name. */
  ask: (n: (role: string) => string) => string;
  need: Need;
  twist?: boolean;
}

interface StoryDef {
  name: string;
  blurb: string;
  roles: { id: string; label: string }[];
  phases: PhaseId[];
}

const PHASES: Record<PhaseId, PhaseDef> = {
  // The betrayal
  united: { title: 'United', ask: (n) => `${n('hero')} and ${n('traitor')} team up in a match.`, need: { type: 'team_up', a: 'hero', b: 'traitor' } },
  cracks: { title: 'Cracks', ask: (n) => `${n('hero')} and ${n('traitor')} share a talking segment. Something is off.`, need: { type: 'together', a: 'hero', b: 'traitor' } },
  turn: { title: 'The turn', ask: (n) => `${n('traitor')} attacks ${n('hero')} (an Attack angle, or after a match).`, need: { type: 'attack', by: 'traitor', on: 'hero' }, twist: true },
  fallout: { title: 'Fallout', ask: (n) => `${n('hero')} and ${n('traitor')} face each other in a talking segment.`, need: { type: 'together', a: 'hero', b: 'traitor' } },
  settle: { title: 'Settle it', ask: (n) => `${n('hero')} vs ${n('traitor')} in a match.`, need: { type: 'clash', a: 'hero', b: 'traitor' } },
  // The underdog
  fight: { title: 'Show some fight', ask: (n) => `${n('underdog')} wins a match.`, need: { type: 'win', who: 'underdog', notAgainst: 'favorite' } },
  upset: { title: 'The upset', ask: (n) => `${n('underdog')} beats ${n('favorite')}.`, need: { type: 'beat', who: 'underdog', over: 'favorite' }, twist: true },
  fluke: { title: '"It was a fluke"', ask: (n) => `${n('favorite')} and ${n('underdog')} share a talking segment.`, need: { type: 'together', a: 'favorite', b: 'underdog' } },
  rematch: { title: 'The rematch', ask: (n) => `${n('underdog')} vs ${n('favorite')} in a match.`, need: { type: 'clash', a: 'underdog', b: 'favorite' } },
  // The mystery attacker
  ambush: { title: 'Ambush', ask: (n) => `${n('attacker')} attacks ${n('victim')} from behind (an Attack angle, or after a match). Nobody sees who.`, need: { type: 'attack', by: 'attacker', on: 'victim' } },
  who: { title: 'Who did this?', ask: (n) => `${n('victim')} gets a talking segment to demand answers.`, need: { type: 'talk', who: 'victim' } },
  reveal: { title: 'The reveal', ask: (n) => `${n('attacker')} and ${n('victim')} share a talking segment: the attacker is revealed.`, need: { type: 'together', a: 'attacker', b: 'victim' }, twist: true },
  payback: { title: 'Payback', ask: (n) => `${n('victim')} vs ${n('attacker')} in a match.`, need: { type: 'clash', a: 'victim', b: 'attacker' } },
  // The title chase
  earn: { title: 'Earn the shot', ask: (n) => `${n('challenger')} wins a match.`, need: { type: 'win', who: 'challenger', notAgainst: 'champion' } },
  earn2: { title: 'Keep winning', ask: (n) => `${n('challenger')} wins another match.`, need: { type: 'win', who: 'challenger', notAgainst: 'champion' } },
  challenge: { title: 'The challenge', ask: (n) => `${n('challenger')} and ${n('champion')} share a talking segment.`, need: { type: 'together', a: 'challenger', b: 'champion' } },
  title_match: { title: 'Title match', ask: (n) => `${n('champion')} defends the title against ${n('challenger')}.`, need: { type: 'clash', a: 'challenger', b: 'champion', title: true } },
  robbed: { title: 'Robbed!', ask: (n) => `${n('challenger')} gets one more title match against ${n('champion')}.`, need: { type: 'clash', a: 'challenger', b: 'champion', title: true }, twist: true },
  // Passing the torch
  team: { title: 'Teaming up', ask: (n) => `${n('veteran')} and ${n('rookie')} team up in a match.`, need: { type: 'team_up', a: 'veteran', b: 'rookie' } },
  lessons: { title: 'Lessons', ask: (n) => `${n('veteran')} and ${n('rookie')} share a talking segment.`, need: { type: 'together', a: 'veteran', b: 'rookie' } },
  jealous: { title: 'Jealousy', ask: (n) => `${n('veteran')} turns on ${n('rookie')} (an Attack angle, or after a match).`, need: { type: 'attack', by: 'veteran', on: 'rookie' }, twist: true },
  torch: { title: 'Passing the torch', ask: (n) => `${n('rookie')} vs ${n('veteran')} in a match.`, need: { type: 'clash', a: 'rookie', b: 'veteran' } },
  // Faction war
  invasion: { title: 'Invasion', ask: (n) => `${n('a')} attack ${n('b')} (an Attack angle, or after a match).`, need: { type: 'attack', by: 'a', on: 'b' } },
  retaliation: { title: 'Retaliation', ask: (n) => `${n('b')} hit back: they attack ${n('a')}.`, need: { type: 'attack', by: 'b', on: 'a' } },
  trade: { title: 'Trading blows', ask: (n) => `Members of ${n('a')} and ${n('b')} face off in a match.`, need: { type: 'clash', a: 'a', b: 'b' } },
  war: { title: 'All-out war', ask: (n) => `${n('a')} vs ${n('b')}: three or more on each side.`, need: { type: 'clash', a: 'a', b: 'b', minSide: 3 } },
};

export const STORIES: Record<StoryKind, StoryDef> = {
  betrayal: {
    name: 'The betrayal', blurb: 'Two partners, one of them not what they seem. Builds to a turn and a grudge match.',
    roles: [{ id: 'hero', label: 'Betrayed' }, { id: 'traitor', label: 'Traitor' }], phases: ['united', 'cracks', 'turn', 'fallout', 'settle'],
  },
  underdog: {
    name: 'The underdog', blurb: 'Someone nobody rates shocks a top name. Was it a fluke?',
    roles: [{ id: 'underdog', label: 'Underdog' }, { id: 'favorite', label: 'Top name' }], phases: ['fight', 'upset', 'fluke', 'rematch'],
  },
  mystery: {
    name: 'The mystery attacker', blurb: 'Someone keeps jumping a star. The reveal sets up a hot feud.',
    roles: [{ id: 'victim', label: 'Victim' }, { id: 'attacker', label: 'Attacker' }], phases: ['ambush', 'who', 'reveal', 'payback'],
  },
  title_chase: {
    name: 'The title chase', blurb: 'A challenger wins their way to a title match. Lose it, and they may be owed another.',
    roles: [{ id: 'challenger', label: 'Challenger' }, { id: 'champion', label: 'Champion' }], phases: ['earn', 'earn2', 'challenge', 'title_match'],
  },
  torch: {
    name: 'Passing the torch', blurb: 'A veteran takes a young star under their wing, then can\'t stand being outshone.',
    roles: [{ id: 'veteran', label: 'Veteran' }, { id: 'rookie', label: 'Young star' }], phases: ['team', 'lessons', 'jealous', 'torch'],
  },
  faction_war: {
    name: 'Faction war', blurb: 'Two factions go to war: invasions, revenge, and a big multi-man match.',
    roles: [{ id: 'a', label: 'Invaders' }, { id: 'b', label: 'Defenders' }], phases: ['invasion', 'retaliation', 'trade', 'war'],
  },
};

export const STORY_KINDS = Object.keys(STORIES) as StoryKind[];

/** Days a phase can wait before the fans start losing interest. */
export const PHASE_PATIENCE = 21;
const START_HEAT = 30;
/** Active storylines a company can run at once. */
export const MAX_STORYLINES = 5;

const all = (world: World) => Object.values(world.storylines ?? {});
export const activeStorylines = (world: World, pid: string) => all(world).filter((s) => s.promotionId === pid && s.endedDay === undefined);
export const pastStorylines = (world: World, pid: string) => all(world).filter((s) => s.promotionId === pid && s.endedDay !== undefined).sort((a, b) => b.endedDay! - a.endedDay!);

/** The people playing a role: one wrestler, or a faction's members. */
function members(world: World, s: Storyline, role: string): string[] {
  const teamId = s.factions?.[role];
  if (teamId) return world.teams?.[teamId]?.memberIds ?? [];
  return s.cast[role] ? [s.cast[role]] : [];
}

export function roleName(world: World, s: Storyline, role: string): string {
  const teamId = s.factions?.[role];
  if (teamId) return world.teams?.[teamId]?.name ?? 'the faction';
  return world.wrestlers[s.cast[role]]?.name ?? '?';
}

export function storyName(world: World, s: Storyline): string {
  const def = STORIES[s.kind];
  const names = def.roles.map((r) => roleName(world, s, r.id));
  return `${def.name}: ${names.join(' & ')}`;
}

export const phaseInfo = (id: PhaseId) => ({ title: PHASES[id].title, twist: Boolean(PHASES[id].twist) });

/** What the current phase asks for, in words. */
export function currentAsk(world: World, s: Storyline): string {
  const id = s.phases[s.phase];
  return id ? PHASES[id].ask((r) => roleName(world, s, r)) : '';
}

/** Days before the fans start to lose interest (negative: they already are). */
export const daysLeft = (world: World, s: Storyline) => PHASE_PATIENCE - (world.day - s.phaseDay - (s.idleDays ?? 0));

// ------------------------------------------------------------------ checking a segment

const decisive = (m: MatchSegment) => m.winner !== null && m.finish !== 'dq' && m.finish !== 'countout' && m.finish !== 'no_contest' && m.finish !== 'draw';
const has = (ids: string[], who: string[]) => who.length > 0 && who.some((id) => ids.includes(id));

/** Does this segment deliver the phase's need? */
function delivers(world: World, s: Storyline, need: Need, seg: Segment): boolean {
  const m = (r: string) => members(world, s, r);
  if (seg.kind === 'match' && seg.dark) return false;
  switch (need.type) {
    case 'team_up': {
      if (seg.kind !== 'match') return false;
      const a = m(need.a)[0], b = m(need.b)[0];
      return seg.sides.some((side) => side.includes(a) && side.includes(b));
    }
    case 'together':
      return seg.kind !== 'match' && has(seg.participants, m(need.a)) && has(seg.participants, m(need.b));
    case 'talk':
      return seg.kind !== 'match' && has(seg.participants, m(need.who));
    case 'attack': {
      // After a match counts too, unless both sides were swinging.
      if (seg.kind === 'match') {
        const x = seg.after && seg.after.kind !== 'brawl' ? attackCast(world, { promotionId: s.promotionId, day: world.day }, seg) : undefined;
        return Boolean(x) && has(x!.by, m(need.by)) && has(x!.on, m(need.on));
      }
      const { a, b } = castOf(seg);
      // Any ending where one side lays out the other counts: an attack, a cheap shot, a betrayal.
      const top = seg.beats ? (['stand_tall', 'sneak', 'betray', 'save'].includes(seg.beats.end) ? topSide(seg) : undefined) : (seg.style ?? seg.kind) === 'attack' ? 0 : undefined;
      if (top === undefined && seg.beats?.open !== 'ambush') return false;
      const [by, on] = top === 1 ? [b, a] : [a, b];
      return has(by, m(need.by)) && has(on, m(need.on));
    }
    case 'win': {
      if (seg.kind !== 'match' || !decisive(seg)) return false;
      const won = seg.sides[seg.winner!];
      const against = seg.sides.filter((_, i) => i !== seg.winner).flat();
      return has(won, m(need.who)) && !(need.notAgainst && has(against, m(need.notAgainst)));
    }
    case 'beat': {
      if (seg.kind !== 'match' || !decisive(seg)) return false;
      const won = seg.sides[seg.winner!];
      const lost = seg.sides.filter((_, i) => i !== seg.winner).flat();
      return has(won, m(need.who)) && has(lost, m(need.over));
    }
    case 'clash': {
      if (seg.kind !== 'match') return false;
      const ia = seg.sides.findIndex((side) => has(side, m(need.a)));
      const ib = seg.sides.findIndex((side) => has(side, m(need.b)));
      if (ia < 0 || ib < 0 || ia === ib) return false;
      if (need.title && (!s.titleId || seg.titleId !== s.titleId)) return false;
      if (need.minSide && (seg.sides[ia].filter((id) => m(need.a).includes(id)).length < need.minSide || seg.sides[ib].filter((id) => m(need.b).includes(id)).length < need.minSide)) return false;
      return true;
    }
  }
}

/** The storyline phase this segment would deliver, for the booking screen. */
export function beatFor(world: World, pid: string, seg: Segment): { storyline: Storyline; phase: string; twist: boolean } | undefined {
  for (const s of activeStorylines(world, pid)) {
    const id = s.phases[s.phase];
    if (id && delivers(world, s, PHASES[id].need, seg)) return { storyline: s, phase: PHASES[id].title, twist: Boolean(PHASES[id].twist) };
  }
  return undefined;
}

// ------------------------------------------------------------------ running a show

/**
 * After a show's segments are rated: each storyline gets at most one phase done per show.
 * The segment that delivers it plays hotter; twists change things for real.
 */
export function storyBeats(world: World, ev: ScheduledEvent, card: Segment[], results: SegmentResult[]) {
  for (const s of activeStorylines(world, ev.promotionId)) {
    const id = s.phases[s.phase];
    if (!id) continue;
    const i = card.findIndex((seg) => delivers(world, s, PHASES[id].need, seg));
    if (i < 0) continue;
    const r = results[i];
    const bonus = round1(1.5 + s.heat / 25);
    r.rating = round1(clamp(r.rating + bonus));
    r.breakdown['Storyline'] = bonus;
    s.heat = round1(clamp(s.heat + 10 + Math.max(0, r.rating - 50) / 5));
    s.peakHeat = Math.max(s.peakHeat, s.heat);
    s.beats.push({ day: world.day, phase: id, rating: r.rating, eventName: ev.name });
    const feud = s.feudId ? world.feuds[s.feudId] : undefined;
    if (feud && feud.endedDay === undefined) feud.heat = clamp(feud.heat + 5);
    const notes = twistEffects(world, s, id, card[i], ev);
    r.notes.push(`Storyline: ${PHASES[id].title}.`, ...notes);
    s.log.push({ day: world.day, text: `${PHASES[id].title} (${ev.name}, ${Math.round(r.rating)}).${notes.length ? ' ' + notes.join(' ') : ''}` });
    s.phase++;
    s.phaseDay = world.day;
    delete s.idleDays;
    if (s.phase >= s.phases.length) finish(world, s, card[i]);
  }
}

function turn(world: World, w: Wrestler, to: Alignment, eventName: string) {
  if (w.alignment === to) return false;
  (w.turns ??= []).push({ day: world.day, from: w.alignment, to, eventName, result: 'ok' });
  w.alignment = to;
  return true;
}

/** A feud between two roles, made or warmed up. */
function feudFor(world: World, s: Storyline, a: string, b: string, heat: number): Feud {
  const existing = s.feudId ? world.feuds[s.feudId] : undefined;
  if (existing && existing.endedDay === undefined) { existing.heat = Math.max(existing.heat, heat); return existing; }
  const f: Feud = {
    id: newId(world, 'f'), promotionId: s.promotionId, sideA: members(world, s, a).slice(0, s.factions ? 4 : 1), sideB: members(world, s, b).slice(0, s.factions ? 4 : 1),
    heat, startDay: world.day, peakHeat: heat, ...(s.titleId ? { titleId: s.titleId } : {}),
  };
  world.feuds[f.id] = f;
  s.feudId = f.id;
  return f;
}

/** What a phase changes, beyond heat. */
function twistEffects(world: World, s: Storyline, id: PhaseId, seg: Segment, ev: ScheduledEvent): string[] {
  const w = (r: string) => world.wrestlers[s.cast[r]];
  const opposite = (a: Alignment): Alignment => (a === 'heel' ? 'face' : 'heel');
  const notes: string[] = [];
  switch (id) {
    case 'turn': {
      const hero = w('hero'), traitor = w('traitor');
      if (turn(world, traitor, opposite(hero.alignment === 'tweener' ? 'face' : hero.alignment), ev.name)) notes.push(`${traitor.name} turned ${traitor.alignment}.`);
      for (const t of [tagTeamOf(world, traitor.id), stableOf(world, traitor.id)]) if (t && t.memberIds.includes(hero.id)) removeFromTeam(world, t, traitor.id, `${traitor.name} turned on ${hero.name}.`);
      setRelation(world, hero.id, traitor.id, -60);
      traitor.momentum = clamp(traitor.momentum + 10, -100, 100);
      feudFor(world, s, 'hero', 'traitor', 55);
      break;
    }
    case 'upset': {
      const u = w('underdog');
      u.momentum = clamp(u.momentum + 15, -100, 100);
      const home = world.promotions[s.promotionId].homeRegion;
      u.popularity[home] = round1(clamp(u.popularity[home] + 3));
      feudFor(world, s, 'underdog', 'favorite', 40);
      notes.push(`${u.name} is the talk of the town.`);
      break;
    }
    case 'reveal': {
      const v = w('victim'), a = w('attacker');
      if (v.alignment !== 'heel' && turn(world, a, 'heel', ev.name)) notes.push(`${a.name} turned heel.`);
      setRelation(world, v.id, a.id, Math.min(relation(world, v.id, a.id), -50));
      feudFor(world, s, 'victim', 'attacker', 60);
      notes.push(`It was ${a.name} all along.`);
      break;
    }
    case 'challenge':
      feudFor(world, s, 'challenger', 'champion', 40);
      break;
    case 'title_match': {
      // Lost, and not cleanly: they're owed another shot.
      const m = seg as MatchSegment;
      const lost = m.winner !== null && !m.sides[m.winner].includes(s.cast.challenger);
      if (lost && m.finish !== 'clean' && m.finish !== 'squash') { s.phases.splice(s.phase + 1, 0, 'robbed'); notes.push(`${w('challenger').name} was robbed. The fans want a rematch.`); }
      break;
    }
    case 'jealous': {
      const v = w('veteran'), r = w('rookie');
      if (turn(world, v, opposite(r.alignment === 'tweener' ? 'face' : r.alignment), ev.name)) notes.push(`${v.name} turned ${v.alignment}.`);
      setRelation(world, v.id, r.id, -45);
      for (const t of [tagTeamOf(world, v.id), stableOf(world, v.id)]) if (t && t.memberIds.includes(r.id)) removeFromTeam(world, t, v.id, `${v.name} turned on ${r.name}.`);
      feudFor(world, s, 'rookie', 'veteran', 55);
      break;
    }
    case 'invasion':
      feudFor(world, s, 'a', 'b', 45);
      break;
  }
  return notes;
}

/** The last phase is done: the story pays off. */
function finish(world: World, s: Storyline, seg: Segment) {
  s.endedDay = world.day;
  s.outcome = 'finished';
  const payoff = s.heat / 10;
  const home = world.promotions[s.promotionId].homeRegion;
  if (seg.kind === 'match' && seg.winner !== null) {
    for (const id of seg.sides[seg.winner]) {
      const x = world.wrestlers[id];
      x.momentum = clamp(x.momentum + 4 + payoff, -100, 100);
      x.popularity[home] = round1(clamp(x.popularity[home] + payoff / 3));
    }
    for (const id of seg.sides.filter((_, i) => i !== seg.winner).flat()) {
      const x = world.wrestlers[id];
      x.momentum = clamp(x.momentum - 2, -100, 100);
    }
  }
  const feud = s.feudId ? world.feuds[s.feudId] : undefined;
  if (feud && feud.endedDay === undefined && seg.kind === 'match') {
    feud.endedDay = world.day;
    if (seg.winner !== null) feud.blowoff = { winner: [...seg.sides[seg.winner]], eventId: '', rating: s.beats[s.beats.length - 1]?.rating ?? 0 };
  }
  s.log.push({ day: world.day, text: `The story is over. ${gradeWord(storyGrade(s))}.` });
  if (s.promotionId === world.playerPromotionId) {
    addInbox(world, { category: 'show', title: `Storyline finished: ${storyName(world, s)}`, body: `${STORIES[s.kind].name} ran ${Math.max(1, Math.round((world.day - s.startDay) / 7))} weeks. Segments averaged ${Math.round(storyGrade(s))}. Fan interest peaked at ${Math.round(s.peakHeat)}.` });
  }
}

/** Average rating of the segments that told the story. */
export const storyGrade = (s: Storyline) => (s.beats.length ? mean(s.beats.map((b) => b.rating)) : 0);
export function gradeWord(g: number): string {
  return g >= 75 ? 'A classic' : g >= 62 ? 'A strong story' : g >= 50 ? 'A decent story' : 'It never really landed';
}

// ------------------------------------------------------------------ starting and dropping

export interface StoryCast { kind: StoryKind; cast: Record<string, string>; factions?: Record<string, string>; titleId?: string }

/** Why this storyline can't start (undefined = it can). */
export function storyProblem(world: World, pid: string, c: StoryCast): string | undefined {
  const def = STORIES[c.kind];
  if (activeStorylines(world, pid).length >= MAX_STORYLINES) return `You can run ${MAX_STORYLINES} storylines at once.`;
  const busy = new Set(activeStorylines(world, pid).flatMap((s) => (s.factions ? [] : Object.values(s.cast))));
  if (c.kind === 'faction_war') {
    const a = world.teams?.[c.factions?.a ?? ''], b = world.teams?.[c.factions?.b ?? ''];
    if (!a || !b) return 'Pick two factions.';
    if (a === b) return 'Pick two different factions.';
    if (a.disbandedDay !== undefined || b.disbandedDay !== undefined || a.promotionId !== pid || b.promotionId !== pid) return 'Both factions must be active here.';
    return undefined;
  }
  const ids = def.roles.map((r) => c.cast[r.id]);
  if (ids.some((id) => !id)) return 'Pick someone for every role.';
  if (new Set(ids).size !== ids.length) return 'Each role needs a different wrestler.';
  for (const id of ids) {
    const w = world.wrestlers[id];
    if (!w || !worksFor(w, pid) || w.retired) return `${w?.name ?? 'Someone'} isn't on the roster.`;
    if (busy.has(id)) return `${w.name} is already in another storyline.`;
  }
  if (c.kind === 'title_chase') {
    const t = c.titleId ? world.titles[c.titleId] : undefined;
    if (!t || !t.holderIds.includes(c.cast.champion)) return `${world.wrestlers[c.cast.champion].name} doesn't hold a title.`;
    if (t.holderIds.includes(c.cast.challenger)) return 'The challenger already holds that title.';
  }
  return undefined;
}

/** The title a champion holds, for a title chase. */
export function titleOfChampion(world: World, pid: string, wid: string) {
  return Object.values(world.titles).find((t) => t.promotionId === pid && t.holderIds.includes(wid) && !t.retired);
}

export function startStoryline(world: World, pid: string, c: StoryCast): Storyline | string {
  const titleId = c.kind === 'title_chase' ? c.titleId ?? titleOfChampion(world, pid, c.cast.champion)?.id : undefined;
  const problem = storyProblem(world, pid, { ...c, titleId });
  if (problem) return problem;
  const cast = { ...c.cast };
  if (c.factions) for (const [role, tid] of Object.entries(c.factions)) cast[role] = world.teams![tid].leaderId ?? world.teams![tid].memberIds[0];
  const s: Storyline = {
    id: newId(world, 'st'), promotionId: pid, kind: c.kind, cast, ...(c.factions ? { factions: { ...c.factions } } : {}), ...(titleId ? { titleId } : {}),
    phase: 0, phases: [...STORIES[c.kind].phases], phaseDay: world.day, startDay: world.day, heat: START_HEAT, peakHeat: START_HEAT, beats: [], log: [],
  };
  s.log.push({ day: world.day, text: 'The story begins.' });
  (world.storylines ??= {})[s.id] = s;
  return s;
}

export function dropStoryline(world: World, s: Storyline, why = 'Dropped.') {
  if (s.endedDay !== undefined) return;
  s.endedDay = world.day;
  s.outcome = 'dropped';
  s.log.push({ day: world.day, text: why });
}

/** Weekly: stories left hanging cool off; cast members who left end them; the AI starts new ones. */
export function weeklyStorylines(world: World) {
  const rng = new Rng(hashString(`${world.seed}:stories:${world.day}`));
  for (const s of all(world)) {
    if (s.endedDay !== undefined) continue;
    const gone = s.factions
      ? Object.values(s.factions).some((tid) => world.teams?.[tid]?.disbandedDay !== undefined)
      : Object.values(s.cast).some((id) => { const w = world.wrestlers[id]; return !w || w.retired || !worksFor(w, s.promotionId); });
    if (gone) { dropStoryline(world, s, 'Someone in it left, so the story was dropped.'); continue; }
    if (s.kind === 'title_chase' && s.titleId && !world.titles[s.titleId]?.holderIds.includes(s.cast.champion) && s.phase < s.phases.length && s.phases[s.phase] !== 'robbed') {
      // The champion lost the title elsewhere: the challenger chases the new one... or the story ends.
      dropStoryline(world, s, 'The champion lost the title, so the chase ended.');
      continue;
    }
    if (!showsRan(world, s.promotionId, 7).length) s.idleDays = (s.idleDays ?? 0) + Math.min(7, world.day - s.phaseDay);
    else if (daysLeft(world, s) < 0) s.heat = round1(Math.max(0, s.heat - 4));
    if (s.heat <= 10) {
      dropStoryline(world, s, 'The fans lost interest.');
      if (s.promotionId === world.playerPromotionId) {
        addInbox(world, { category: 'show', title: `Fans lost interest: ${storyName(world, s)}`, body: `Nothing happened in "${STORIES[s.kind].name}" for weeks. The story has been dropped.` });
        for (const id of Object.values(s.cast)) { const w = world.wrestlers[id]; if (w) w.morale = clamp(w.morale - 3); }
      }
    }
  }
  for (const p of activePromotions(world)) {
    if (p.id === world.playerPromotionId || p.size === 'local' || !rng.chance(0.12)) continue;
    const want = p.size === 'global' ? 3 : p.size === 'national' ? 2 : 1;
    if (activeStorylines(world, p.id).length >= want) continue;
    // Variety: a kind of story they told in the last few months waits its turn (title chases excepted).
    const recent = new Set(all(world).filter((s) => s.promotionId === p.id && s.kind !== 'title_chase' && world.day - s.startDay < 180).map((s) => s.kind));
    const ideas = storyIdeas(world, p.id).filter((i) => !recent.has(i.kind));
    const kinds = [...new Set(ideas.map((i) => i.kind))];
    if (!kinds.length) continue;
    const kind = kinds[rng.int(0, kinds.length - 1)];
    const pick = ideas.filter((i) => i.kind === kind);
    startStoryline(world, p.id, pick[rng.int(0, pick.length - 1)]);
  }
}

// ------------------------------------------------------------------ ideas

export interface StoryIdea extends StoryCast { why: string }

/** Storylines that would suit the roster right now. */
export function storyIdeas(world: World, pid: string): StoryIdea[] {
  const p = world.promotions[pid];
  const region = p.homeRegion;
  const busy = new Set(activeStorylines(world, pid).flatMap((s) => Object.values(s.cast)));
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, pid) && !w.retired && !busy.has(w.id) && !isInjured(w, world.day));
  const pop = (w: Wrestler) => popularityIn(w, region);
  const top = (w: Wrestler) => w.cardPosition === 'main' || w.cardPosition === 'upper';
  const out: StoryIdea[] = [];
  // A tag team where one partner is hungrier than the other.
  for (const t of teamsIn(world, pid, 'tag')) {
    const [a, b] = t.memberIds.map((id) => world.wrestlers[id]).filter((w) => w && roster.includes(w));
    if (!a || !b) continue;
    const [traitor, hero] = personalityOf(a).ambition >= personalityOf(b).ambition ? [a, b] : [b, a];
    out.push({ kind: 'betrayal', cast: { hero: hero.id, traitor: traitor.id }, why: `${t.name}: ${traitor.name} is the more ambitious one.` });
  }
  // A hot lower-carder and a big name of the same gender.
  for (const u of roster.filter((w) => (w.cardPosition === 'lower' || w.cardPosition === 'mid' || w.cardPosition === 'opener') && w.momentum >= 10).sort((a, b) => b.momentum - a.momentum).slice(0, 2)) {
    const fav = roster.filter((w) => top(w) && w.gender === u.gender && w.alignment !== u.alignment).sort((a, b) => pop(b) - pop(a))[0];
    if (fav) out.push({ kind: 'underdog', cast: { underdog: u.id, favorite: fav.id }, why: `${u.name} is on a roll; ${fav.name} is one of your biggest names.` });
  }
  // Every singles champion needs a challenger.
  for (const t of Object.values(world.titles).filter((t) => t.promotionId === pid && !t.retired && t.holderIds.length === 1 && t.division !== 'tag' && t.division !== 'trios')) {
    const champ = world.wrestlers[t.holderIds[0]];
    if (!champ || !roster.includes(champ)) continue;
    const ch = roster.filter((w) => w !== champ && w.gender === champ.gender && w.alignment !== champ.alignment && !Object.values(world.titles).some((x) => x.holderIds.includes(w.id)))
      .sort((a, b) => pop(b) + b.momentum / 4 - pop(a) - a.momentum / 4)[0];
    if (ch) out.push({ kind: 'title_chase', cast: { challenger: ch.id, champion: champ.id }, titleId: t.id, why: `${ch.name} is the top contender for the ${t.name}.` });
  }
  // A veteran and a young star.
  for (const v of roster.filter((w) => ageOf(w, world.day) >= 35 && top(w)).slice(0, 2)) {
    const r = roster.filter((w) => ageOf(w, world.day) <= 25 && w.gender === v.gender && w.alignment === v.alignment && w !== v).sort((a, b) => b.hidden.potential - a.hidden.potential)[0];
    if (r) out.push({ kind: 'torch', cast: { veteran: v.id, rookie: r.id }, why: `${v.name} has seen it all; ${r.name} is the future.` });
  }
  // A top face and a heel waiting in the wings.
  const victim = roster.filter((w) => top(w) && w.alignment === 'face').sort((a, b) => pop(b) - pop(a))[0];
  const attacker = victim && roster.filter((w) => w !== victim && w.gender === victim.gender && (w.cardPosition === 'upper' || w.cardPosition === 'mid') && w.alignment !== 'face' && relation(world, w.id, victim.id) <= 20)
    .sort((a, b) => pop(b) - pop(a))[0];
  if (victim && attacker) out.push({ kind: 'mystery', cast: { victim: victim.id, attacker: attacker.id }, why: `${victim.name} is your top face; ${attacker.name} could use a big moment.` });
  // Two factions.
  const stables = teamsIn(world, pid, 'stable').filter((t) => !activeStorylines(world, pid).some((s) => s.factions && Object.values(s.factions).includes(t.id)));
  if (stables.length >= 2) {
    const [a, b] = [...stables].sort((x, y) => factionPower(world, y) - factionPower(world, x));
    out.push({ kind: 'faction_war', cast: {}, factions: { a: a.id, b: b.id }, why: `${a.name} and ${b.name} are your two strongest factions.` });
  }
  return out;
}

/** A faction's standing: its leader's pull, the members' average, and how well they gel. */
export function factionPower(world: World, t: { promotionId: string; memberIds: string[]; leaderId?: string; chemistry: number }): number {
  const region = world.promotions[t.promotionId]?.homeRegion;
  const ws = t.memberIds.map((id) => world.wrestlers[id]).filter(Boolean);
  if (!ws.length) return 0;
  const leader = world.wrestlers[t.leaderId ?? ''] ?? ws[0];
  return round1(0.45 * popularityIn(leader, region) + 0.35 * mean(ws.map((w) => popularityIn(w, region))) + 0.2 * t.chemistry);
}

// ------------------------------------------------------------------ booking a phase

/** A segment that delivers the current phase, or why one can't be made. */
export function beatSegment(world: World, s: Storyline, ev: ScheduledEvent, used = new Set<string>()): Segment | string {
  const id = s.phases[s.phase];
  if (!id) return 'This story is over.';
  const need = PHASES[id].need;
  const pool = rosterForEvent(world, ev).filter((w) => !isInjured(w, nightOf(ev)));
  const ok = (wid: string) => pool.some((w) => w.id === wid);
  const pick = (r: string, n = 1) => members(world, s, r).filter(ok).slice(0, n);
  const one = (r: string) => pick(r)[0];
  const cast = new Set(Object.values(s.factions ? {} : s.cast));
  const fodder = (gender: string, n: number, avoid: Set<string>) => pool
    .filter((w) => w.gender === gender && !avoid.has(w.id) && !used.has(w.id) && !cast.has(w.id))
    .sort((a, b) => popularityIn(a, ev.region) - popularityIn(b, ev.region)).slice(0, n).map((w) => w.id);
  const talk = (style: TalkStyle, ps: string[], targets: string[] = [], minutes = 5): TalkSegment => {
    const seg: TalkSegment = { kind: 'promo', style, id: newId(world, 's'), participants: ps, targets, minutes, ...(s.feudId ? { feudId: s.feudId } : {}) };
    // What it's about comes from where these people stand; the phase decides how it ends.
    return withBeats(world, seg, ensureBeats(world, seg, s.promotionId, world.day));
  };
  const match = (sides: string[][], winner: number | null, minutes: number, extra: Partial<MatchSegment> = {}): MatchSegment => ({
    kind: 'match', id: newId(world, 'm'), sides, matchType: sides[0].length >= 3 ? 'six_man' : sides[0].length === 2 ? 'tag' : 'singles', minutes, winner, finish: 'clean', ...extra,
  });
  const missing = (r: string) => `${roleName(world, s, r)} can't work this show.`;
  switch (need.type) {
    case 'team_up': {
      const a = one(need.a), b = one(need.b);
      if (!a) return missing(need.a); if (!b) return missing(need.b);
      const opp = fodder(world.wrestlers[a].gender, 2, new Set([a, b]));
      if (opp.length < 2) return 'Not enough opponents on the roster.';
      return match([[a, b], opp], 0, 10);
    }
    case 'together': {
      const a = one(need.a), b = one(need.b);
      if (!a) return missing(need.a); if (!b) return missing(need.b);
      const friends = id === 'cracks' || id === 'lessons';
      const seg = talk(id === 'challenge' ? 'challenge' : 'faceoff', [a, b], [b], 6);
      // Partners with something eating at them talk, and one of them walks off.
      return friends ? withBeats(world, seg, { open: 'backstage', about: id === 'cracks' ? 'personal' : 'respect', end: id === 'cracks' ? 'walk_off' : 'last_word' }) : seg;
    }
    case 'talk': {
      const a = one(need.who);
      return a ? talk('promo', [a], undefined, 4) : missing(need.who);
    }
    case 'attack': {
      const by = pick(need.by, s.factions ? 3 : 1), on = pick(need.on, s.factions ? 3 : 1);
      if (!by.length) return missing(need.by); if (!on.length) return missing(need.on);
      const allied = by.some((x) => on.some((y) => tagTeamOf(world, x)?.memberIds.includes(y) || stableOf(world, x)?.memberIds.includes(y) || relation(world, x, y) >= 35));
      return talk(allied ? 'betrayal' : 'attack', [...by, ...on], on, 3);
    }
    case 'win': {
      const a = one(need.who);
      if (!a) return missing(need.who);
      const opp = fodder(world.wrestlers[a].gender, 1, new Set([a, ...members(world, s, need.notAgainst ?? '')]));
      return opp.length ? match([[a], opp], 0, 8) : 'No opponent available.';
    }
    case 'beat': {
      const a = one(need.who), b = one(need.over);
      if (!a) return missing(need.who); if (!b) return missing(need.over);
      return match([[a], [b]], 0, 12);
    }
    case 'clash': {
      const n = need.minSide ?? 1;
      const a = pick(need.a, n), b = pick(need.b, n);
      if (a.length < n) return n > 1 ? `${roleName(world, s, need.a)} need ${n} fit members.` : missing(need.a);
      if (b.length < n) return n > 1 ? `${roleName(world, s, need.b)} need ${n} fit members.` : missing(need.b);
      const last = s.phase === s.phases.length - 1;
      return match([a, b], 0, last ? 15 : 10, { ...(need.title && s.titleId ? { titleId: s.titleId } : {}), ...(last && s.feudId ? { blowoff: true, feudId: s.feudId } : {}), ...(n >= 3 ? { matchType: n >= 4 ? 'elimination' : 'six_man' } : {}) });
    }
  }
}

/** Put the current phase on an upcoming show: before the main event. */
export function bookBeat(world: World, s: Storyline, ev: ScheduledEvent): string | undefined {
  if (ev.result) return 'That show already happened.';
  if (ev.taped) return 'That episode is already recorded.';
  const card = (ev.card ??= []);
  if (card.some((seg) => delivers(world, s, PHASES[s.phases[s.phase]].need, seg))) return 'That show already has it.';
  const used = new Set(card.flatMap((x) => (x.kind === 'match' ? x.sides.flat() : x.participants)));
  const seg = beatSegment(world, s, ev, used);
  if (typeof seg === 'string') return seg;
  const ids = seg.kind === 'match' ? seg.sides.flat() : seg.participants;
  const clash = ids.find((id) => used.has(id));
  if (clash) return `${world.wrestlers[clash].name} is already on that card.`;
  card.splice(Math.max(0, card.length - 1), 0, seg);
  return undefined;
}

/** AI companies (and the assistant) work the current phase of their stories into a card. */
export function aiStoryBeats(world: World, ev: ScheduledEvent) {
  if (ev.kind === 'house_show' || !ev.card) return;
  let card: Segment[] = ev.card;
  for (const s of activeStorylines(world, ev.promotionId)) {
    const id = s.phases[s.phase];
    if (!id || card.some((seg) => delivers(world, s, PHASES[id].need, seg))) continue;
    // Big payoffs wait for a special when one is near; the build happens on TV.
    const last = s.phase === s.phases.length - 1;
    if (last && ev.kind !== 'special' && world.day - s.phaseDay < 28) continue;
    const used = new Set(card.flatMap((x) => (x.kind === 'match' ? x.sides.flat() : x.participants)));
    // Free the cast from whatever filler they were on.
    const castIds = new Set(s.factions ? [] : Object.values(s.cast));
    const blocking: Segment[] = card.filter((x) => !(x.kind === 'match' && (x.titleId || x.feudId)) && (x.kind === 'match' ? x.sides.flat() : x.participants).some((pid) => castIds.has(pid)));
    for (const b of blocking) for (const pid of b.kind === 'match' ? b.sides.flat() : b.participants) used.delete(pid);
    const seg = beatSegment(world, s, ev, used);
    if (typeof seg === 'string') continue;
    const ids = seg.kind === 'match' ? seg.sides.flat() : seg.participants;
    if (ids.some((pid) => used.has(pid))) continue;
    card = card.filter((x) => !blocking.includes(x));
    // Swap out the shortest filler so the show keeps its length.
    const filler = card.map((x, i) => ({ x, i })).filter(({ x, i }) => i < card.length - 1 && !(x.kind === 'match' && (x.titleId || x.feudId || x.dark)) && !(x.kind !== 'match' && x.feudId))
      .sort((a, b) => a.x.minutes - b.x.minutes)[0];
    if (filler && blocking.length === 0) card.splice(filler.i, 1);
    const at = seg.kind === 'match' && last ? card.length : Math.max(0, card.length - 1);
    card.splice(at, 0, seg);
  }
  ev.card = card;
}
