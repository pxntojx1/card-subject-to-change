import { dailyPosts, postsForShow } from './social';
import type { World } from './types';
import { Rng } from './rng';
import { generateWorld, type NewWorldOptions } from './generate/world';
import { ensureSchedule, eventsOn } from './schedule';
import { runEvent } from './sim';
import { initTvTargets, processTv } from './tv';
import { addInbox } from './inbox';
import { weekday, formatDate } from './calendar';
import { askingSalary, formatMoney } from './economy';
import { clamp, round1 } from './util';
import { REGION_IDS } from './regions';
import { ensurePeople, wantsToLeave, weeklyPeople } from './people';

export function createGame(opts: NewWorldOptions = {}): World {
  const world = generateWorld(opts);
  return startWorld(world);
}

/** Finish setting up a generated or imported world. */
export function startWorld(world: World): World {
  ensurePeople(world);
  initTvTargets(world);
  ensureSchedule(world);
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
}

export type AdvanceResult =
  | { status: 'advanced'; simulated: string[] }
  | { status: 'needs_booking'; eventId: string };

/**
 * Plays out "today": runs every event scheduled today, then does end-of-day
 * upkeep and moves to tomorrow. Stops before simulating if one of the
 * player's shows today has no card (unless autoBookPlayer).
 */
export function advanceDay(world: World, opts: AdvanceOptions = {}): AdvanceResult {
  const today = eventsOn(world, world.day).filter((e) => !e.result);
  if (!opts.autoBookPlayer) {
    const unbooked = today.find((e) => e.promotionId === world.playerPromotionId && !e.card?.length);
    if (unbooked) return { status: 'needs_booking', eventId: unbooked.id };
  }

  const rng = new Rng(world.rngState);
  const simulated: string[] = [];
  for (const ev of today) {
    runEvent(world, ev, rng);
    postsForShow(world, ev);
    simulated.push(ev.id);
  }

  endOfDay(world, rng);
  world.day++;
  ensureSchedule(world);
  world.rngState = rng.state;
  return { status: 'advanced', simulated };
}

/** Advance until a stop condition or N days. */
export function advanceDays(world: World, days: number, opts: AdvanceOptions = {}): AdvanceResult {
  let last: AdvanceResult = { status: 'advanced', simulated: [] };
  const simulated: string[] = [];
  for (let i = 0; i < days; i++) {
    last = advanceDay(world, opts);
    if (last.status === 'needs_booking') return last;
    simulated.push(...last.simulated);
  }
  return { status: 'advanced', simulated };
}

function endOfDay(world: World, rng: Rng) {
  dailyPosts(world);
  // Daily recovery.
  for (const w of Object.values(world.wrestlers)) {
    w.condition = clamp(w.condition + 4);
    if (w.injuredUntil !== undefined && w.injuredUntil <= world.day) {
      delete w.injuredUntil;
      if (w.contract?.promotionId === world.playerPromotionId)
        addInbox(world, { category: 'injury', title: `${w.name} is cleared to compete`, body: 'Back from injury and available for booking.' });
    }
  }

  processTv(world, rng);

  // Saturday night: weekly upkeep.
  if (weekday(world.startDate, world.day) === 6) weekly(world);
}

function weekly(world: World) {
  // Payroll for written contracts.
  const payroll: Record<string, number> = {};
  for (const w of Object.values(world.wrestlers)) {
    const c = w.contract;
    if (!c) continue;
    if (c.type === 'written') payroll[c.promotionId] = (payroll[c.promotionId] ?? 0) + c.amount;

    // Contract expiry: AI promotions and (for now) the player auto-renew at the new asking price.
    if (c.endDay <= world.day) {
      const p = world.promotions[c.promotionId];
      // Unhappy, disloyal wrestlers walk out when their deal ends.
      if (p.id === world.playerPromotionId && wantsToLeave(w)) {
        delete w.contract;
        for (const t of Object.values(world.titles)) if (t.holderIds.includes(w.id)) t.holderIds = t.holderIds.filter((id) => id !== w.id);
        addInbox(world, { category: 'contract', title: `${w.name} has left`, body: `${w.name}'s contract ran out and they refused to re-sign. They were ${Math.round(w.morale)}/100 happy here.`, ref: { type: 'wrestler', id: w.id } });
        continue;
      }
      c.amount = askingSalary(w, p.size, p.homeRegion) * (c.type === 'per_appearance' ? 0.6 : 1);
      c.startDay = world.day;
      c.endDay = world.day + 364;
      if (p.id === world.playerPromotionId)
        addInbox(world, { category: 'contract', title: `${w.name} re-signed`, body: `New deal: ${formatMoney(c.amount)} ${c.type === 'written' ? 'per week' : 'per appearance'} for one year.` });
    }
  }
  for (const [pid, amount] of Object.entries(payroll)) world.promotions[pid].money -= amount;
  const mine = payroll[world.playerPromotionId];
  if (mine) addInbox(world, { category: 'finance', title: 'Weekly payroll', body: `Paid ${formatMoney(mine)} in salaries. Balance: ${formatMoney(world.promotions[world.playerPromotionId].money)}.` });

  // Momentum fades, popularity slowly erodes without exposure, feuds cool off.
  for (const w of Object.values(world.wrestlers)) {
    w.momentum = round1(w.momentum * 0.85);
    // Out of sight, out of mind: popularity fades only for those not appearing.
    const seen = w.lastAppearanceDay !== undefined && world.day - w.lastAppearanceDay <= 14;
    const erosion = seen ? 0.999 : w.contract ? 0.994 : 0.99;
    for (const r of REGION_IDS) w.popularity[r] = round1(w.popularity[r] * erosion);
  }
  weeklyPeople(world);
  for (const [k, d] of Object.entries(world.recentMatchups ?? {})) if (world.day - d > 60) delete world.recentMatchups![k];
  for (const f of Object.values(world.feuds)) {
    if (f.endedDay) continue;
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
  world.feed ??= [];
  ensurePeople(world);
  return world;
}
