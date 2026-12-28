import { eventsBetween } from './eventindex';
import { answerSponsorMessage } from './sponsors';
import { relationFactors } from './relationships';
import type { Attributes, CareerStats, InboxMessage, Personality, Promise_, Wrestler, World } from './types';
import { hashString } from './rng';
import { answerTitle } from './titles';
import { answerFollowUp } from './promote';
import { answerRetirement } from './retirement';
import { answerTeam } from './teams';
import { STYLE_BIAS } from './generate/wrestler';
import { askingSalary, formatMoney } from './economy';
import { addInbox } from './inbox';
import { inRingRating, overallRating } from './ratings/wrestler';
import { clamp, round1 } from './util';
import { answerIncident } from './incidents';
import { worksFor } from './deals';

/**
 * PEOPLE
 * ------
 * Personality, happiness and development. Everything here is deterministic:
 * personality comes from a hash of the wrestler id, and the weekly checks use
 * a hash of the day, so the main simulation RNG is never touched.
 */

const unit = (s: string) => (hashString(s) % 100000) / 100000;

/** Personality traits, stable for a given wrestler (works for old saves too). */
export function personalityFor(w: Wrestler): Personality {
  const trait = (salt: string, centre: number, spread = 34) => {
    const z = unit(`${w.id}:${salt}:a`) + unit(`${w.id}:${salt}:b`) + unit(`${w.id}:${salt}:c`) - 1.5; // ~N(0, 0.5)
    return Math.round(clamp(centre + z * spread * 2, 5, 99));
  };
  return {
    ambition: trait('ambition', 42 + w.hidden.ego * 0.25),
    loyalty: trait('loyalty', 62 + (w.hidden.professionalism - w.hidden.ego) * 0.2),
    temperament: trait('temperament', 40 + w.hidden.ego * 0.2 - w.hidden.professionalism * 0.1),
    wildness: trait('wildness', 34 + w.hidden.ego * 0.15 - w.hidden.professionalism * 0.25, 30),
  };
}

export function emptyStats(): CareerStats {
  return {
    matches: 0, wins: 0, losses: 0, draws: 0, talks: 0, mainEvents: 0, titleWins: 0, titleMatches: 0,
    ratingSum: 0, best: 0, form: [], last: [], appearanceDays: [], mainEventDays: [], history: [],
  };
}

/** Fill in personality and stats for wrestlers that don't have them yet. */
export function ensurePeople(world: World) {
  for (const w of Object.values(world.wrestlers)) {
    w.personality ??= personalityFor(w);
    w.personality.wildness ??= personalityFor(w).wildness;
    w.stats ??= emptyStats();
    w.stats.history ??= [];
    w.attrHistory ??= [{ day: world.day, attrs: { ...w.attrs } }];
  }
}

/**
 * Change in each attribute over about the last month (TEW-style arrows): against the newest
 * snapshot at least four weeks old, or the oldest one early in a save.
 */
export function attrTrend(world: World, w: Wrestler): { attrs: Partial<Record<keyof Attributes, number>>; ovr: number } {
  const snaps = w.attrHistory ?? [];
  const base = [...snaps].reverse().find((x) => world.day - x.day >= 28) ?? snaps[0];
  if (!base) return { attrs: {}, ovr: 0 };
  const attrs: Partial<Record<keyof Attributes, number>> = {};
  for (const k of Object.keys(w.attrs) as (keyof Attributes)[]) {
    const d = w.attrs[k] - (base.attrs[k] ?? w.attrs[k]);
    if (d) attrs[k] = d;
  }
  return { attrs, ovr: round1(overallRating(w.attrs) - overallRating(base.attrs)) };
}

export function stats(w: Wrestler): CareerStats {
  return (w.stats ??= emptyStats());
}

export function ageOf(w: Wrestler, day: number) {
  return Math.floor((day - w.birthDay) / 365.25);
}

const push = <T>(xs: T[], v: T, max: number) => {
  xs.push(v);
  if (xs.length > max) xs.splice(0, xs.length - max);
};

// ---------------------------------------------------------------- development

export const IN_RING: (keyof Attributes)[] = ['technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety', 'stamina'];
export const TALK: (keyof Attributes)[] = ['mic', 'charisma', 'acting'];
const PHYSICAL: (keyof Attributes)[] = ['stamina', 'agility', 'aerial', 'strength', 'toughness'];

/** How fast someone learns at a given age. */
export function youth(age: number) {
  return age <= 23 ? 1.5 : age <= 27 ? 1.2 : age <= 31 ? 0.85 : age <= 35 ? 0.5 : 0.25;
}

/** Ceiling for an attribute: potential, shifted by the wrestler's style. */
export function attributeCeiling(w: Wrestler, k: keyof Attributes) {
  return clamp(w.hidden.potential + (STYLE_BIAS[w.style][k] ?? 0), 10, 99);
}

export function grow(w: Wrestler, k: keyof Attributes, amount: number) {
  w.growth ??= {};
  let g = (w.growth[k] ?? 0) + amount;
  while (g >= 1) {
    if (w.attrs[k] >= 99) { g = 0; break; }
    w.attrs[k]++;
    g -= 1;
  }
  while (g <= -1) {
    if (w.attrs[k] <= 1) { g = 0; break; }
    w.attrs[k]--;
    g += 1;
  }
  w.growth[k] = Math.round(g * 1000) / 1000;
}

export function learn(w: Wrestler, keys: (keyof Attributes)[], base: number, day: number) {
  const f = base * youth(ageOf(w, day)) * (0.7 + w.hidden.professionalism / 200) * ((w.mentoredUntil ?? -1) > day ? 1.5 : 1);
  for (const k of keys) {
    const room = clamp((attributeCeiling(w, k) - w.attrs[k]) / 15, 0, 1);
    if (room > 0) grow(w, k, f * room);
  }
}

export interface MatchRecord {
  rating: number;
  result: 'W' | 'L' | 'D' | null;
  main: boolean;
  minutes: number;
  opponents: Wrestler[];
  titleMatch: boolean;
  wonTitle: boolean;
}

/** Book-keeping and learning after a match. */
export function afterMatch(world: World, w: Wrestler, m: MatchRecord) {
  const s = stats(w);
  s.matches++;
  if (m.result === 'W') s.wins++;
  else if (m.result === 'L') s.losses++;
  else s.draws++;
  if (m.main) { s.mainEvents++; push(s.mainEventDays, world.day, 10); }
  if (m.titleMatch) s.titleMatches++;
  if (m.wonTitle) s.titleWins++;
  s.ratingSum += m.rating;
  s.best = Math.max(s.best, m.rating);
  push(s.form, m.rating, 5);
  push(s.last, m.result ?? 'D', 5);
  push(s.appearanceDays, world.day, 12);

  // Learning: longer, better matches against better workers teach more.
  const mine = inRingRating(w.attrs);
  const opp = m.opponents.length ? Math.max(...m.opponents.map((o) => inRingRating(o.attrs))) : mine;
  const teacher = 1 + clamp((opp - mine) / 40, -0.3, 0.6);
  const quality = 0.6 + m.rating / 100;
  const length = clamp(m.minutes / 12, 0.4, 1.5);
  learn(w, IN_RING, 0.2 * teacher * quality * length, world.day);
  // Agility and strength come from the gym, a little from the ring.
  learn(w, ['agility', 'strength', 'toughness'], 0.05 * length, world.day);
  // Big stages make stars.
  if (m.main) learn(w, ['starQuality', 'charisma'], 0.12 * quality, world.day);
  if (m.wonTitle) learn(w, ['starQuality'], 1.2, world.day);
}

/** Book-keeping and learning after a promo or angle. */
export function afterTalk(world: World, w: Wrestler, rating: number) {
  const s = stats(w);
  s.talks++;
  push(s.appearanceDays, world.day, 12);
  learn(w, TALK, 0.25 * (0.6 + rating / 100), world.day);
  learn(w, ['starQuality'], 0.03, world.day);
}

/** Weekly: age catches up with everyone, snapshots for the chart. Card positions are re-ranked in cardpos.ts. */
function weeklyBody(world: World, w: Wrestler) {
  const age = ageOf(w, world.day);
  if (age >= 33) {
    const rate = (age - 32) * 0.007 * (1.3 - w.attrs.toughness / 200);
    for (const k of PHYSICAL) grow(w, k, -rate);
  }
  // Slow, steady experience for everyone under contract even without matches.
  if (w.contract && !w.injuredUntil) learn(w, ['psychology', 'safety'], 0.015, world.day);
  // Young free agents keep working the indies and get better, more slowly than under contract.
  else if (!w.contract && age < 30) {
    const k = [...IN_RING, ...TALK];
    const i = Math.abs(Math.floor(world.day / 7) + w.birthDay);
    learn(w, [k[i % k.length], k[(i + 5) % k.length]], 0.25, world.day);
  }

  const s = stats(w);
  const home = homeRegionOf(world, w);
  const lastSnap = s.history[s.history.length - 1];
  if (!lastSnap || world.day - lastSnap.day >= 28) {
    push(s.history, { day: world.day, ovr: round1(overallRating(w.attrs)), pop: round1(w.popularity[home]) }, 26);
  }
  const lastAttrs = w.attrHistory?.[w.attrHistory.length - 1];
  if (!lastAttrs || world.day - lastAttrs.day >= 28) push((w.attrHistory ??= []), { day: world.day, attrs: { ...w.attrs } }, 4);

}

/** The region a wrestler's popularity is judged in: their promotion's home, or their own. */
export function homeRegionOf(world: World, w: Wrestler) {
  return (w.contract && world.promotions[w.contract.promotionId]?.homeRegion) || w.nationality;
}

// ---------------------------------------------------------------- happiness

/** How much more (or less) than the roster average a spot expects to be used. */
const USAGE_SHARE: Record<Wrestler['cardPosition'], number> = {
  main: 1.5, upper: 1.3, mid: 1.05, lower: 0.85, opener: 0.7, jobber: 0.5,
};

interface Usage { shows: number; average: number }

/** Shows run and average appearances per healthy wrestler over the last 4 weeks, per promotion. */
function promotionUsage(world: World, since: number): Record<string, Usage> {
  const out: Record<string, Usage> = {};
  for (const e of eventsBetween(world, since, world.day - 1)) {
    if (e.result) (out[e.promotionId] ??= { shows: 0, average: 0 }).shows++;
  }
  const apps: Record<string, { n: number; people: number }> = {};
  for (const w of Object.values(world.wrestlers)) {
    if (!w.contract || w.injuredUntil !== undefined) continue;
    const a = (apps[w.contract.promotionId] ??= { n: 0, people: 0 });
    a.people++;
    a.n += (w.stats?.appearanceDays ?? []).filter((d) => d >= since).length;
  }
  for (const [pid, u] of Object.entries(out)) u.average = apps[pid] ? apps[pid].n / Math.max(1, apps[pid].people) : 0;
  return out;
}

function holdsTitle(world: World, w: Wrestler) {
  return Object.values(world.titles).some((t) => t.holderIds.includes(w.id));
}

function inFeud(world: World, w: Wrestler) {
  return Object.values(world.feuds).some((f) => !f.endedDay && (f.sideA.includes(w.id) || f.sideB.includes(w.id)));
}

export function computeHappiness(world: World, w: Wrestler, usage: Record<string, Usage>) {
  const p = personalityOf(w);
  const s = stats(w);
  const c = w.contract!;
  const factors: { label: string; value: number }[] = [];
  const add = (label: string, value: number) => { if (Math.abs(value) >= 0.5) factors.push({ label, value: Math.round(value) }); };

  // Usage: are they on the shows as much as their spot deserves?
  const u = usage[c.promotionId];
  const injured = w.injuredUntil !== undefined;
  if (!injured && u && u.shows > 0) {
    const expected = clamp(u.average * USAGE_SHARE[w.cardPosition], 1, u.shows);
    const got = s.appearanceDays.filter((d) => d >= world.day - 28).length;
    const ratio = got / expected;
    const v = ratio >= 1 ? Math.min(6, (ratio - 1) * 8 + 3) : -(1 - ratio) * 18;
    add(ratio >= 1 ? 'Getting plenty of TV time' : ratio < 0.4 ? 'Barely being used' : 'Wants to be used more', v * (0.6 + p.ambition / 100));
  }
  // Push: big names want the top of the card.
  if (!injured && (w.cardPosition === 'main' || w.cardPosition === 'upper')) {
    const recentMain = s.mainEventDays.some((d) => d >= world.day - 56);
    if (recentMain) add('Main-eventing', 6);
    else if (w.cardPosition === 'main') add('No main events lately', -10 * (0.5 + p.ambition / 100));
  }
  // Winning and losing.
  const wins = s.last.filter((r) => r === 'W').length;
  const losses = s.last.filter((r) => r === 'L').length;
  if (s.last.length >= 3) add(wins >= losses ? 'Winning matches' : 'Losing too often', (wins - losses) * 2.2 * (0.5 + w.hidden.ego / 100));
  if (holdsTitle(world, w)) add('Holding a title', 10);
  if (inFeud(world, w)) add('In a storyline', 4);
  // Pay compared with what they could ask for.
  const promo = world.promotions[c.promotionId];
  if (promo) {
    const ask = askingSalary(w, promo.size, promo.homeRegion) * (c.type === 'per_appearance' ? 0.6 : 1);
    const ratio = c.amount / Math.max(50, ask);
    if (ratio < 0.85) add('Feels underpaid', -Math.min(10, (0.85 - ratio) * 25));
    else if (ratio > 1.15) add('Well paid', Math.min(6, (ratio - 1.15) * 15 + 2));
  }
  add(w.momentum >= 0 ? 'Riding momentum' : 'Cold streak', clamp(w.momentum / 8, -6, 6));
  if (w.promise) add('Waiting on a promise', 3);
  if (w.brokenPromiseDay !== undefined && world.day - w.brokenPromiseDay < 84)
    add('Broken promise', -18 * (1 - (world.day - w.brokenPromiseDay) / 84));
  if (injured) add('Injured', -4);

  for (const f of relationFactors(world, w)) add(f.label, f.value);
  const base = 60 + (p.loyalty - 50) / 6;
  const target = clamp(base + factors.reduce((a, f) => a + f.value, 0), 3, 99);
  factors.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return { target: Math.round(target), factors };
}

export function personalityOf(w: Wrestler): Personality {
  return (w.personality ??= personalityFor(w));
}

export function moraleLabel(m: number) {
  return m >= 80 ? 'Delighted' : m >= 65 ? 'Happy' : m >= 50 ? 'Content' : m >= 35 ? 'Unhappy' : m >= 20 ? 'Frustrated' : 'Furious';
}

// ---------------------------------------------------------------- promises & conversations

const PROMISES: Record<Promise_['kind'], { needed: number; days: number; text: string }> = {
  usage: { needed: 3, days: 28, text: 'more TV time' },
  push: { needed: 1, days: 42, text: 'a main event' },
  title_shot: { needed: 1, days: 56, text: 'a title match' },
  wins: { needed: 2, days: 35, text: 'some wins' },
};

function promiseCounter(w: Wrestler, kind: Promise_['kind']) {
  const s = stats(w);
  return kind === 'usage' ? s.matches + s.talks : kind === 'push' ? s.mainEvents : kind === 'title_shot' ? s.titleMatches : s.wins;
}

export function promiseText(p: Promise_) {
  return PROMISES[p.kind].text;
}

export function promiseProgress(w: Wrestler) {
  if (!w.promise) return undefined;
  return { done: promiseCounter(w, w.promise.kind) - w.promise.base, needed: w.promise.needed, dueDay: w.promise.dueDay };
}

export function makePromise(world: World, w: Wrestler, kind: Promise_['kind']) {
  const d = PROMISES[kind];
  w.promise = { kind, base: promiseCounter(w, kind), madeDay: world.day, dueDay: world.day + d.days, needed: d.needed };
}

type Topic = 'usage' | 'push' | 'pay' | 'losing' | 'title_shot';

const OPENERS: Record<Topic, string[]> = {
  usage: [
    "I didn't sign here to sit in catering. I've been on {n} of the last {shows} shows.",
    "I'm getting rusty. {n} appearances in a month isn't a career, it's a hobby.",
    "People keep asking me if I got released. I've been on {n} shows in four weeks.",
    "I'm ready, I'm healthy, and I'm watching from the back. Put me on the show.",
  ],
  push: [
    "I'm one of the most over people on this roster and I haven't main-evented in two months.",
    "The fans are chanting my name in the opening match. You see it, right?",
    "I'm tired of setting the table for other people. I want the last match of the night.",
  ],
  pay: [
    "I've seen what other people are making. I'm on {pay} and I'm worth more than that.",
    "My phone's been ringing. Other offices think I'm worth more than {pay}.",
    "I love it here, but {pay} doesn't reflect what I bring to the shows.",
  ],
  losing: [
    "I've lost {losses} of my last {total}. Nobody's going to believe in me if I keep eating pins.",
    "Every week I'm the one staring at the lights. How am I supposed to get over like this?",
    "If you want me to be taken seriously, I need to win a match once in a while.",
  ],
  title_shot: [
    "I'm on a roll and the crowd is with me. I want a shot at the {title}.",
    "Nobody's hotter than me right now. Give me the {title} match and I'll deliver.",
    "I've earned it. Put me in a match for the {title}.",
  ],
};

const TOPIC_TITLES: Record<Topic, string> = {
  usage: 'wants more TV time',
  push: 'wants a bigger push',
  pay: 'wants a raise',
  losing: 'is tired of losing',
  title_shot: 'wants a title shot',
};

function actionsFor(topic: Topic) {
  switch (topic) {
    case 'usage': return [{ id: 'promise_usage', label: 'Promise more TV time' }, { id: 'reassure', label: 'Ask them to be patient' }, { id: 'dismiss', label: 'Tell them to earn it' }];
    case 'push': return [{ id: 'promise_push', label: 'Promise a main event' }, { id: 'reassure', label: 'Ask them to be patient' }, { id: 'dismiss', label: 'Say the card is set' }];
    case 'pay': return [{ id: 'raise', label: 'Give a 15% raise' }, { id: 'reassure', label: 'Promise to revisit it' }, { id: 'dismiss', label: 'Say no' }];
    case 'losing': return [{ id: 'promise_wins', label: 'Promise some wins' }, { id: 'reassure', label: 'Explain the plan' }, { id: 'dismiss', label: 'Say it is business' }];
    case 'title_shot': return [{ id: 'promise_title', label: 'Promise a title match' }, { id: 'later', label: 'Not yet' }, { id: 'dismiss', label: 'Say no' }];
  }
}

function fillText(t: string, vars: Record<string, string | number>) {
  return t.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

function raiseTopic(world: World, w: Wrestler, topic: Topic, vars: Record<string, string | number>) {
  const lines = OPENERS[topic];
  const line = lines[hashString(`${w.id}:${world.day}:${topic}`) % lines.length];
  const p = personalityOf(w);
  const tone = p.temperament >= 70 ? "They were shouting by the end of it." : p.temperament <= 30 ? 'They were calm about it, but they meant it.' : '';
  addInbox(world, {
    category: 'roster',
    title: `${w.name} ${TOPIC_TITLES[topic]}`,
    body: [`"${fillText(line, vars)}"`, tone, `Morale: ${moraleLabel(w.morale)} (${Math.round(w.morale)}).`].filter(Boolean).join('\n'),
    ref: { type: 'wrestler', id: w.id },
    actions: actionsFor(topic),
    topic,
  });
  w.lastComplaintDay = world.day;
}

/** The player's reply to a conversation in the inbox. Returns a one-line outcome. */
export function answerInbox(world: World, msgId: string, actionId: string): string {
  const msg = world.inbox.find((m) => m.id === msgId);
  if (msg?.topic?.startsWith('incident:')) return answerIncident(world, msg, actionId);
  if (msg && !msg.answered && msg.topic?.startsWith('sponsor:')) {
    msg.answered = actionId;
    msg.read = true;
    return answerSponsorMessage(world, msg.topic, actionId);
  }
  if (msg && !msg.answered && msg.topic?.startsWith('team:')) {
    msg.answered = actionId;
    msg.read = true;
    return answerTeam(world, msg.topic, actionId);
  }
  if (msg && !msg.answered && msg.topic?.startsWith('retire:')) {
    msg.answered = actionId;
    msg.read = true;
    return answerRetirement(world, msg.topic, actionId);
  }
  if (msg && !msg.answered && msg.topic?.startsWith('followup:')) {
    msg.answered = actionId;
    msg.read = true;
    return answerFollowUp(world, msg.topic, actionId).text;
  }
  if (msg && !msg.answered && /^(title|unify|vacant):/.test(msg.topic ?? '')) {
    msg.answered = actionId;
    msg.read = true;
    return answerTitle(world, msg.topic!, actionId);
  }
  if (!msg || msg.answered || msg.ref?.type !== 'wrestler') return '';
  const w = world.wrestlers[msg.ref.id];
  if (!w) return '';
  const p = personalityOf(w);
  msg.answered = actionId;
  msg.read = true;
  let delta = 0;
  let outcome = '';
  switch (actionId) {
    case 'promise_usage': makePromise(world, w, 'usage'); delta = 8; outcome = `${w.name} expects at least 3 appearances in the next 4 weeks.`; break;
    case 'promise_push': makePromise(world, w, 'push'); delta = 10; outcome = `${w.name} expects to main-event within 6 weeks.`; break;
    case 'promise_title': makePromise(world, w, 'title_shot'); delta = 10; outcome = `${w.name} expects a title match within 8 weeks.`; break;
    case 'promise_wins': makePromise(world, w, 'wins'); delta = 8; outcome = `${w.name} expects 2 wins in the next 5 weeks.`; break;
    case 'raise': {
      if (w.contract) w.contract.amount = Math.round((w.contract.amount * 1.15) / 50) * 50 || w.contract.amount + 50;
      delta = 14;
      outcome = `${w.name} now earns ${formatMoney(w.contract?.amount ?? 0)} ${w.contract?.type === 'written' ? 'a week' : 'per appearance'}.`;
      break;
    }
    case 'reassure':
      delta = p.loyalty >= 60 ? 5 : w.hidden.professionalism >= 60 ? 2 : -3;
      outcome = delta > 0 ? `${w.name} will give it some time.` : `${w.name} has heard that before.`;
      break;
    case 'later':
      delta = p.ambition >= 70 ? -4 : 0;
      outcome = delta < 0 ? `${w.name} isn't happy to wait.` : `${w.name} will keep working toward it.`;
      break;
    case 'dismiss':
      delta = w.hidden.professionalism >= 70 ? -3 : -(6 + w.hidden.ego / 10);
      outcome = delta > -4 ? `${w.name} took it professionally.` : `${w.name} left the office angry.`;
      break;
  }
  w.morale = clamp(w.morale + delta);
  return outcome;
}

/** Does an inbox message still need an answer? */
export function needsAnswer(m: InboxMessage) {
  return Boolean(m.actions?.length && !m.answered);
}

function checkPromise(world: World, w: Wrestler) {
  const pr = w.promise;
  if (!pr) return;
  const done = promiseCounter(w, pr.kind) - pr.base;
  const mine = worksFor(w, world.playerPromotionId);
  if (done >= pr.needed) {
    w.morale = clamp(w.morale + 10);
    delete w.promise;
    if (mine) addInbox(world, { category: 'roster', title: `${w.name}: promise kept`, body: `You gave ${w.name} ${PROMISES[pr.kind].text}, as promised. They appreciate it.`, ref: { type: 'wrestler', id: w.id } });
  } else if (world.day >= pr.dueDay) {
    w.morale = clamp(w.morale - 20);
    w.brokenPromiseDay = world.day;
    delete w.promise;
    if (mine) addInbox(world, { category: 'roster', title: `${w.name} feels lied to`, body: `You promised ${w.name} ${PROMISES[pr.kind].text} and didn't deliver. Their morale took a big hit.`, ref: { type: 'wrestler', id: w.id } });
  }
}

/** Weekly people upkeep: aging, morale, promises, complaints, development report. */
export function weeklyPeople(world: World) {
  ensurePeople(world);
  const usage = promotionUsage(world, world.day - 28);
  const me = world.playerPromotionId;
  let talked = false;
  for (const w of Object.values(world.wrestlers)) {
    if (w.retired) continue;
    weeklyBody(world, w);
    if (!w.contract) { w.morale = clamp(w.morale + (60 - w.morale) * 0.2); delete w.happiness; continue; }
    checkPromise(world, w);
    const h = computeHappiness(world, w, usage);
    w.happiness = h;
    const p = personalityOf(w);
    w.morale = round1(clamp(w.morale + (h.target - w.morale) * (0.22 + p.temperament / 450)));

    // At most one new conversation a week, so the inbox doesn't turn into a complaints desk.
    if (w.contract.promotionId !== me || w.promise || talked) continue;
    const quiet = w.lastComplaintDay === undefined || world.day - w.lastComplaintDay >= 49;
    if (!quiet) continue;
    const roll = unit(`${w.id}:talk:${world.day}`);
    const s = stats(w);
    if (w.morale < 42 && roll < 0.2 + p.temperament / 300) {
      const worst = h.factors.filter((f) => f.value < 0)[0];
      const topic: Topic | undefined = !worst ? undefined
        : worst.label.includes('used') ? 'usage'
          : worst.label.includes('main event') ? 'push'
            : worst.label.includes('paid') ? 'pay'
              : worst.label.includes('Losing') ? 'losing'
                : undefined;
      if (topic) {
        const got = s.appearanceDays.filter((d) => d >= world.day - 28).length;
        const total = s.last.length;
        talked = true;
        raiseTopic(world, w, topic, {
          n: got, shows: usage[me]?.shows ?? 0, pay: formatMoney(w.contract.amount), losses: s.last.filter((r) => r === 'L').length, total,
        });
      }
    } else if (w.morale >= 58 && p.ambition >= 62 && w.momentum >= 15 && roll < 0.18) {
      const title = Object.values(world.titles)
        .filter((t) => t.promotionId === me && !t.holderIds.includes(w.id) && t.division !== 'tag' && t.division !== 'trios'
          && (t.division !== 'women' || w.gender === 'female') && (t.division === 'women' || w.gender === 'male' || t.division !== 'world'))
        .sort((a, b) => b.prestige - a.prestige)
        .find((t) => (t.division === 'world' ? w.cardPosition === 'main' || w.cardPosition === 'upper' : true));
      if (title) { talked = true; raiseTopic(world, w, 'title_shot', { title: title.name }); }
    }
  }
  monthlyReport(world);
}

function monthlyReport(world: World) {
  const p = world.promotions[world.playerPromotionId];
  const last = p.lastDevReportDay ?? -999;
  if (world.day - last < 28) return;
  p.lastDevReportDay = world.day;
  if (last < 0) return; // first month: nothing to compare yet
  const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, p.id));
  const changes = roster
    .map((w) => {
      const h = stats(w).history;
      const prev = h.length >= 2 ? h[h.length - 2] : undefined;
      return prev ? { w, ovr: overallRating(w.attrs) - prev.ovr, pop: w.popularity[p.homeRegion] - prev.pop } : undefined;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const up = changes.filter((c) => c.ovr >= 0.5).sort((a, b) => b.ovr - a.ovr).slice(0, 5);
  const down = changes.filter((c) => c.ovr <= -0.5).sort((a, b) => a.ovr - b.ovr).slice(0, 3);
  const unhappy = roster.filter((w) => w.morale < 40).sort((a, b) => a.morale - b.morale).slice(0, 4);
  if (!up.length && !down.length && !unhappy.length) return;
  const fmt = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(1);
  addInbox(world, {
    category: 'roster',
    title: 'Monthly roster report',
    body: [
      up.length ? 'Improving:\n' + up.map((c) => `  ${c.w.name}  OVR ${fmt(c.ovr)}, popularity ${fmt(c.pop)}`).join('\n') : '',
      down.length ? 'Slipping:\n' + down.map((c) => `  ${c.w.name}  OVR ${fmt(c.ovr)}`).join('\n') : '',
      unhappy.length ? 'Unhappy:\n' + unhappy.map((w) => `  ${w.name}  ${moraleLabel(w.morale)} (${Math.round(w.morale)})${w.happiness?.factors[0] ? ', ' + w.happiness.factors[0].label.toLowerCase() : ''}`).join('\n') : '',
    ].filter(Boolean).join('\n\n'),
  });
}

/** Will an unhappy wrestler walk when the deal ends? */
export function wantsToLeave(w: Wrestler) {
  const p = personalityOf(w);
  return w.morale < 30 && p.loyalty < 55;
}
