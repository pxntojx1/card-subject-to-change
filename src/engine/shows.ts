import type { EventKind, ScheduledEvent, ShowTemplate, VenueSize, World } from './types';
import { productionOf, type ProductionLevel } from './economy';
import { contractForTemplate } from './tv';
import { ensureSchedule } from './schedule';
import { moveShowNight } from './ratingswar';
import { occurrences } from './calendar';

/** Running time limits, in minutes. */
export const SHOW_MINUTES = { min: 30, max: 300, step: 15 };
export const MAX_SHOWS = 12;

export interface ShowDraft {
  name: string;
  kind: EventKind;
  frequency: ShowTemplate['frequency'];
  dayOfWeek: number;
  /** Monthly and yearly shows: 1-4, or -1 for the last of the month. */
  weekOfMonth: number;
  /** Yearly shows: 0-11. */
  month: number;
  durationMinutes: number;
  venueSize: VenueSize;
  production: ProductionLevel;
  /** The biggest show of the year. Only a yearly special can be it, and a promotion has one. */
  flagship?: boolean;
}

const mine = (world: World) => world.promotions[world.playerPromotionId];
const future = (world: World, t: ShowTemplate) =>
  Object.values(world.events).filter((e) => e.templateId === t.id && !e.result && e.day > world.day);

/** Why a draft can't be saved, or ''. */
export function showProblem(world: World, d: ShowDraft, editing?: ShowTemplate): string {
  const name = d.name.trim();
  if (!name) return 'Give the show a name.';
  if (name.length > 40) return 'Keep the name to 40 characters or fewer.';
  const p = mine(world);
  if (p.shows.some((s) => s !== editing && s.name.toLowerCase() === name.toLowerCase())) return `You already have a show called ${name}.`;
  if (d.durationMinutes < SHOW_MINUTES.min || d.durationMinutes > SHOW_MINUTES.max) return `Shows run ${SHOW_MINUTES.min} to ${SHOW_MINUTES.max} minutes.`;
  if (!editing && p.shows.length >= MAX_SHOWS) return `${MAX_SHOWS} shows is the most a promotion can run.`;
  if (d.frequency === 'weekly' && p.shows.some((s) => s !== editing && s.frequency === 'weekly' && s.dayOfWeek === d.dayOfWeek))
    return 'Another of your weekly shows is on that night.';
  if (d.frequency !== 'weekly' && p.shows.some((s) => s !== editing && s.frequency === d.frequency && s.dayOfWeek === d.dayOfWeek
    && (s.weekOfMonth ?? -1) === d.weekOfMonth && (d.frequency === 'monthly' || s.month === d.month)))
    return 'Another of your shows already has that date.';
  if (d.flagship && (d.kind !== 'special' || d.frequency !== 'yearly')) return 'The flagship event has to be a special that runs once a year.';
  return '';
}

/** Make one show the flagship: it takes the flag from any other, and its dates to come carry it. */
function setFlagship(world: World, t: ShowTemplate, on: boolean) {
  const p = mine(world);
  const holders = on ? p.shows : [t];
  for (const s of holders) {
    const want = on && s === t;
    if (Boolean(s.flagship) === want) continue;
    if (want) s.flagship = true; else delete s.flagship;
    for (const e of future(world, s)) { if (want) e.flagship = true; else delete e.flagship; }
  }
}

/** Add a new recurring show to the player's promotion. Its first dates go straight on the calendar. */
export function createShow(world: World, d: ShowDraft): string {
  const why = showProblem(world, d);
  if (why) return why;
  const p = mine(world);
  let n = 1;
  while (p.shows.some((s) => s.id === `${p.id}_show${n}`)) n++;
  const t: ShowTemplate = {
    id: `${p.id}_show${n}`, name: d.name.trim(), kind: d.kind, dayOfWeek: d.dayOfWeek, frequency: d.frequency,
    ...(d.frequency === 'weekly' ? {} : { weekOfMonth: d.weekOfMonth }),
    ...(d.frequency === 'yearly' ? { month: d.month } : {}),
    durationMinutes: d.durationMinutes, venueSize: d.venueSize, production: d.production,
  };
  p.shows.push(t);
  if (d.flagship) setFlagship(world, t, true);
  ensureSchedule(world);
  return '';
}

/**
 * Change a show. The name, length and venue apply to every date still to come, booked or not.
 * A weekly show changing night moves like a rescheduled show; other date changes redraw the dates
 * that have no card yet.
 */
export function updateShow(world: World, templateId: string, d: ShowDraft): string {
  const p = mine(world);
  const t = p.shows.find((s) => s.id === templateId);
  if (!t) return 'Show not found.';
  const why = showProblem(world, d, t);
  if (why) return why;
  if (d.frequency !== t.frequency || (d.kind !== t.kind && contractForTemplate(world, t.id))) {
    if (contractForTemplate(world, t.id)) return 'This show has a TV deal. Its schedule and type are set by the deal.';
  }
  if (d.frequency === 'weekly' && t.frequency === 'weekly' && d.dayOfWeek !== t.dayOfWeek) {
    const moved = moveShowNight(world, p.id, t.id, d.dayOfWeek);
    if (moved) return moved;
  }
  const dateChanged = d.frequency !== t.frequency
    || (d.frequency !== 'weekly' && (d.dayOfWeek !== t.dayOfWeek || d.weekOfMonth !== (t.weekOfMonth ?? -1) || (d.frequency === 'yearly' && d.month !== t.month)));
  const name = d.name.trim();
  for (const e of future(world, t)) {
    if (e.name === t.name) e.name = name;
    e.durationMinutes = d.durationMinutes;
    e.venueSize = d.venueSize;
    e.kind = d.kind;
  }
  Object.assign(t, { name, kind: d.kind, durationMinutes: d.durationMinutes, venueSize: d.venueSize, production: d.production, frequency: d.frequency, dayOfWeek: d.dayOfWeek });
  if (d.frequency === 'weekly') { delete t.weekOfMonth; delete t.month; } else t.weekOfMonth = d.weekOfMonth;
  if (d.frequency === 'yearly') t.month = d.month; else delete t.month;
  if (Boolean(d.flagship) !== Boolean(t.flagship)) setFlagship(world, t, Boolean(d.flagship));
  if (dateChanged) {
    for (const e of future(world, t)) if (!e.card?.length) delete world.events[e.id];
    ensureSchedule(world);
  }
  return '';
}

/** Stop running a show. Dates still to come are taken off the calendar. */
export function cancelShow(world: World, templateId: string): string {
  const p = mine(world);
  const t = p.shows.find((s) => s.id === templateId);
  if (!t) return 'Show not found.';
  if (contractForTemplate(world, t.id)) return 'This show has a TV deal. End the deal on the Television page first.';
  if (p.shows.length <= 1) return 'You need at least one show.';
  p.shows = p.shows.filter((s) => s !== t);
  for (const e of future(world, t)) delete world.events[e.id];
  return '';
}

/** The next day a show is on, past the calendar's horizon too. */
export function nextDate(world: World, templateId: string): number | undefined {
  const ev: ScheduledEvent | undefined = Object.values(world.events)
    .filter((e) => e.templateId === templateId && !e.result && e.day >= world.day).sort((a, b) => a.day - b.day)[0];
  if (ev) return ev.day;
  const t = world.promotions[world.playerPromotionId].shows.find((s) => s.id === templateId);
  return t ? occurrences(world.startDate, t, world.day, world.day + 400)[0] : undefined;
}

export const draftOf = (t: ShowTemplate, world?: World): ShowDraft => ({
  name: t.name, kind: t.kind, frequency: t.frequency, dayOfWeek: t.dayOfWeek, weekOfMonth: t.weekOfMonth ?? -1,
  month: t.month ?? 0, durationMinutes: t.durationMinutes, venueSize: t.venueSize,
  production: world ? productionOf(world.promotions[world.playerPromotionId], t) : t.production ?? 3,
  flagship: Boolean(t.flagship),
});
