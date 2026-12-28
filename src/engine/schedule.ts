import { addEvent, eventsBetween, eventsOf, onDay, removeEvent } from './eventindex';
import type { Promotion, ScheduledEvent, ShowTemplate, World } from './types';
import { activePromotions } from './deals';
import { occurrences } from './calendar';

export const SCHEDULE_HORIZON = 56;

/** Make sure every promotion's recurring shows are on the calendar for the next weeks. */
export function ensureSchedule(world: World, horizon = SCHEDULE_HORIZON) {
  const from = world.day;
  const to = world.day + horizon;
  for (const p of activePromotions(world)) {
    layOut(world, p, p.shows, from, to);
    if (p.id === world.playerPromotionId) assignEpisodes(world, p, from, to);
  }
}

/** Put a promotion's dates between two days on the calendar. The bigger show takes a contested date. */
function layOut(world: World, p: Promotion, shows: ShowTemplate[], from: number, to: number) {
  // The day, and the show a taping that night records: that one can share the date.
  const taken = new Map<number, string | undefined>();
  const order = [...shows].sort((a, b) => showRank(a) - showRank(b));
  for (const t of order) {
    // A one-off goes on the calendar the moment it's created, however far away it is.
    for (const day of occurrences(world.startDate, t, from, t.frequency === 'once' ? Infinity : to)) {
      const id = `e_${t.id}_${day}`;
      const there: ScheduledEvent | undefined = world.events[id];
      if (taken.has(day) && taken.get(day) !== t.id) {
        // Put there before the bigger show existed. With a card or a recording on it, it stays.
        if (there && canGo(there, world.day)) removeEvent(world, there);
        continue;
      }
      // A smaller show already has a card for that night, or was recorded for it: the date is gone.
      if (!there && onDay(world, day).some((e) => e.promotionId === p.id && e.templateId !== t.records?.showId && e.records?.showId !== t.id && !canGo(e, world.day))) continue;
      taken.set(day, t.records?.showId);
      if (there) continue;
      const ev: ScheduledEvent = {
        id, promotionId: p.id, templateId: t.id, name: t.name, kind: t.kind, day,
        durationMinutes: t.durationMinutes, venueSize: t.venueSize, region: p.homeRegion, flagship: t.flagship,
        ...(t.records ? { records: { ...t.records } } : {}),
      };
      addEvent(world, ev);
    }
  }
}

/** Can this date be given to a bigger show? */
const canGo = (e: ScheduledEvent, today: number) => !e.result && !e.taped && !e.card?.length && e.day > today;

/** Who keeps a contested date: a one-off or the yearly event first, then monthly specials, tapings and weekly shows. */
export const showRank = (t: Pick<ShowTemplate, 'frequency' | 'kind'>) =>
  (t.kind === 'taping' ? 2 : t.frequency === 'once' || t.frequency === 'yearly' ? 0 : t.frequency === 'monthly' ? 1 : 3);

/** Longest stretch of weeks one taping can cover. */
const TAPING_WEEKS = 9;

/**
 * Hand every taping the episodes it records: the show's next ones from that night on, in the
 * order they air. Worked out again whenever the calendar changes, so a moved or cancelled
 * taping lets go of its episodes and their cards stay with them.
 */
function assignEpisodes(world: World, p: Promotion, from: number, to: number) {
  const tapings = eventsOf(world, p.id).filter((e) => e.kind === 'taping' && !e.result).sort((a, b) => a.day - b.day);
  const waiting = () => eventsOf(world, p.id).filter((e) => !e.result && !e.taped);
  if (!tapings.length && !waiting().some((e) => e.tapedAt)) return;
  // Episodes a taping needs may be further away than the calendar goes.
  const far = Math.max(to, ...tapings.map((t) => t.day + 7 * (t.records?.episodes ?? 5) + 7));
  if (far > to) layOut(world, p, p.shows.filter((s) => s.kind !== 'taping'), from, far);

  const given = new Map<ScheduledEvent, ScheduledEvent>();
  for (const t of tapings) {
    const plan = t.records;
    const template = p.shows.find((s) => s.id === t.templateId);
    const next = tapings.find((x) => x.day > t.day && x.records?.showId === plan?.showId)?.day
      ?? (template ? occurrences(world.startDate, template, t.day + 1, t.day + 7 * TAPING_WEEKS)[0] : undefined);
    const last = plan?.episodes || next === undefined ? t.day + 7 * TAPING_WEEKS + 7 * (plan?.episodes ?? 0) : next - 1;
    const pick = () => waiting()
      .filter((e) => e.templateId === plan?.showId && e.day >= t.day && e.day <= last && !given.has(e))
      .sort((a, b) => a.day - b.day)
      .slice(0, plan?.episodes ?? TAPING_WEEKS);
    let eps = pick();
    // Specials and earlier tapings can push the last episodes further away.
    for (let end = far; plan?.episodes && eps.length < plan.episodes && end < last;) {
      end += 28;
      layOut(world, p, p.shows.filter((s) => s.kind !== 'taping'), from, end);
      eps = pick();
    }
    for (const e of eps) given.set(e, t);
    // Nothing left to record: an earlier taping already covers these weeks.
    if (!eps.length) removeEvent(world, t);
    else t.durationMinutes = eps.reduce((n, e) => n + e.durationMinutes, 0);
  }
  for (const e of waiting()) {
    const t = given.get(e);
    if (t) { e.tapedAt = t.id; e.night = t.day; } else { delete e.tapedAt; delete e.night; }
  }
}

/** Move a show to another day, keeping its card and everything that points at it. */
export function rescheduleEvent(world: World, e: ScheduledEvent, day: number) {
  const old = e.id;
  const id = `e_${e.templateId}_${day}`;
  removeEvent(world, e);
  Object.assign(e, { id, day });
  addEvent(world, e);
  for (const post of [...(world.feed ?? []), ...(world.saved ?? [])]) if (post.bookedEventId === old) post.bookedEventId = id;
  for (const o of Object.values(world.events)) {
    for (const a of o.announces ?? []) if (a.eventId === old) a.eventId = id;
    if (o.tapedAt === old) o.tapedAt = id;
  }
}

export function eventsOn(world: World, day: number): ScheduledEvent[] {
  return [...onDay(world, day)];
}

export function upcomingEvents(world: World, promotionId?: string, days = 28): ScheduledEvent[] {
  return eventsBetween(world, world.day, world.day + days).filter((e) => !promotionId || e.promotionId === promotionId);
}
