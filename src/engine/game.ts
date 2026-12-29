import { isOpen, showsRan } from './eventindex';
import { dailyPendingMatches } from './segments';
import { ensureMasks } from './stakes';
import { ensureGimmicks, weeklyGimmicks } from './gimmicks';
import { ensureStaff, weeklyStaff } from './staff';
import { ensureBrands, onBrand, weeklyBrands } from './brands';
import { weeklyPushes } from './renewal';
import { ensureTaste, weeklyTaste } from './product';
import { weeklyHistory } from './history';
import { weeklyStorylines } from './storylines';
import { ensureRelations, weeklyRelations } from './relationships';
import { isEmptySegment } from './templates';
import { weeklyIncidents } from './incidents';
import { afterShowPress, checkMediaPromises, dailyPress, delegatePress, duePress, ensurePress } from './media';
import { dailyAcademy, weeklyAcademy } from './academy';
import { dailyTitles } from './titles';
import { generateTeams, weeklyTeams } from './teams';
import { aiTurns } from './turns';
import { generateLegends, weeklyRetirements } from './retirement';
import { aiRatingsWar, recordRatingsWar } from './ratingswar';
import { afterTvShow, dailyTvDeals } from './tvdeals';
import { dailyProgression, ensureBoard, weeklyProgression } from './progression';
import { dailyPosts, postsForShow } from './social';
import type { ScheduledEvent, World } from './types';
import { Rng } from './rng';
import { ROSTER_SEED, generateWorld, type NewWorldOptions } from './generate/world';
import { defaultDatabase, defaultPromotions } from './db/defaults';
import { importDatabase } from './db/import';
import { ensureSchedule, eventsOn } from './schedule';
import { runEvent } from './sim';
import { initTvTargets, mergeDeals, processTv } from './tv';
import { addInbox } from './inbox';
import { weeklySponsors } from './sponsors';
import { weekday, formatDate } from './calendar';
import { formatMoney } from './economy';
import { clamp, round1 } from './util';
import { REGION_IDS } from './regions';
import { ensurePeople, weeklyPeople } from './people';
import { updateCardPositions } from './cardpos';
import { finishCamp, weeklyTraining } from './training';
import { dailyContracts, weeklyContracts } from './contracts';
import { aiProduction } from './production';
import { housekeeping } from './housekeeping';
import { weeklyGrowth } from './growth';
import { DUTIES, assistantDay, emptyLog, logText, noteRosterSize, standingDuties, type AssistantLog } from './assistant';
import { ensurePromotionHistory, recordPromotionHistory } from './promohistory';
import { contractsOf, worksFor } from './deals';
import { dropPastShows } from './shows';
import { airEpisode, runTaping } from './tapingnight';
import { episodesAt } from './tapings';
import { weeklyClauses } from './clauses';
import { weeklyManagers } from './managers';

export function createGame(opts: NewWorldOptions = {}): World {
  // A different roster seed (calibration runs) still means a generated world.
  const generated = opts.rosterSeed !== undefined && opts.rosterSeed !== ROSTER_SEED;
  const world = generated || opts.freeAgents !== undefined ? generateWorld(opts) : defaultWorld(opts);
  return startWorld(world);
}

/** The world from data/world/*.json, set up for one save. */
export function defaultWorld(opts: NewWorldOptions = {}): World {
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const db = defaultDatabase();
  if (opts.playerPromotionId) db.playerPromotion = opts.playerPromotionId;
  const res = importDatabase(db, seed);
  if (!res.world) throw new Error(`data/world is broken:\n${res.errors.join('\n')}`);
  const world = res.world;
  world.rosterSeed = ROSTER_SEED;
  if (opts.matchStyleAll) for (const p of Object.values(world.promotions)) p.matchStyle = opts.matchStyleAll;
  const mine = world.promotions[world.playerPromotionId];
  if (opts.matchStyle) mine.matchStyle = opts.matchStyle;
  world.settings = { matchStyle: mine.matchStyle ?? 'workrate', stylesVersion: 2 };
  // The roster is fixed; the luck of this save comes from its own seed.
  world.rngState = new Rng(seed).state;
  return world;
}

/** Finish setting up a generated or imported world. */
export function startWorld(world: World): World {
  ensurePeople(world);
  ensureGimmicks(world);
  ensureStaff(world);
  ensureBrands(world);
  ensureTaste(world);
  updateCardPositions(world);
  if (!world.teams) generateTeams(world);
  generateLegends(world);
  ensureRelations(world);
  mergeDeals(world);
  initTvTargets(world);
  ensureSchedule(world);
  ensurePress(world);
  ensureBoard(world);
  ensurePromotionHistory(world);
  ensureMasks(world);
  world.onboarded = false;
  const p = world.promotions[world.playerPromotionId];
  addInbox(world, {
    category: 'system',
    title: `Welcome to ${p.name}`,
    body: `You are the new head booker of ${p.name}. It is ${formatDate(world.startDate, world.day)}. Check your schedule, your TV deals and your roster, then advance the calendar.`,
  });
  return world;
}

export interface AdvanceOptions {
  /** Let the AI book the player's shows that have no card yet. */
  autoBookPlayer?: boolean;
  /** On holiday: the assistant does every job and writes here what it did. */
  holidayLog?: AssistantLog;
}

export type AdvanceResult =
  | { status: 'advanced'; simulated: string[] }
  | { status: 'needs_booking'; eventId: string }
  | { status: 'press'; pressId: string };

/**
 * Plays out "today": runs every event scheduled today, then does end-of-day
 * upkeep and moves to tomorrow. Stops before simulating if one of the
 * player's shows today has no card (unless autoBookPlayer).
 */
export function advanceDay(world: World, opts: AdvanceOptions = {}): AdvanceResult {
  if (world.gameOver) return { status: 'advanced', simulated: [] };
  // Press conferences come first: face them or send the assistant.
  for (let c = duePress(world); c; c = duePress(world)) {
    if (!opts.autoBookPlayer) return { status: 'press', pressId: c.id };
    delegatePress(world, c.id);
  }
  // A taping runs before anything airs: it may be recording tonight's own episode.
  const today = eventsOn(world, world.day).filter((e) => !e.result).sort((a, b) => Number(b.kind === 'taping') - Number(a.kind === 'taping'));
  if (!opts.autoBookPlayer) {
    const unbooked = cardsTonight(world).find((e) => !e.card?.length || e.card.some(isEmptySegment));
    if (unbooked) return { status: 'needs_booking', eventId: unbooked.id };
  }

  const rng = new Rng(world.rngState);
  const simulated: string[] = [];
  for (const ev of today) {
    if (ev.kind === 'taping') runTaping(world, ev, rng);
    else if (ev.taped) airEpisode(world, ev, rng);
    else runEvent(world, ev, rng);
    postsForShow(world, ev);
    // Reporters already had their say the night it was recorded.
    if (!ev.tapedAt) afterShowPress(world, ev);
    afterTvShow(world, ev);
    simulated.push(ev.id);
  }

  endOfDay(world, rng);
  if (opts.holidayLog) assistantDay(world, new Set(DUTIES.map(([d]) => d)), opts.holidayLog, false);
  else assistantDay(world, standingDuties(world), emptyLog(), true);
  world.day++;
  dropPastShows(world);
  ensureSchedule(world);
  world.rngState = rng.state;
  return { status: 'advanced', simulated };
}

/** The player's cards that are wrestled today: tonight's show, or every episode of tonight's taping. */
export function cardsTonight(world: World): ScheduledEvent[] {
  return eventsOn(world, world.day)
    .filter((e) => e.promotionId === world.playerPromotionId && !e.result)
    .flatMap((e) => (e.kind === 'taping' ? episodesAt(world, e) : isOpen(e) && !e.tapedAt ? [e] : []));
}

/** Advance until a stop condition or N days. */
export function advanceDays(world: World, days: number, opts: AdvanceOptions = {}): AdvanceResult {
  let last: AdvanceResult = { status: 'advanced', simulated: [] };
  const simulated: string[] = [];
  for (let i = 0; i < days; i++) {
    last = advanceDay(world, opts);
    if (last.status !== 'advanced') return last;
    if (world.gameOver) break;
    simulated.push(...last.simulated);
  }
  return { status: 'advanced', simulated };
}

function endOfDay(world: World, rng: Rng) {
  recordRatingsWar(world);
  dailyPosts(world);
  checkMediaPromises(world);
  dailyPress(world);
  dailyProgression(world);
  dailyAcademy(world);
  dailyPendingMatches(world);
  dailyContracts(world);
  // Daily recovery.
  for (const w of Object.values(world.wrestlers)) {
    w.condition = clamp(w.condition + 4);
    if (w.injuredUntil !== undefined && w.injuredUntil <= world.day) {
      const reason = w.outReason ?? 'injury';
      delete w.injuredUntil;
      delete w.outReason;
      if (reason === 'training') finishCamp(world, w);
      if (worksFor(w, world.playerPromotionId) && (reason === 'injury' || reason === 'suspension'))
        addInbox(world, reason === 'injury'
          ? { category: 'injury', title: `${w.name} is cleared to compete`, body: 'Back from injury and available for booking.' }
          : { category: 'roster', title: `${w.name}'s suspension is over`, body: 'Available for booking again.' });
    }
  }

  // Champions who are hurt: wait, interim champion or vacate.
  dailyTitles(world);

  processTv(world, rng);
  dailyTvDeals(world);

  // Saturday night: weekly upkeep.
  if (weekday(world.startDate, world.day) === 6) weekly(world);
}

function weekly(world: World) {
  weeklyTraining(world);
  weeklySponsors(world);
  aiProduction(world);
  weeklyGrowth(world);
  housekeeping(world);
  recordPromotionHistory(world);
  updateCardPositions(world);
  weeklyContracts(world);
  weeklyPushes(world);
  weeklyClauses(world);
  weeklyManagers(world);
  weeklyGimmicks(world);
  weeklyStaff(world);
  weeklyBrands(world);
  weeklyHistory(world);
  weeklyStorylines(world);
  weeklyTaste(world);
  weeklyTeams(world);
  aiTurns(world);
  weeklyRetirements(world);
  aiRatingsWar(world);
  // Payroll for written contracts.
  const payroll: Record<string, number> = {};
  for (const w of Object.values(world.wrestlers)) {
    for (const c of contractsOf(w)) if (c.type === 'written') payroll[c.promotionId] = (payroll[c.promotionId] ?? 0) + c.amount;
  }
  for (const s of Object.values(world.staff ?? {})) if (s.promotionId) payroll[s.promotionId] = (payroll[s.promotionId] ?? 0) + s.salary;
  for (const [pid, amount] of Object.entries(payroll)) world.promotions[pid].money -= amount;
  const mine = payroll[world.playerPromotionId];
  if (mine) addInbox(world, { category: 'finance', title: 'Weekly payroll', body: `Paid ${formatMoney(mine)} in salaries. Balance: ${formatMoney(world.promotions[world.playerPromotionId].money)}.` });

  // Momentum fades, popularity slowly erodes without exposure, feuds cool off.
  for (const w of Object.values(world.wrestlers)) {
    // Retired legends live on in memory.
    if (w.retired) continue;
    w.momentum = round1(w.momentum * 0.85);
    // Out of sight, out of mind: popularity fades only for those not appearing.
    const seen = w.lastAppearanceDay !== undefined && world.day - w.lastAppearanceDay <= 14;
    // Past forty the crowd starts to look for whoever is next.
    const age = (world.day - w.birthDay) / 365.25;
    const erosion = (seen ? 0.999 : w.contract ? 0.994 : 0.99) * (age >= 43 ? 0.9965 : age >= 39 ? 0.9985 : 1);
    for (const r of REGION_IDS) w.popularity[r] = round1(w.popularity[r] * erosion);
  }
  weeklyRelations(world);
  weeklyPeople(world);
  weeklyIncidents(world);
  weeklyAcademy(world);
  weeklyProgression(world);
  for (const [k, d] of Object.entries(world.recentMatchups ?? {})) if (world.day - d > 60) { delete world.recentMatchups![k]; delete world.matchupInfo?.[k]; }
  const ran = new Map<string, ScheduledEvent[]>();
  for (const f of Object.values(world.feuds)) {
    if (f.endedDay) continue;
    // Fans only lose patience with a feud when there was a show it could have been on.
    if (!ran.has(f.promotionId)) ran.set(f.promotionId, showsRan(world, f.promotionId, 7));
    const people = [...f.sideA, ...f.sideB].map((id) => world.wrestlers[id]).filter(Boolean);
    if (!ran.get(f.promotionId)!.some((ev) => people.some((w) => onBrand(world, w, ev)))) continue;
    f.heat = round1(f.heat * 0.9);
    if (f.heat < 8) f.endedDay = world.day;
  }
}

/** Bring a save from an older version up to date. Safe to call on any world. */
export function migrateWorld(world: World): World {
  if (!world.settings) {
    world.settings = { matchStyle: 'workrate' };
    // v0.1 created a "feud" for every match; keep only the ones that are real rivalries.
    for (const f of Object.values(world.feuds)) if (!f.endedDay && f.heat < 30) f.endedDay = world.day;
  }
  world.recentMatchups ??= {};
  mergeDeals(world);
  ensurePromotionHistory(world);
  ensureMasks(world);
  // Saves from before tag teams and factions get a starting set.
  if (!world.teams) generateTeams(world);
  generateLegends(world);
  // Older saves vacated titles (releases, departures) without closing the reign.
  for (const t of Object.values(world.titles)) {
    const last = t.history[t.history.length - 1];
    if (!t.holderIds.length && last && last.lostDay === undefined) { last.lostDay = world.day; last.endedBy = 'vacated'; }
    for (const h of t.history) h.holderNames ??= h.holderIds.map((id) => world.wrestlers[id]?.name ?? '?');
  }
  world.feed ??= [];
  // Match style moved from the save to each promotion: the player keeps their choice,
  // everyone else gets their house style.
  for (const p of Object.values(world.promotions)) {
    if (p.matchStyle) continue;
    p.matchStyle = p.id === world.playerPromotionId
      ? world.settings?.matchStyle ?? 'workrate'
      : defaultPromotions().find((d) => d.id === p.id)?.matchStyle ?? 'workrate';
  }
  // v2 styles (strong style, lucha, hardcore...): AI promotions take their new house style.
  if (world.settings && (world.settings.stylesVersion ?? 1) < 2) {
    for (const p of Object.values(world.promotions)) {
      if (p.id === world.playerPromotionId) continue;
      const def = defaultPromotions().find((d) => d.id === p.id);
      if (def) p.matchStyle = def.matchStyle;
    }
    world.settings.stylesVersion = 2;
  }
  ensurePeople(world);
  ensureGimmicks(world);
  ensureStaff(world);
  ensureBrands(world);
  ensureTaste(world);
  ensureRelations(world);
  if (!world.press) { ensurePress(world); world.onboarded ??= true; }
  ensureBoard(world);
  return world;
}

/**
 * The player goes on holiday: the assistant books every show, sends someone to the press
 * and the days go by until `untilDay` (or the game ends). A summary waits in the inbox.
 */
export function goOnHoliday(world: World, untilDay: number): { days: number; shows: string[] } {
  const from = world.day;
  const shows: string[] = [];
  const log = emptyLog();
  noteRosterSize(world);
  while (world.day < untilDay && !world.gameOver) {
    const r = advanceDay(world, { autoBookPlayer: true, holidayLog: log });
    if (r.status !== 'advanced') break;
    shows.push(...r.simulated.filter((id) => world.events[id]?.promotionId === world.playerPromotionId));
  }
  const rated = shows.map((id) => world.events[id].result?.rating ?? 0);
  const avg = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : 0;
  addInbox(world, {
    category: 'system',
    title: 'Back from holiday',
    body: (shows.length
      ? `You were away ${world.day - from} days. Your assistant booked ${shows.length} show${shows.length === 1 ? '' : 's'}:\n${shows.map((id) => `  ${world.events[id].name}: ${Math.round(world.events[id].result?.rating ?? 0)}`).join('\n')}\n\nAverage rating ${Math.round(avg)}.`
      : `You were away ${world.day - from} days. No shows ran while you were gone.`) + logText(log),
  });
  return { days: world.day - from, shows };
}
