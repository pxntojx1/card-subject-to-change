// Quick lookups over a save's shows.
//
// A long save holds thousands of finished shows, and most questions are about a handful of
// them: tonight's, this promotion's, the last few episodes. The index answers those without
// walking the whole calendar. It lives outside the save (nothing here is stored) and is built
// the first time it's needed. Add and remove shows through addEvent and removeEvent so it
// stays right; a daily count catches anything that slipped past.

import type { ScheduledEvent, World } from './types';

interface Index {
  day: number;
  count: number;
  byDay: Map<number, ScheduledEvent[]>;
  byPromotion: Map<string, ScheduledEvent[]>;
  byTemplate: Map<string, ScheduledEvent[]>;
  lastDay: number;
}

/** A show with a card still to run: not over, not recorded already, and not a taping itself (its episodes hold the cards). */
export const isOpen = (e: ScheduledEvent) => !e.result && !e.taped && e.kind !== 'taping';

/** The night a card is wrestled: the taping's for an episode recorded ahead, its own day for the rest. */
export const nightOf = (e: Pick<ScheduledEvent, 'day' | 'night'>) => e.night ?? e.day;

const indexes = new WeakMap<object, Index>();

const push = <K>(m: Map<K, ScheduledEvent[]>, k: K, e: ScheduledEvent) => {
  const list = m.get(k);
  if (list) list.push(e); else m.set(k, [e]);
};

function note(ix: Index, e: ScheduledEvent) {
  push(ix.byDay, e.day, e);
  push(ix.byPromotion, e.promotionId, e);
  if (e.templateId) push(ix.byTemplate, e.templateId, e);
  ix.lastDay = Math.max(ix.lastDay, e.day);
  ix.count++;
}

function indexOf(world: World): Index {
  let ix = indexes.get(world.events);
  if (ix && ix.day !== world.day) {
    if (Object.keys(world.events).length !== ix.count) ix = undefined;
    else ix.day = world.day;
  }
  if (!ix) {
    ix = { day: world.day, count: 0, byDay: new Map(), byPromotion: new Map(), byTemplate: new Map(), lastDay: 0 };
    for (const e of Object.values(world.events)) note(ix, e);
    indexes.set(world.events, ix);
  }
  return ix;
}

export function addEvent(world: World, e: ScheduledEvent) {
  const ix = indexes.get(world.events);
  if (world.events[e.id]) removeEvent(world, world.events[e.id]);
  world.events[e.id] = e;
  if (ix) note(ix, e);
}

/** Take a show off the calendar. Call it before changing the show's day or id. */
export function removeEvent(world: World, e: ScheduledEvent) {
  if (world.events[e.id] !== e) return;
  const ix = indexes.get(world.events);
  delete world.events[e.id];
  if (!ix) return;
  for (const list of [ix.byDay.get(e.day), ix.byPromotion.get(e.promotionId), e.templateId ? ix.byTemplate.get(e.templateId) : undefined]) {
    const i = list?.indexOf(e) ?? -1;
    if (i >= 0) list!.splice(i, 1);
  }
  ix.count--;
}

const NONE: readonly ScheduledEvent[] = [];

/** Every show on a day. Read-only: copy before sorting. */
export const onDay = (world: World, day: number): readonly ScheduledEvent[] => indexOf(world).byDay.get(day) ?? NONE;

/** Every show of a promotion, run or not, oldest booking first. */
export const eventsOf = (world: World, promotionId: string): readonly ScheduledEvent[] => indexOf(world).byPromotion.get(promotionId) ?? NONE;

/** Every episode of a show. */
export const episodesOf = (world: World, templateId: string): readonly ScheduledEvent[] => indexOf(world).byTemplate.get(templateId) ?? NONE;

/** Shows from one day to another, both included, in date order. */
export function eventsBetween(world: World, from: number, to = Infinity): ScheduledEvent[] {
  const ix = indexOf(world);
  const out: ScheduledEvent[] = [];
  for (let d = Math.max(0, from); d <= Math.min(to, ix.lastDay); d++) {
    const list = ix.byDay.get(d);
    if (list) out.push(...list);
  }
  return out;
}

/** The shows fans of a promotion got to see in the last few days, today included. */
export const showsRan = (world: World, promotionId: string, days: number): ScheduledEvent[] =>
  eventsBetween(world, world.day - days + 1, world.day).filter((e) => e.promotionId === promotionId && e.kind !== 'taping' && Boolean(e.result));

/** The last few finished episodes of a show, newest first. */
export function lastEpisodes(world: World, templateId: string, n: number): ScheduledEvent[] {
  // Moved shows can sit a little out of order, so sort a tail that's long enough to cover them.
  const list = episodesOf(world, templateId);
  const past: ScheduledEvent[] = [];
  for (let i = list.length - 1; i >= 0 && past.length < n + 12; i--) if (list[i].result) past.push(list[i]);
  return past.sort((a, b) => b.day - a.day).slice(0, n);
}
