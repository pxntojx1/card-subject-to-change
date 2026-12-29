// Running a TV taping, and airing what it recorded (the rules are in tapings.ts).

import { nightOf } from './eventindex';
import type { EventResult, RegionId, ScheduledEvent, Segment, World, Wrestler } from './types';
import type { Rng } from './rng';
import { formatDate } from './calendar';
import { cardIssues, participantsOf } from './card';
import { worksFor } from './deals';
import { formatMoney, formatViewers, productionGap, productionOf } from './economy';
import { addInbox } from './inbox';
import { deliverAnnouncements, punishBroken, suggestFollowUp } from './promote';
import { starsLabel } from './ratings/wrestler';
import { REGION_IDS } from './regions';
import { retireAfterFarewell } from './retirement';
import { appearanceFees, bestSegment, broadcast, exposure, moveFans, perform, sellTickets, topDrawOf } from './sim';
import { incidentPost } from './social';
import { sideName } from './teams';
import { contractForTemplate } from './tv';
import { episodesAt, spoilers, tapingCosts, tapingDraw, tapingOf } from './tapings';
import { clamp, mean, round1 } from './util';
import { autoBook } from './booking';

/** Extra wear for every match after the first on the same night. */
const SECOND_MATCH_WEAR = 10;

const titleChanges = (r: EventResult) => r.segments.some((s) => s.notes.some((n) => n.startsWith('NEW CHAMPION')));

/**
 * Someone got hurt or lost a title earlier in the night, so a card booked days ago may not
 * work any more. A belt that changed hands comes off the match; anyone who can't go is
 * replaced. Returns what changed, in words.
 */
function repairCard(world: World, ep: ScheduledEvent, rng: Rng): string[] {
  const out: string[] = [];
  const errors = (seg: Segment) => cardIssues(world, ep, ep.card!).filter((i) => i.level === 'error' && i.segmentId === seg.id);
  const say = (seg: Segment) => (seg.kind === 'match' ? seg.sides.map((s) => sideName(world, s)).join(' vs ') : `the segment with ${participantsOf(seg).map((id) => world.wrestlers[id]?.name).join(', ')}`);
  let dropped = false;
  for (const seg of [...(ep.card ?? [])]) {
    if (!errors(seg).length) continue;
    if (seg.kind === 'match' && seg.titleId) {
      const t = world.titles[seg.titleId];
      if (t.holderIds.length && !t.holderIds.some((id) => participantsOf(seg).includes(id))) {
        delete seg.titleId;
        out.push(`${ep.name}, ${formatDate(world.startDate, ep.day, false)}: the ${t.name} had just changed hands, so ${say(seg)} went ahead without it.`);
        if (!errors(seg).length) continue;
      }
    }
    ep.card = ep.card!.filter((s) => s !== seg);
    dropped = true;
    out.push(`${ep.name}, ${formatDate(world.startDate, ep.day, false)}: ${say(seg)} couldn't go ahead and was replaced.`);
  }
  if (dropped) ep.card = autoBook(world, ep, rng);
  return out;
}

const popularityOf = (ws: Wrestler[]) => new Map(ws.map((w) => [w, { ...w.popularity }]));

/** Take back what a taping did to everyone's popularity: it counts once the episode airs. */
function holdPopularity(before: Map<Wrestler, Record<RegionId, number>>) {
  const held: Record<string, Partial<Record<RegionId, number>>> = {};
  for (const [w, was] of before) {
    for (const r of REGION_IDS) {
      const d = round1(w.popularity[r] - was[r]);
      if (d) (held[w.id] ??= {})[r] = d;
    }
    w.popularity = was;
  }
  return held;
}

/** How much each running feud heated up or cooled down since `was`. */
function heatMoved(world: World, was: Map<string, number>) {
  const held: Record<string, number> = {};
  for (const [id, h] of was) {
    const d = round1((world.feuds[id]?.heat ?? h) - h);
    if (d) held[id] = d;
  }
  return held;
}

/** The night of a taping: every episode in turn, in front of the same crowd. */
export function runTaping(world: World, ev: ScheduledEvent, rng: Rng): EventResult {
  const p = world.promotions[ev.promotionId];
  const eps = episodesAt(world, ev);
  const show = p.shows.find((s) => s.id === ev.records?.showId);
  const changes: string[] = [];
  const worked = new Map<string, number>();
  const cast = new Set<Wrestler>();
  let pull = 0;
  let hours = 0;
  const everyone = Object.values(world.wrestlers).filter((w) => worksFor(w, p.id));

  for (const ep of eps) {
    if (hours > 0 && ep.card?.length) changes.push(...repairCard(world, ep, rng));
    const before = popularityOf(everyone);
    const heat = new Map(Object.values(world.feuds).filter((f) => f.promotionId === p.id && !f.endedDay).map((f) => [f.id, f.heat]));
    const x = perform(world, ep, rng);
    for (const s of x.card) {
      if (s.kind !== 'match') continue;
      for (const id of participantsOf(s)) {
        const n = (worked.get(id) ?? 0) + 1;
        worked.set(id, n);
        if (n > 1) world.wrestlers[id].condition = clamp(world.wrestlers[id].condition - SECOND_MATCH_WEAR);
      }
    }
    x.participants.forEach((w) => cast.add(w));
    pull = Math.max(pull, x.buzz.attendance + x.blowoffDraw);
    ep.taped = {
      result: {
        rating: x.rating, segments: x.segments, attendance: 0, gate: 0, tvRevenue: 0, ppvRevenue: 0, expenses: 0, production: x.level,
        ...(ep.adverts?.length ? { buzz: { attendance: x.buzz.attendance, viewers: x.buzz.viewers, broken: x.buzz.broken } } : {}),
      },
      popularity: holdPopularity(before),
      heat: heatMoved(world, heat),
    };
    hours += ep.durationMinutes / 60;
  }

  // The building got angrier as the night went on. The rest of the country only will as the episodes air.
  for (const ep of eps) for (const [id, d] of Object.entries(ep.taped!.heat)) {
    const f = world.feuds[id];
    if (f && !f.endedDay) f.heat = round1(clamp(f.heat - d));
  }

  const level = productionOf(p, show ?? {});
  const gap = productionGap(p, level);
  const people = [...cast];
  const topDraw = topDrawOf(people, ev.region);
  const draw = tapingDraw(eps.length);
  const { attendance, gate, merch, crowded } = sellTickets(world, ev, { topDraw, level, gap, pull, crowd: draw.crowd, ticket: draw.ticket, open: people.length > 0 }, rng);
  const costs = tapingCosts(p, show ?? { durationMinutes: 60 }, ev.venueSize, eps.length, Boolean(show && contractForTemplate(world, show.id)));
  costs.talent = appearanceFees(people, ev);
  const expenses = Math.round(costs.venue + costs.crew + costs.tv + costs.talent);
  p.money += gate + merch - expenses;

  const rating = eps.length ? round1(mean(eps.map((e) => e.taped!.result.rating))) : 0;
  moveFans(world, ev, rating, liveOnly(exposure(world, ev), ev.region));
  for (const ep of eps) ep.taped!.result.attendance = attendance;
  const result: EventResult = {
    rating, segments: [], attendance, gate, tvRevenue: 0, ppvRevenue: 0, merch, expenses, costs, production: level,
    ...(crowded ? { crowded } : {}), ...(changes.length ? { changes } : {}),
  };
  ev.result = result;
  for (const ep of eps) {
    suggestFollowUp(world, ep, ep.taped!.result.segments);
    retireAfterFarewell(world, ep);
  }
  leak(world, ev, eps);

  addInbox(world, {
    category: 'show',
    title: `${ev.name}: ${eps.length === 1 ? '1 episode' : `${eps.length} episodes`} recorded`,
    body: [
      `${formatDate(world.startDate, ev.day)} · Attendance ${attendance.toLocaleString('en-US')} · Gate ${formatMoney(gate)}`,
      ...eps.map((e) => `${e.name}, ${formatDate(world.startDate, e.day, false)}: ${e.taped!.result.rating} (${starsLabel(e.taped!.result.rating)})`),
      crowded ? `You have run a lot of shows lately, so about ${Math.round(crowded * 100)}% of the crowd stayed home.` : '',
      ...changes,
    ].filter(Boolean).join('\n'),
    ref: { type: 'event', id: ev.id },
  });
  return result;
}

const liveOnly = (exp: Record<RegionId, number>, region: RegionId) =>
  Object.fromEntries(REGION_IDS.map((r) => [r, r === region ? exp[r] : 0])) as Record<RegionId, number>;

/** Fans in the building talk: a title change is on the timeline before anyone gets home. */
function leak(world: World, ev: ScheduledEvent, eps: ScheduledEvent[]) {
  if (ev.promotionId !== world.playerPromotionId) return;
  for (const ep of eps) {
    if (ep.day <= ev.day) continue;
    const seg = ep.card?.find((s, i) => s.kind === 'match' && s.titleId && ep.taped!.result.segments[i]?.notes.some((n) => n.startsWith('NEW CHAMPION')));
    if (seg?.kind !== 'match' || seg.winner === null) continue;
    incidentPost(world, `spoiler:${ep.id}`, ev.promotionId, 'insider', [
      'SPOILER from the {show} taping: {n} won the {t}. It airs on {date}.',
      'If you want to stay unspoiled, look away: {n} left the {show} taping with the {t}.',
      'People who were in the building say {n} is the new {t} holder. You will see it on {date}.',
    ], 'neutral', { show: ep.name, n: sideName(world, seg.sides[seg.winner]), t: world.titles[seg.titleId!].name, date: formatDate(world.startDate, ep.day, false) });
    return;
  }
}

/** The day a recorded episode airs: the country sees it, and the network pays. */
export function airEpisode(world: World, ev: ScheduledEvent, rng: Rng): EventResult {
  const p = world.promotions[ev.promotionId];
  const { result, popularity, heat } = ev.taped!;
  const card = ev.card ?? [];
  for (const [id, regions] of Object.entries(popularity)) {
    const w = world.wrestlers[id];
    if (!w) continue;
    for (const [r, d] of Object.entries(regions)) w.popularity[r as RegionId] = round1(clamp(w.popularity[r as RegionId] + d!));
  }
  for (const id of new Set(card.flatMap(participantsOf))) {
    const w = world.wrestlers[id];
    if (w && !w.retired && worksFor(w, p.id)) w.lastAppearanceDay = Math.max(w.lastAppearanceDay ?? 0, world.day);
  }
  for (const [id, d] of Object.entries(heat)) {
    const f = world.feuds[id];
    if (f && !f.endedDay) f.heat = round1(clamp(f.heat + d));
  }

  const gap = productionGap(p, result.production ?? productionOf(p, {}));
  const spoiled = spoilers(nightOf(ev), ev.day, titleChanges(result));
  const tv = broadcast(world, ev, { gap, pull: result.buzz?.viewers ?? 0, spoiled, open: card.length > 0 }, rng);
  p.money += tv.tvRevenue;
  Object.assign(result, {
    tvRevenue: tv.tvRevenue,
    ...(tv.contract ? { tvRating: tv.tvRating, viewers: tv.viewers } : {}),
    ...(tv.competition !== undefined && tv.competition < 1 ? { competition: Math.round(tv.competition * 1000) / 1000 } : {}),
    ...(spoiled && tv.contract ? { spoiled } : {}),
  });
  // The crowd in the building already had its say on the night.
  const exp = exposure(world, ev);
  if (tv.contract) moveFans(world, ev, result.rating, exp);
  ev.result = result;
  delete ev.taped;
  punishBroken(world, ev, result.buzz?.broken ?? []);
  deliverAnnouncements(world, ev);

  const night = tapingOf(world, ev);
  addInbox(world, {
    category: 'show',
    title: `${ev.name} rated ${result.rating} (${starsLabel(result.rating)})`,
    body: [
      `${formatDate(world.startDate, ev.day)} · Recorded ${formatDate(world.startDate, nightOf(ev), false)}${night ? ` at ${night.name}` : ''}`,
      tv.contract ? `TV rating ${tv.tvRating!.toFixed(2)} · ${formatViewers(tv.viewers!)} viewers · Fee ${formatMoney(tv.tvRevenue)}` : `${ev.name} has no TV deal, so nobody at home saw it.`,
      result.segments.length ? bestSegment(world, card, result.segments) : '',
      spoiled && tv.contract ? `It wasn't live and the results got out: that cost about ${Math.round(spoiled * 100)}% of the audience.` : '',
      ...(result.buzz?.broken ?? []).map((l) => `Fans were promised ${l} and didn't get it. They're not happy.`),
    ].filter(Boolean).join('\n'),
    ref: { type: 'event', id: ev.id },
  });
  return result;
}
