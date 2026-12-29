import { episodesOf, eventsOf, isOpen, onDay, removeEvent } from './eventindex';
import type { EventKind, ScheduledEvent, ShowTemplate, TapingPlan, VenueSize, World } from './types';
import { productionOf, type ProductionLevel } from './economy';
import { SCHEDULE_HORIZON, ensureSchedule, rescheduleEvent, showRank } from './schedule';
import { moveShowNight } from './ratingswar';
import { formatDate, occurrences, weekday, weekOfMonth } from './calendar';
import { TAPING, episodesAt, maxEpisodes, recordingOf, tapingPlanOf, type Recording } from './tapings';

/** Running time limits, in minutes. */
export const SHOW_MINUTES = { min: 30, max: 300, step: 15 };

export interface ShowDraft {
  name: string;
  kind: EventKind;
  frequency: ShowTemplate['frequency'];
  dayOfWeek: number;
  /** Monthly and yearly shows: 1-4, or -1 for the last of the month. */
  weekOfMonth: number;
  /** Yearly shows: 0-11. */
  month: number;
  /** One-off shows: the game day. */
  day?: number;
  durationMinutes: number;
  venueSize: VenueSize;
  production: ProductionLevel;
  /** The biggest show of the year. Only a yearly special can be it, and a promotion has one. */
  flagship?: boolean;
  /** Weekly TV shows: live, taped a few days ahead every week, or a month at a time. */
  recording?: Recording;
  /** Taped shows: the night of the week, and for monthly tapings which one of the month (1-4, or -1 for the last). */
  tapeDay?: number;
  tapeWeek?: number;
  /** Keep a TV show out of the company's TV deal. */
  offTv?: boolean;
  /** A night that records episodes of another show (unset episodes = every one until the next taping). */
  records?: TapingPlan;
}

const mine = (world: World) => world.promotions[world.playerPromotionId];
/** Dates still to come. A one-off or a taping can still be called off on the day. */
const future = (world: World, t: ShowTemplate) =>
  episodesOf(world, t.id).filter((e) => !e.result && (e.day > world.day || ((t.frequency === 'once' || t.kind === 'taping') && e.day === world.day)));

/** Weekly shows a taping can record. */
export const recordable = (world: World) => mine(world).shows.filter((s) => s.kind === 'weekly_tv' && s.frequency === 'weekly');

/** The tapings that record a show. */
export const tapingsOf = (world: World, showId: string) => mine(world).shows.filter((s) => s.records?.showId === showId);

/** The schedule part of a draft, as a show would carry it. */
const datesOf = (d: ShowDraft): ShowTemplate => ({
  id: '', name: d.name, kind: d.kind, frequency: d.frequency, dayOfWeek: d.dayOfWeek, weekOfMonth: d.weekOfMonth, month: d.month,
  day: d.day, durationMinutes: d.durationMinutes, venueSize: d.venueSize,
});

/** The player's shows a draft would push off the calendar, because it's the bigger show on their date. */
export function displaced(world: World, d: ShowDraft, editing?: ShowTemplate): ScheduledEvent[] {
  const p = mine(world);
  const t = datesOf(d);
  const to = d.frequency === 'once' ? Infinity : world.day + SCHEDULE_HORIZON;
  return occurrences(world.startDate, t, world.day, to).flatMap((day) => onDay(world, day).filter((e) => {
    if (e.promotionId !== p.id || e.result || e.templateId === editing?.id) return false;
    if (d.kind === 'taping' && e.templateId === d.records?.showId) return false;
    const other = p.shows.find((s) => s.id === e.templateId);
    return !other || showRank(t) < showRank(other);
  }));
}

/** The nights a taped show's episodes are recorded on, as a plan of their own. */
const tapingDraft = (d: ShowDraft, showId: string): ShowDraft => ({
  name: `${d.name.trim() || 'TV'} Taping`.slice(0, 40), kind: 'taping', frequency: d.recording === 'weekly' ? 'weekly' : 'monthly', dayOfWeek: d.tapeDay ?? d.dayOfWeek,
  weekOfMonth: d.tapeWeek ?? 1, month: 0, durationMinutes: d.durationMinutes, venueSize: d.venueSize, production: d.production, records: { showId },
});

/** A copy of the player's calendar with a draft on it, to see what would happen. */
function trial(world: World, d: ShowDraft, editing?: ShowTemplate): { copy: World; show: ShowTemplate } {
  const me = mine(world);
  const show: ShowTemplate = { ...datesOf(d), id: editing?.id ?? '_new' };
  const p = { ...me, shows: [...me.shows.filter((s) => s.id !== show.id && s.id !== tapingPlanOf(me, show.id)?.id), show] };
  const keep = (e: ScheduledEvent) => !e.result && (e.templateId !== show.id || (e.taped !== undefined || (d.frequency === 'weekly' && editing?.dayOfWeek === d.dayOfWeek)))
    && e.templateId !== tapingPlanOf(me, show.id)?.id;
  const copy: World = { ...world, promotions: { [p.id]: p }, events: Object.fromEntries(eventsOf(world, p.id).filter(keep).map((e) => [e.id, { ...e }])) };
  ensureSchedule(copy);
  return { copy, show };
}

/** For a draft of a taped show: the first taping night and the days its episodes go out. Empty when it's live or can't be. */
export function firstTaping(world: World, d: ShowDraft, editing?: ShowTemplate): { night: number; airs: number[] } | undefined {
  if (d.kind !== 'weekly_tv' || d.frequency !== 'weekly' || !d.recording || d.recording === 'live') return undefined;
  const { copy, show } = trial(world, d, editing);
  const plan = { ...datesOf(tapingDraft(d, show.id)), id: '_plan', records: { showId: show.id } };
  mine(copy).shows.push(plan);
  ensureSchedule(copy);
  const first = [...episodesOf(copy, plan.id)].sort((a, b) => a.day - b.day)[0];
  return first && { night: first.day, airs: episodesAt(copy, first).map((e) => e.day) };
}

/** Why a TV show can't be made the way a draft says, or ''. */
function recordingProblem(world: World, d: ShowDraft, editing?: ShowTemplate): string {
  if (!d.recording || d.recording === 'live') return '';
  if (d.kind !== 'weekly_tv' || d.frequency !== 'weekly') return 'Only a weekly TV show can be taped.';
  if (d.recording === 'weekly' && (d.tapeDay ?? d.dayOfWeek) === d.dayOfWeek) return 'Tape it on a different night from the one it airs.';
  if (d.recording === 'monthly' && d.durationMinutes > TAPING.monthlyMinutes) return `A month of episodes only fits in one night if they run ${TAPING.monthlyMinutes / 60} hours or less.`;
  const { copy, show } = trial(world, d, editing);
  const plan = tapingDraft(d, show.id);
  if (mine(copy).shows.some((s) => s.id !== show.id && s.frequency === 'weekly' && s.dayOfWeek === plan.dayOfWeek)) return 'Another of your weekly shows is on the taping night.';
  return planProblem(copy, plan);
}

/** Why a one-off can't run on its day, or ''. */
function dayProblem(world: World, d: ShowDraft, editing?: ShowTemplate): string {
  if (d.day === undefined) return 'Pick a date.';
  if (d.day < world.day) return 'That day has already gone by.';
  const p = mine(world);
  for (const e of onDay(world, d.day)) {
    if (e.promotionId !== p.id || e.templateId === editing?.id) continue;
    if (d.kind === 'taping' && e.templateId === d.records?.showId && !e.result) continue;
    if (e.result) return `${e.name} already ran that day.`;
    const other = p.shows.find((s) => s.id === e.templateId);
    // A weekly show gives up its date to an event, not to a taping of another show.
    if (other && (d.kind === 'taping' || showRank(datesOf(d)) >= showRank(other))) return `${e.name} already has that date.`;
  }
  return '';
}

/**
 * The days on which the episodes a taping would record go on the air (its first night's, for one
 * that comes back every month). Tried out on a copy of the calendar, so it's what would happen.
 */
export function wouldRecord(world: World, d: ShowDraft, editing?: ShowTemplate): number[] {
  const me = mine(world);
  if (d.kind !== 'taping' || !me.shows.some((s) => s.id === d.records?.showId)) return [];
  const t: ShowTemplate = { ...datesOf(d), id: '_draft', records: d.records };
  const p = { ...me, shows: [...me.shows.filter((s) => s.id !== editing?.id), t] };
  const events = Object.fromEntries(eventsOf(world, p.id).filter((e) => !e.result && e.templateId !== editing?.id).map((e) => [e.id, { ...e }]));
  const copy: World = { ...world, promotions: { [p.id]: p }, events };
  ensureSchedule(copy);
  const first = [...episodesOf(copy, t.id)].sort((a, b) => a.day - b.day)[0];
  return first ? episodesAt(copy, first).map((e) => e.day) : [];
}

/** Why a draft can't be saved, or ''. */
export function showProblem(world: World, d: ShowDraft, editing?: ShowTemplate): string {
  const name = d.name.trim();
  if (!name) return 'Give the show a name.';
  if (name.length > 40) return 'Keep the name to 40 characters or fewer.';
  if (mine(world).shows.some((s) => s !== editing && s.name.toLowerCase() === name.toLowerCase())) return `You already have a show called ${name}.`;
  return planProblem(world, d, editing);
}

/** Why a draft can't go on the calendar the way it's planned, whatever its name, or ''. */
export function planProblem(world: World, d: ShowDraft, editing?: ShowTemplate): string {
  const p = mine(world);
  if (d.kind === 'taping') {
    const show = recordable(world).find((s) => s.id === d.records?.showId);
    if (!show) return 'A taping records a weekly TV show. Create one first.';
    if (d.frequency === 'yearly') return 'A taping runs once, every week or once a month.';
    if (d.frequency === 'once' && !d.records?.episodes) return 'Pick how many episodes to record.';
    const n = d.records?.episodes ?? 0;
    if (n && (n < TAPING.min || n > maxEpisodes(show.durationMinutes))) return `One night fits ${TAPING.min} to ${maxEpisodes(show.durationMinutes)} episodes of ${show.name}.`;
    if (d.frequency !== 'once' && p.shows.some((s) => s !== editing && s.id !== show.id && s.frequency === 'weekly' && s.dayOfWeek === d.dayOfWeek))
      return 'Another of your weekly shows is on that night.';
  } else if (d.durationMinutes < SHOW_MINUTES.min || d.durationMinutes > SHOW_MINUTES.max) return `Shows run ${SHOW_MINUTES.min} to ${SHOW_MINUTES.max} minutes.`;
  const oneNight = editing && tapingsOf(world, editing.id).find((s) => s.frequency === 'once');
  if (oneNight && (d.kind !== 'weekly_tv' || d.frequency !== 'weekly')) return `${oneNight.name} records this show. Cancel the taping first.`;
  if (d.frequency === 'once') {
    if (d.kind === 'weekly_tv') return 'A TV show needs a regular night. Make this a special event or a house show.';
    const why = dayProblem(world, d, editing);
    if (why) return why;
  }
  if (d.kind !== 'taping' && d.frequency === 'weekly' && p.shows.some((s) => s !== editing && !(editing && s.id === tapingPlanOf(p, editing.id)?.id) && s.frequency === 'weekly' && s.dayOfWeek === d.dayOfWeek))
    return 'Another of your weekly shows is on that night.';
  if ((d.frequency === 'monthly' || d.frequency === 'yearly') && p.shows.some((s) => s !== editing && s.frequency === d.frequency && s.dayOfWeek === d.dayOfWeek
    && (s.weekOfMonth ?? -1) === d.weekOfMonth && (d.frequency === 'monthly' || s.month === d.month)))
    return 'Another of your shows already has that date.';
  if (d.flagship && (d.kind !== 'special' || d.frequency !== 'yearly')) return 'The flagship event has to be a special that runs once a year.';
  // A smaller show gives up its date, but not a card you already booked or an episode already recorded.
  const out = displaced(world, d, editing);
  const oneOff = out.find((e) => p.shows.some((s) => s.id === e.templateId && s.frequency === 'once'));
  if (oneOff) return `${oneOff.name} already has that date.`;
  const booked = out.find((e) => e.card?.length || e.taped);
  if (d.kind === 'taping' && !wouldRecord(world, d, editing).length) return 'Another taping already records those episodes.';
  if (booked) return booked.taped
    ? `${booked.name} on ${formatDate(world.startDate, booked.day, false)} is already recorded and airs that night. Pick another date.`
    : `${booked.name} on ${formatDate(world.startDate, booked.day, false)} already has a card. Clear it first, or pick another date.`;
  return recordingProblem(world, d, editing);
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

/** Write a draft's dates onto a show, dropping whatever its new frequency doesn't use. */
function setDates(world: World, t: ShowTemplate, d: ShowDraft) {
  t.frequency = d.frequency;
  t.dayOfWeek = d.frequency === 'once' ? weekday(world.startDate, d.day!) : d.dayOfWeek;
  if (d.frequency === 'monthly' || d.frequency === 'yearly') t.weekOfMonth = d.weekOfMonth; else delete t.weekOfMonth;
  if (d.frequency === 'yearly') t.month = d.month; else delete t.month;
  if (d.frequency === 'once') t.day = d.day; else delete t.day;
}

/** Add a show to the player's promotion. Its first dates go straight on the calendar. */
export function createShow(world: World, d: ShowDraft): string {
  const why = showProblem(world, d);
  if (why) return why;
  addShow(world, d);
  return '';
}

function addShow(world: World, d: ShowDraft) {
  const p = mine(world);
  // An old show's number is never used again: its episodes would count as this one's.
  let n = 1;
  const used = (id: string) => p.shows.some((s) => s.id === id) || episodesOf(world, id).length > 0;
  while (used(`${p.id}_show${n}`)) n++;
  const show = d.records && p.shows.find((s) => s.id === d.records!.showId);
  const t: ShowTemplate = {
    id: `${p.id}_show${n}`, name: d.name.trim(), kind: d.kind, dayOfWeek: d.dayOfWeek, frequency: d.frequency,
    durationMinutes: show ? show.durationMinutes * (d.records!.episodes ?? 4) : d.durationMinutes, venueSize: d.venueSize,
    ...(d.offTv && d.kind === 'weekly_tv' ? { offTv: true } : {}),
    ...(show ? { records: { ...d.records! } } : { production: d.production }),
  };
  setDates(world, t, d);
  for (const e of displaced(world, d)) removeEvent(world, e);
  p.shows.push(t);
  if (d.flagship) setFlagship(world, t, true);
  ensureSchedule(world);
  setRecording(world, t, d);
}

/** Take a show and its dates to come off the calendar. */
function dropShow(world: World, t: ShowTemplate) {
  const p = mine(world);
  p.shows = p.shows.filter((x) => x !== t);
  for (const e of future(world, t)) removeEvent(world, e);
}

/** Does a draft tape the show differently from how it's taped now? */
function retapes(world: World, t: ShowTemplate, d: ShowDraft) {
  const plan = tapingPlanOf(mine(world), t.id);
  const can = d.kind === 'weekly_tv' && d.frequency === 'weekly';
  // A draft that says nothing about it leaves things as they are.
  if (can && !d.recording) return false;
  const want = can ? d.recording! : 'live';
  if (!plan) return want !== 'live';
  return want !== (plan.frequency === 'weekly' ? 'weekly' : 'monthly') || plan.dayOfWeek !== (d.tapeDay ?? d.dayOfWeek)
    || (want === 'monthly' && (plan.weekOfMonth ?? -1) !== (d.tapeWeek ?? 1));
}

/** Give a show the taping nights its draft asks for. Call it once the old ones are gone. */
function setRecording(world: World, t: ShowTemplate, d: ShowDraft) {
  if (d.kind === 'weekly_tv' && d.frequency === 'weekly' && d.recording && d.recording !== 'live') addShow(world, tapingDraft(d, t.id));
}

/**
 * Change a show. The name, length and venue apply to every date still to come, booked or not.
 * A weekly show changing night and a one-off changing date move with their cards; other date
 * changes redraw the dates that have no card yet.
 */
export function updateShow(world: World, templateId: string, d: ShowDraft): string {
  const p = mine(world);
  const t = p.shows.find((s) => s.id === templateId);
  if (!t) return 'Show not found.';
  const why = showProblem(world, d, t);
  if (why) return why;
  if ((t.frequency === 'once') !== (d.frequency === 'once') || (t.kind === 'taping') !== (d.kind === 'taping')) return 'Create a new show for that.';
  // New taping nights: the old ones go first, so they're not in the way.
  const plan = tapingPlanOf(p, t.id);
  const retape = t.kind !== 'taping' && retapes(world, t, d);
  const before = draftOf(t, world);
  if (retape && plan) { dropShow(world, plan); ensureSchedule(world); }
  const datesMoved = d.frequency !== t.frequency || (d.frequency === 'once' ? d.day !== t.day
    : d.dayOfWeek !== t.dayOfWeek || (d.frequency !== 'weekly' && d.weekOfMonth !== (t.weekOfMonth ?? -1)) || (d.frequency === 'yearly' && d.month !== t.month));
  if (datesMoved) for (const e of displaced(world, d, t)) removeEvent(world, e);
  if (d.frequency === 'weekly' && t.frequency === 'weekly' && d.dayOfWeek !== t.dayOfWeek) {
    const moved = moveShowNight(world, p.id, t.id, d.dayOfWeek);
    if (moved) {
      if (retape && plan) setRecording(world, t, before);
      return moved;
    }
  }
  const redraw = datesMoved && !(d.frequency === 'weekly' && t.frequency === 'weekly') && d.frequency !== 'once';
  const old = t.name;
  const name = d.name.trim();
  for (const e of future(world, t)) {
    if (e.name === t.name) e.name = name;
    if (d.kind === 'taping') e.records = { ...d.records! };
    else if (!e.taped) e.durationMinutes = d.durationMinutes;
    if (!e.taped) e.venueSize = d.venueSize;
    e.kind = d.kind;
    if (d.frequency === 'once' && d.day !== e.day) rescheduleEvent(world, e, d.day!);
  }
  Object.assign(t, { name, kind: d.kind, venueSize: d.venueSize });
  if (d.kind === 'taping') t.records = { ...d.records! };
  else Object.assign(t, { durationMinutes: d.durationMinutes, production: d.production });
  setDates(world, t, d);
  if (Boolean(d.flagship) !== Boolean(t.flagship)) setFlagship(world, t, Boolean(d.flagship));
  if (d.kind === 'weekly_tv' && d.offTv) t.offTv = true; else delete t.offTv;
  if (redraw) for (const e of future(world, t)) if (!e.card?.length && !e.taped) removeEvent(world, e);
  if (plan && !retape) {
    // Same nights: they follow the show's name and building.
    if (plan.venueSize !== d.venueSize) { plan.venueSize = d.venueSize; for (const e of future(world, plan)) e.venueSize = d.venueSize; }
    if (name !== old) {
      const to = tapingDraft(d, t.id).name;
      for (const e of future(world, plan)) if (e.name === plan.name) e.name = to;
      plan.name = to;
    }
  }
  ensureSchedule(world);
  if (retape) setRecording(world, t, d);
  return '';
}

/** Stop running a show. Dates still to come are taken off the calendar, and so are the tapings that record it. */
export function cancelShow(world: World, templateId: string): string {
  const p = mine(world);
  const t = p.shows.find((s) => s.id === templateId);
  if (!t) return 'Show not found.';
  const regular = (s: ShowTemplate) => s.frequency !== 'once' && s.kind !== 'taping';
  if (regular(t) && !p.shows.some((s) => s !== t && regular(s))) return 'You need at least one regular show.';
  for (const s of [t, ...tapingsOf(world, t.id)]) dropShow(world, s);
  ensureSchedule(world);
  return '';
}

/** One-offs that have run leave the list of shows. Their reports stay. */
export function dropPastShows(world: World) {
  const p = mine(world);
  if (p.shows.some((s) => s.frequency === 'once' && s.day! < world.day)) p.shows = p.shows.filter((s) => s.frequency !== 'once' || s.day! >= world.day);
}

/** The next day a show is on, past the calendar's horizon too. */
export function nextDate(world: World, templateId: string): number | undefined {
  const ev: ScheduledEvent | undefined = [...episodesOf(world, templateId)]
    .filter((e) => !e.result && e.day >= world.day).sort((a, b) => a.day - b.day)[0];
  if (ev) return ev.day;
  const t = world.promotions[world.playerPromotionId].shows.find((s) => s.id === templateId);
  return t ? occurrences(world.startDate, t, world.day, world.day + 400)[0] : undefined;
}

export interface PlannedDate { show: ShowTemplate; day: number }

/** Dates of the player's shows past the eight weeks the calendar keeps bookable. */
export function plannedDates(world: World, from: number, to: number): PlannedDate[] {
  const start = Math.max(from, world.day + SCHEDULE_HORIZON + 1);
  if (to < start) return [];
  const out = new Map<number, PlannedDate>();
  const p = mine(world);
  for (const show of [...p.shows].sort((a, b) => showRank(a) - showRank(b))) {
    if (show.frequency === 'once') continue;
    for (const day of occurrences(world.startDate, show, start, to)) {
      if (out.has(day) || onDay(world, day).some((e) => e.promotionId === p.id)) continue;
      out.set(day, { show, day });
    }
  }
  return [...out.values()];
}

/** A new show starting on a date the player picked: just that day, with the dates it would repeat on already worked out. */
export function draftFor(world: World, day: number, base: Omit<ShowDraft, 'day' | 'dayOfWeek' | 'weekOfMonth' | 'month' | 'frequency'>): ShowDraft {
  return {
    ...base, frequency: 'once', day, dayOfWeek: weekday(world.startDate, day), weekOfMonth: weekOfMonth(world.startDate, day),
    month: new Date(Date.parse(`${world.startDate}T00:00:00Z`) + day * 86_400_000).getUTCMonth(),
  };
}

export const draftOf = (t: ShowTemplate, world?: World): ShowDraft => ({
  name: t.name, kind: t.kind, frequency: t.frequency, dayOfWeek: t.dayOfWeek, weekOfMonth: t.weekOfMonth ?? -1,
  month: t.month ?? 0, durationMinutes: t.durationMinutes, venueSize: t.venueSize,
  production: world ? productionOf(world.promotions[world.playerPromotionId], t) : t.production ?? 3,
  flagship: Boolean(t.flagship),
  ...(t.day !== undefined ? { day: t.day } : {}),
  ...(t.records ? { records: { ...t.records } } : {}),
  ...(t.kind === 'weekly_tv' && world ? recordingDraft(world, t) : {}),
  ...(t.offTv ? { offTv: true } : {}),
});

function recordingDraft(world: World, t: ShowTemplate): Partial<ShowDraft> {
  const p = mine(world);
  const plan = tapingPlanOf(p, t.id);
  return { recording: recordingOf(p, t), ...(plan ? { tapeDay: plan.dayOfWeek, tapeWeek: plan.weekOfMonth ?? 1 } : {}) };
}

/** Is there a card still to book on this show? */
export const needsCard = (e: ScheduledEvent) => isOpen(e) && !e.card?.length;
