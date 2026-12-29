// TV tapings: one night, one building, one or more episodes of a weekly show.
//
// How a TV show is made is a choice on the show itself: live every week, taped a few days
// ahead every week, or a month of episodes in one night. A taped show has a companion template
// (kind 'taping', `records` pointing at it) that puts its taping nights on the calendar.
//
// The episodes keep their own cards and air on their own dates, but everything on them is
// wrestled the night of the taping. A company pays for one venue, one crew and one TV truck,
// and wrestlers on a per-appearance deal are paid once. In return it sells tickets one night
// instead of several, the crowd is tired by the last hours, people find out what happened
// before it airs, and a card can't change once it's recorded.

import { episodesOf, isOpen } from './eventindex';
import { PRODUCTION, VENUES, productionOf, showCosts, type ShowCosts } from './economy';
import type { MatchSegment, Promotion, ScheduledEvent, Segment, ShowTemplate, Title, VenueSize, World } from './types';

export const TAPING = {
  /** Episodes one night can record, and the hours of wrestling a crowd will sit through. */
  min: 2, max: 8, minutes: 480,
  /** Each extra episode, as a share of the first one's crew and TV truck. */
  crew: 0.1, tv: 0.4,
  /** The TV truck without a live feed, and a crew that can stop and do it again, as a share of what going live costs. */
  truck: 0.6, noLiveCrew: 0.85,
  /** Longest episode a month of which still fits in one night. */
  monthlyMinutes: 120,
  /** A long night sells: more fans, and a dearer ticket, for each extra episode (up to the caps). */
  crowd: 0.08, crowdCap: 0.4, ticket: 0.2, ticketCap: 1,
  /** Rating points a segment loses for every hour the crowd has already sat through after the first one, and the most it can lose. */
  tired: 1.2, freshMinutes: 60, tiredCap: 8,
  /** Viewers who don't bother because it isn't live. */
  notLive: 0.03,
  /** Viewers lost to spoilers for every week an episode waits, more when a title changed hands, and the most. */
  spoiler: 0.015, titleSpoiler: 0.03, spoilerCap: 0.15,
} as const;

/** How a weekly TV show is made. */
export type Recording = 'live' | 'weekly' | 'monthly';
/** Episodes a monthly taping usually records. */
export const MONTH_EPISODES = 4;

/** The template that puts a taped show's nights on the calendar. */
export const tapingPlanOf = (p: Promotion, showId: string): ShowTemplate | undefined =>
  p.shows.find((s) => s.kind === 'taping' && s.frequency !== 'once' && s.records?.showId === showId);

export function recordingOf(p: Promotion, show: Pick<ShowTemplate, 'id'>): Recording {
  const plan = tapingPlanOf(p, show.id);
  return !plan ? 'live' : plan.frequency === 'weekly' ? 'weekly' : 'monthly';
}

/** What one date of a show costs, before the wrestlers: for a taped show, its share of the night. */
export function episodeCosts(p: Promotion, show: ShowTemplate, televised: boolean, how: Recording = recordingOf(p, show)): ShowCosts {
  if (how === 'live') return showCosts(p, show, televised);
  const n = how === 'weekly' ? 1 : MONTH_EPISODES;
  const c = tapingCosts(p, show, show.venueSize, n, televised);
  return { venue: c.venue / n, crew: c.crew / n, tv: c.tv / n, talent: 0 };
}

/** How many episodes of a show fit in one night. */
export const maxEpisodes = (minutes: number) => Math.max(TAPING.min, Math.min(TAPING.max, Math.floor(TAPING.minutes / minutes)));

/** The episodes a taping records (or recorded), in the order they air. */
export const episodesAt = (world: World, taping: ScheduledEvent): ScheduledEvent[] =>
  (taping.records ? episodesOf(world, taping.records.showId).filter((e) => e.tapedAt === taping.id).sort((a, b) => a.day - b.day) : []);

/** The taping an episode is recorded at. */
export const tapingOf = (world: World, ep: ScheduledEvent): ScheduledEvent | undefined => (ep.tapedAt ? world.events[ep.tapedAt] : undefined);

/** The other episodes recorded the same night. */
export const sameNight = (world: World, ep: ScheduledEvent): ScheduledEvent[] => {
  const t = tapingOf(world, ep);
  return t ? episodesAt(world, t).filter((e) => e.id !== ep.id) : [];
};

/** How a show went: what it recorded counts before it airs too. */
export const resultOf = (e: ScheduledEvent) => e.result ?? e.taped?.result;

/** What a taping costs before the wrestlers paid per appearance. */
export function tapingCosts(p: Promotion, show: Pick<ShowTemplate, 'production' | 'durationMinutes'>, venueSize: VenueSize, episodes: number, televised: boolean): ShowCosts {
  const level = PRODUCTION[productionOf(p, show)];
  const extra = Math.max(0, episodes - 1);
  return {
    venue: VENUES[venueSize].cost,
    crew: Math.round(level.crew * TAPING.noLiveCrew * (1 + TAPING.crew * extra)),
    tv: televised ? Math.round((show.durationMinutes / 60) * level.tvPerHour * TAPING.truck * (1 + TAPING.tv * extra)) : 0,
    talent: 0,
  };
}

/** What a longer night does for the crowd and the ticket price. */
export const tapingDraw = (episodes: number) => ({
  crowd: 1 + Math.min(TAPING.crowdCap, TAPING.crowd * Math.max(0, episodes - 1)),
  ticket: 1 + Math.min(TAPING.ticketCap, TAPING.ticket * Math.max(0, episodes - 1)),
});

/** Rating points every segment of an episode loses because the crowd has been there for hours. */
export function tiredCrowd(world: World, ep: ScheduledEvent): number {
  const before = sameNight(world, ep).filter((e) => e.day < ep.day).reduce((n, e) => n + e.durationMinutes, 0);
  return Math.round(Math.min(TAPING.tiredCap, Math.max(0, (before - TAPING.freshMinutes) / 60) * TAPING.tired) * 10) / 10;
}

/** Share of an episode's viewers lost because it was recorded: it isn't live, and some already know what happens. */
export function spoilers(taping: number, airs: number, titleChange: boolean): number {
  const weeks = (airs - taping) / 7;
  if (weeks <= 0) return 0;
  return Math.round(Math.min(TAPING.spoilerCap, TAPING.notLive + weeks * TAPING.spoiler + (titleChange ? TAPING.titleSpoiler : 0)) * 1000) / 1000;
}

const people = (s: Segment) => (s.kind === 'match' ? s.sides.flat() : s.participants);

/** Matches a wrestler already has on the other episodes of the same night. */
export const matchesThatNight = (world: World, ep: ScheduledEvent, wid: string) =>
  sameNight(world, ep).reduce((n, e) => n + (e.card ?? []).filter((s) => s.kind === 'match' && people(s).includes(wid)).length, 0);

const decides = (s: MatchSegment) => !['dq', 'countout', 'no_contest', 'draw'].includes(s.finish);

/**
 * Who holds a title when an episode is recorded: today's champion, unless an earlier episode
 * of the same night is booked to crown someone else. Undefined when that match is left to chance.
 */
export function championFor(world: World, ep: ScheduledEvent, title: Title): string[] | undefined {
  let holders: string[] | undefined = title.holderIds;
  for (const e of sameNight(world, ep)) {
    if (e.day >= ep.day || !isOpen(e)) continue;
    for (const s of e.card ?? []) {
      if (s.kind !== 'match' || s.titleId !== title.id || !decides(s)) continue;
      if (s.randomWinner) holders = undefined;
      else if (s.winner !== null && s.sides[s.winner]?.length) holders = s.sides[s.winner];
    }
  }
  return holders;
}

/** Titles already on the line on another episode of the same night. */
export const titlesThatNight = (world: World, ep: ScheduledEvent): Set<string> =>
  new Set(sameNight(world, ep).flatMap((e) => (e.card ?? []).flatMap((s) => (s.kind === 'match' && s.titleId ? [s.titleId] : []))));
