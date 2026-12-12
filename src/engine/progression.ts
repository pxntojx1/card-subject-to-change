// Goals and progression: the owner's objectives and confidence, growing from a
// local promotion to a global one, and the year-end awards.
// Everything runs from the weekly upkeep and never touches the simulation RNG.

import type { Award, Objective, ObjectiveKind, Promotion, PromotionSize, RegionId, VenueSize, World, Wrestler } from './types';
import { Rng, hashString } from './rng';
import { addInbox } from './inbox';
import { dateOf } from './calendar';
import { formatMoney } from './economy';
import { regionName, REGION_IDS } from './regions';
import { incidentPost } from './social';
import { clamp, mean, newId, round1 } from './util';

export const QUARTER = 91;
export const FIRED_AT = 10;

const SIZE_LABEL: Record<PromotionSize, string> = { local: 'Local', regional: 'Regional', national: 'National', global: 'Global' };
export const sizeLabel = (s: PromotionSize) => SIZE_LABEL[s];

/** What it takes to grow to the next size. */
export const GROWTH: Record<Exclude<PromotionSize, 'global'>, { next: PromotionSize; homePop: number; otherRegions: number; otherPop: number; money: number }> = {
  local: { next: 'regional', homePop: 40, otherRegions: 0, otherPop: 0, money: 150_000 },
  regional: { next: 'national', homePop: 58, otherRegions: 1, otherPop: 25, money: 1_500_000 },
  national: { next: 'global', homePop: 78, otherRegions: 3, otherPop: 35, money: 15_000_000 },
};
const CONFIDENCE_TO_GROW = 50;

const REWARD: Record<PromotionSize, number> = { local: 10_000, regional: 40_000, national: 300_000, global: 1_500_000 };
const PROFIT: Record<PromotionSize, number> = { local: 15_000, regional: 60_000, national: 600_000, global: 3_000_000 };
const SHOW_BAR: Record<PromotionSize, number> = { local: 50, regional: 55, national: 62, global: 68 };
const MATCH_BAR: Record<PromotionSize, number> = { local: 65, regional: 70, national: 75, global: 80 };
const POP_GAIN: Record<PromotionSize, number> = { local: 2, regional: 1.5, national: 1, global: 0.5 };

const me = (world: World) => world.promotions[world.playerPromotionId];
const roster = (world: World, pid: string) => Object.values(world.wrestlers).filter((w) => w.contract?.promotionId === pid && !w.retired);
const hasTv = (world: World, pid: string) => Object.values(world.tvContracts).some((c) => c.promotionId === pid && c.endDay > world.day);
const bestOtherRegion = (p: Promotion): RegionId =>
  REGION_IDS.filter((r) => r !== p.homeRegion).sort((a, b) => p.popularity[b] - p.popularity[a])[0];

// ------------------------------------------------------------------ objectives

function makeObjective(world: World, kind: ObjectiveKind, p: Promotion): Objective {
  const start = world.day;
  const due = world.day + QUARTER;
  const base = { id: newId(world, 'o'), kind, startDay: start, dueDay: due, status: 'active' as const, reward: REWARD[p.size] };
  switch (kind) {
    case 'popularity': {
      const target = Math.min(95, Math.ceil(p.popularity[p.homeRegion] + POP_GAIN[p.size]));
      return { ...base, target, base: p.popularity[p.homeRegion], region: p.homeRegion, text: `Reach ${target} popularity in ${regionName(p.homeRegion)}` };
    }
    case 'expand': {
      const r = bestOtherRegion(p);
      const target = Math.min(90, Math.round(p.popularity[r] + 4));
      return { ...base, target, base: p.popularity[r], region: r, text: `Grow to ${target} popularity in ${regionName(r)}` };
    }
    case 'profit': {
      const target = Math.round(p.money + PROFIT[p.size]);
      return { ...base, target, base: p.money, text: `Have ${formatMoney(target)} in the bank (+${formatMoney(PROFIT[p.size])})` };
    }
    case 'great_show': return { ...base, target: SHOW_BAR[p.size], text: `Run a show rated ${SHOW_BAR[p.size]} or better` };
    case 'great_match': return { ...base, target: MATCH_BAR[p.size], text: `Put on a match rated ${MATCH_BAR[p.size]} or better` };
    case 'morale': return { ...base, target: 50, text: 'Keep average roster morale at 50 or more' };
    case 'tv': return { ...base, target: 1, text: 'Land a TV deal' };
    case 'media': return { ...base, target: 1, text: 'Keep every promise you make to the press' };
  }
}

/** A fresh set of three objectives for the quarter. */
function setObjectives(world: World) {
  const p = me(world);
  const board = world.board!;
  const rng = new Rng(hashString(`${world.seed}:objectives:${world.day}`));
  const pool: [ObjectiveKind, number][] = [['profit', 3], ['great_show', 3], ['great_match', 2], ['morale', 2], ['expand', p.size === 'local' ? 0 : 2], ['tv', hasTv(world, p.id) ? 0 : 2], ['media', (world.mediaPromises ?? []).some((m) => m.status === 'open') ? 2 : 0]];
  const picks: ObjectiveKind[] = ['popularity'];
  while (picks.length < 3) {
    const k = rng.weighted(pool.filter(([x, w]) => w > 0 && !picks.includes(x)));
    picks.push(k);
  }
  board.objectives = [...board.objectives.filter((o) => o.status !== 'active').slice(-12), ...picks.map((k) => makeObjective(world, k, p))];
  board.lastSetDay = world.day;
  addInbox(world, {
    category: 'system',
    title: 'New objectives from the owner',
    body: `For the next three months:\n${picks.map((_k, i) => `  ${i + 1}. ${board.objectives[board.objectives.length - 3 + i].text}`).join('\n')}\n\nEach one met adds ${formatMoney(REWARD[p.size])} to the budget and raises the owner's confidence. Missed ones lower it.`,
  });
}

function progressOf(world: World, o: Objective): { value: number; met: boolean } {
  const p = me(world);
  const inWindow = Object.values(world.events).filter((e) => e.promotionId === p.id && e.result && e.day >= o.startDay && e.day <= o.dueDay);
  switch (o.kind) {
    case 'popularity':
    case 'expand': { const v = p.popularity[o.region!]; return { value: v, met: v >= o.target }; }
    case 'profit': return { value: p.money, met: p.money >= o.target };
    case 'great_show': { const v = Math.max(0, ...inWindow.map((e) => e.result!.rating)); return { value: v, met: v >= o.target }; }
    case 'great_match': {
      const v = Math.max(0, ...inWindow.flatMap((e) => e.result!.segments.filter((s) => e.card?.find((c) => c.id === s.segmentId)?.kind === 'match').map((s) => s.rating)));
      return { value: v, met: v >= o.target };
    }
    case 'morale': { const v = mean(roster(world, p.id).map((w) => w.morale)) || 0; return { value: round1(v), met: v >= o.target }; }
    case 'tv': { const v = hasTv(world, p.id) ? 1 : 0; return { value: v, met: v >= 1 }; }
    case 'media': {
      const broken = (world.mediaPromises ?? []).some((m) => m.status === 'broken' && m.dueDay >= o.startDay && m.dueDay <= o.dueDay);
      return { value: broken ? 0 : 1, met: !broken };
    }
  }
}

/** Live progress for the goals screen. */
export function objectiveProgress(world: World, o: Objective) {
  return progressOf(world, o);
}

/** Objectives you can tick off early; the rest are judged on the due date. */
const EARLY = new Set<ObjectiveKind>(['popularity', 'expand', 'profit', 'great_show', 'great_match', 'tv']);

export function adjustConfidence(world: World, delta: number, text: string) {
  const b = world.board;
  if (!b) return;
  const before = b.confidence;
  b.confidence = round1(clamp(b.confidence + delta));
  b.log.push({ day: world.day, text, delta });
  if (b.log.length > 60) b.log.splice(0, b.log.length - 60);
  if (before > 30 && b.confidence <= 30 && b.confidence > FIRED_AT)
    addInbox(world, { category: 'system', title: 'The owner is losing patience', body: `Confidence in you is down to ${Math.round(b.confidence)}. If it falls to ${FIRED_AT}, you're out. Meet your objectives and keep the books in order.` });
  if (b.selfOwned) return;
  if (b.confidence <= FIRED_AT && !world.gameOver) {
    world.gameOver = { day: world.day, reason: 'The owner has lost confidence in you and let you go.' };
    addInbox(world, { category: 'system', title: "You've been fired", body: world.gameOver.reason });
  }
}

function checkObjectives(world: World) {
  const b = world.board!;
  const p = me(world);
  for (const o of b.objectives) {
    if (o.status !== 'active') continue;
    const { met } = progressOf(world, o);
    const due = world.day >= o.dueDay;
    if (met && (EARLY.has(o.kind) || due)) {
      o.status = 'met';
      p.money += o.reward;
      adjustConfidence(world, 8, `Met: ${o.text}`);
      addInbox(world, { category: 'system', title: 'Objective met', body: `${o.text}. The owner added ${formatMoney(o.reward)} to the budget.` });
    } else if (due) {
      o.status = 'failed';
      adjustConfidence(world, -9, `Missed: ${o.text}`);
      addInbox(world, { category: 'system', title: 'Objective missed', body: `${o.text}. The owner is not happy.` });
    }
  }
}

// ------------------------------------------------------------------ growing

/** How close the player's promotion is to the next size (null at the top). */
export function growthStatus(world: World, p = me(world)) {
  if (p.size === 'global') return null;
  const g = GROWTH[p.size];
  const others = REGION_IDS.filter((r) => r !== p.homeRegion).map((r) => p.popularity[r]).sort((a, b) => b - a);
  const checks = [
    { label: `${g.homePop} popularity in ${regionName(p.homeRegion)}`, value: p.popularity[p.homeRegion], target: g.homePop, ok: p.popularity[p.homeRegion] >= g.homePop },
    ...(g.otherRegions ? [{ label: `${g.otherRegions} other region${g.otherRegions > 1 ? 's' : ''} at ${g.otherPop}+`, value: others.filter((v) => v >= g.otherPop).length, target: g.otherRegions, ok: others.filter((v) => v >= g.otherPop).length >= g.otherRegions }] : []),
    { label: `${formatMoney(g.money)} in the bank`, value: p.money, target: g.money, ok: p.money >= g.money },
    { label: `Owner confidence ${CONFIDENCE_TO_GROW}+`, value: world.board?.confidence ?? 0, target: CONFIDENCE_TO_GROW, ok: (world.board?.confidence ?? 0) >= CONFIDENCE_TO_GROW },
  ];
  return { next: g.next, checks, ready: checks.every((c) => c.ok) };
}

const VENUE_UP: Record<VenueSize, VenueSize> = { bar: 'hall', hall: 'arena', arena: 'big_arena', big_arena: 'stadium', stadium: 'stadium' };

function checkGrowth(world: World) {
  const p = me(world);
  const st = growthStatus(world, p);
  if (!st?.ready) return;
  const from = p.size;
  p.size = st.next;
  p.grewDay = world.day;
  // Bigger company, bigger buildings.
  for (const s of p.shows) s.venueSize = VENUE_UP[s.venueSize];
  for (const e of Object.values(world.events)) if (e.promotionId === p.id && !e.result && e.day > world.day) e.venueSize = VENUE_UP[e.venueSize];
  adjustConfidence(world, 10, `Grew from ${sizeLabel(from)} to ${sizeLabel(p.size)}`);
  addInbox(world, {
    category: 'system',
    title: `${p.name} is now a ${sizeLabel(p.size).toLowerCase()} promotion`,
    body: `The company has outgrown its ${sizeLabel(from).toLowerCase()} roots. Your shows move to bigger venues, bigger names will take your calls, and costs and salaries go up with it.`,
  });
  incidentPost(world, `grow:${world.day}`, p.id, 'insider', [
    '{promo} has officially gone {size}. Remarkable growth.',
    'Big news: {promo} is expanding. They are now a {size} promotion.',
  ], 'positive', { size: sizeLabel(p.size).toLowerCase() });
  incidentPost(world, `grow:${world.day}`, p.id, 'fan', ['Been watching {promo} since the small rooms. So proud.', '{promo} going {size}? We did it, everyone.'], 'hype', { size: sizeLabel(p.size).toLowerCase() });
}

// ------------------------------------------------------------------ awards

const yearOf = (world: World, day: number) => dateOf(world.startDate, day).getUTCFullYear();

function giveAwards(world: World, year: number) {
  const inYear = Object.values(world.events).filter((e) => e.result && yearOf(world, e.day) === year);
  if (!inYear.length) return;
  const awards: Award[] = [];
  const name = (ids: string[]) => ids.map((id) => world.wrestlers[id]?.name ?? '?').join(' & ');

  // Match of the year.
  let motY: { rating: number; e: (typeof inYear)[number]; sides: string[][] } | undefined;
  const perWrestler: Record<string, number[]> = {};
  for (const e of inYear) {
    e.result!.segments.forEach((s) => {
      const seg = e.card?.find((c) => c.id === s.segmentId);
      if (seg?.kind !== 'match') return;
      if (!motY || s.rating > motY.rating) motY = { rating: s.rating, e, sides: seg.sides };
      for (const id of seg.sides.flat()) (perWrestler[id] ??= []).push(s.rating);
    });
  }
  if (motY) awards.push({ category: 'Match of the Year', winner: motY.sides.map(name).join(' vs '), detail: `${motY.e.name} (${world.promotions[motY.e.promotionId].abbr}), rated ${Math.round(motY.rating)}`, wrestlerIds: motY.sides.flat(), eventId: motY.e.id, promotionId: motY.e.promotionId });

  // Show of the year.
  const soty = [...inYear].sort((a, b) => b.result!.rating - a.result!.rating)[0];
  awards.push({ category: 'Show of the Year', winner: soty.name, detail: `${world.promotions[soty.promotionId].name}, rated ${Math.round(soty.result!.rating)}`, eventId: soty.id, promotionId: soty.promotionId });

  // Wrestler of the year: best average of their top ten matches (10+ matches).
  const woty = Object.entries(perWrestler)
    .filter(([, rs]) => rs.length >= 10)
    .map(([id, rs]) => ({ id, score: mean([...rs].sort((a, b) => b - a).slice(0, 10)) }))
    .sort((a, b) => b.score - a.score)[0];
  if (woty && world.wrestlers[woty.id]) {
    const w = world.wrestlers[woty.id];
    awards.push({ category: 'Wrestler of the Year', winner: w.name, detail: `${w.contract ? world.promotions[w.contract.promotionId].abbr + ', ' : ''}top-10 match average ${Math.round(woty.score)}`, wrestlerIds: [w.id], promotionId: w.contract?.promotionId });
  }

  // Rising star: 25 or younger, biggest OVR gain over the year.
  const rising = Object.values(world.wrestlers)
    .filter((w) => !w.retired && (world.day - w.birthDay) / 365.25 <= 25 && (w.stats?.history.length ?? 0) >= 3)
    .map((w) => { const h = w.stats!.history.filter((x) => yearOf(world, x.day) === year); return { w, gain: h.length >= 2 ? h[h.length - 1].ovr - h[0].ovr : 0 }; })
    .sort((a, b) => b.gain - a.gain)[0];
  if (rising && rising.gain > 0) awards.push({ category: 'Rising Star', winner: rising.w.name, detail: `OVR +${rising.gain.toFixed(1)} this year`, wrestlerIds: [rising.w.id], promotionId: rising.w.contract?.promotionId });

  // Feud of the year.
  const feud = Object.values(world.feuds)
    .filter((f) => yearOf(world, f.startDay) <= year && (!f.endedDay || yearOf(world, f.endedDay) >= year))
    .sort((a, b) => (b.peakHeat ?? b.heat) - (a.peakHeat ?? a.heat))[0];
  if (feud) awards.push({ category: 'Feud of the Year', winner: `${name(feud.sideA)} vs ${name(feud.sideB)}`, detail: `${world.promotions[feud.promotionId].abbr}, peak heat ${Math.round(feud.peakHeat ?? feud.heat)}`, wrestlerIds: [...feud.sideA, ...feud.sideB], promotionId: feud.promotionId });

  // Promotion of the year: biggest home growth.
  const potY = Object.values(world.promotions)
    .map((p) => ({ p, gain: p.popularity[p.homeRegion] - (p.yearStartPop ?? p.prestige) }))
    .sort((a, b) => b.gain - a.gain)[0];
  awards.push({ category: 'Promotion of the Year', winner: potY.p.name, detail: `${potY.gain >= 0 ? '+' : ''}${potY.gain.toFixed(1)} popularity in ${regionName(potY.p.homeRegion)}`, promotionId: potY.p.id });
  for (const p of Object.values(world.promotions)) p.yearStartPop = p.popularity[p.homeRegion];

  (world.awards ??= []).push({ year, awards });

  // Winners hear about it; the player's company celebrates.
  const mine = awards.filter((a) => a.promotionId === world.playerPromotionId);
  for (const a of awards) for (const id of a.wrestlerIds ?? []) {
    const w = world.wrestlers[id] as Wrestler | undefined;
    if (!w) continue;
    (w.incidents ??= []).push({ day: world.day, kind: 'award', text: `${year} ${a.category}`, mood: 'good' });
    w.morale = clamp(w.morale + 6);
  }
  if (mine.length) adjustConfidence(world, 3 * mine.length, `${mine.length} year-end award${mine.length > 1 ? 's' : ''}`);
  addInbox(world, {
    category: 'news',
    title: `The ${year} Ringside Monthly awards`,
    body: awards.map((a) => `${a.category}: ${a.winner}\n  ${a.detail}${a.promotionId === world.playerPromotionId ? '  ★ yours' : ''}`).join('\n\n'),
  });
  const p = me(world);
  incidentPost(world, `awards:${year}`, p.id, 'insider', [`Ringside Monthly ${year} awards are out. Match of the Year: {n}.`], 'positive', { n: awards[0]?.winner });
  if (mine.length) incidentPost(world, `awards:${year}`, p.id, 'promotion', [`{n} Congratulations to everyone who made this year special.`], 'hype', { n: `${mine.length} Ringside Monthly award${mine.length > 1 ? 's' : ''}!` });
}

// ------------------------------------------------------------------ upkeep

/** Make sure a save has a board (old saves, new games). */
/** Road to Glory: weeks in debt before the bank closes the company. */
export const DEBT_WEEKS = 12;

export function ensureBoard(world: World) {
  if (world.board) return;
  world.board = { confidence: 60, objectives: [], lastSetDay: -999, log: [] };
  for (const p of Object.values(world.promotions)) p.yearStartPop ??= p.popularity[p.homeRegion];
}

/** Daily: awards on the first day of a new year. */
export function dailyProgression(world: World) {
  ensureBoard(world);
  if (world.day > 0 && yearOf(world, world.day) !== yearOf(world, world.day - 1)) giveAwards(world, yearOf(world, world.day - 1));
}

/** Weekly: objectives, the owner's mood, growth. */
export function weeklyProgression(world: World) {
  ensureBoard(world);
  if (world.gameOver) return;
  const b = world.board!;
  checkObjectives(world);
  if (world.day - b.lastSetDay >= QUARTER) setObjectives(world);
  if (b.selfOwned) {
    // Your own money: the bank gives you a few months to get out of debt.
    b.debtWeeks = me(world).money < 0 ? (b.debtWeeks ?? 0) + 1 : 0;
    if (b.debtWeeks === 4) addInbox(world, { category: 'finance', title: 'The bank is calling', body: `You have been in debt for a month. After ${DEBT_WEEKS} weeks in the red the bank closes the company.` });
    if (b.debtWeeks >= DEBT_WEEKS) {
      world.gameOver = { day: world.day, reason: `${me(world).name} spent ${DEBT_WEEKS} weeks in debt and the bank closed it down.` };
      addInbox(world, { category: 'system', title: 'Out of business', body: world.gameOver.reason });
      return;
    }
  }
  if (me(world).money < 0) adjustConfidence(world, -3, 'The company is in debt');
  // Without news either way, the owner's mood drifts back towards neutral.
  else b.confidence = round1(b.confidence + (50 - b.confidence) * 0.04);
  checkGrowth(world);
}
