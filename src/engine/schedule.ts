import type { ScheduledEvent, World } from './types';
import { activePromotions } from './deals';
import { occurrences } from './calendar';

export const SCHEDULE_HORIZON = 56;

/** Make sure every promotion's recurring shows are on the calendar for the next weeks. */
export function ensureSchedule(world: World, horizon = SCHEDULE_HORIZON) {
  const from = world.day;
  const to = world.day + horizon;
  for (const p of activePromotions(world)) {
    const taken = new Set<number>();
    // Yearly flagship first, then monthly specials, then weekly shows: a bigger show takes the date.
    const order = [...p.shows].sort((a, b) => rank(a.frequency) - rank(b.frequency));
    for (const t of order) {
      for (const day of occurrences(world.startDate, t, from, to)) {
        const id = `e_${t.id}_${day}`;
        if (world.events[id]) {
          taken.add(day);
          continue;
        }
        if (taken.has(day)) continue;
        taken.add(day);
        const ev: ScheduledEvent = {
          id, promotionId: p.id, templateId: t.id, name: t.name, kind: t.kind, day,
          durationMinutes: t.durationMinutes, venueSize: t.venueSize, region: p.homeRegion, flagship: t.flagship,
        };
        world.events[id] = ev;
      }
    }
  }
}

const rank = (f: string) => (f === 'yearly' ? 0 : f === 'monthly' ? 1 : 2);

export function eventsOn(world: World, day: number): ScheduledEvent[] {
  return Object.values(world.events).filter((e) => e.day === day);
}

export function upcomingEvents(world: World, promotionId?: string, days = 28): ScheduledEvent[] {
  return Object.values(world.events)
    .filter((e) => e.day >= world.day && e.day <= world.day + days && (!promotionId || e.promotionId === promotionId))
    .sort((a, b) => a.day - b.day);
}
