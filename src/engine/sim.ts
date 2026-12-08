import type {
  EventResult, Feud, MatchSegment, RegionId, ScheduledEvent, SegmentResult, TalkSegment, World, Wrestler,
} from './types';
import type { Rng } from './rng';
import { rateMatch } from './ratings/match';
import { rateShow, rateTalkSegment } from './ratings/show';
import { drawRating, popularityIn, starsLabel } from './ratings/wrestler';
import { autoBook } from './booking';
import { contractForTemplate, estimateViewers, tvRating } from './tv';
import { EVENT_OPERATIONS, PPV_PRICE, PPV_PROMOTION_SHARE, TV_PRODUCTION_PER_HOUR, VENUES, formatMoney, ppvBuysFor } from './economy';
import { REGION_IDS } from './regions';
import { clamp, mean, newId, round1 } from './util';
import { addInbox } from './inbox';
import { formatDate } from './calendar';

/** How strongly each region "sees" an event (live crowd, TV, PPV). 0-1. */
export function exposure(world: World, ev: ScheduledEvent): Record<RegionId, number> {
  const exp = Object.fromEntries(REGION_IDS.map((r) => [r, 0])) as Record<RegionId, number>;
  exp[ev.region] = ev.kind === 'house_show' ? 0.4 : 0.6;
  const contract = contractForTemplate(world, ev.templateId);
  if (contract) {
    for (const [r, reach] of Object.entries(world.networks[contract.networkId].reach)) {
      exp[r as RegionId] = Math.max(exp[r as RegionId], (reach! / 100) * 0.9 + 0.1);
    }
  }
  if (ev.kind === 'special') {
    const p = world.promotions[ev.promotionId];
    for (const r of REGION_IDS) if (p.popularity[r] >= 10) exp[r] = Math.max(exp[r], 0.5);
    exp[ev.region] = 1;
  }
  return exp;
}

/** The rating a crowd expects from a performer/promotion of a given popularity. */
export function expectedRating(popularity: number): number {
  return 35 + 0.4 * popularity;
}

function eventWeight(ev: ScheduledEvent) {
  return ev.flagship ? 2 : ev.kind === 'special' ? 1.5 : ev.kind === 'house_show' ? 0.5 : 1;
}

/** Apply a popularity delta (per region scaled by exposure) with diminishing returns. */
function shiftPopularity(w: Wrestler, delta: number, exp: Record<RegionId, number>) {
  for (const r of REGION_IDS) {
    if (!exp[r]) continue;
    const pop = w.popularity[r];
    let d = delta * exp[r];
    d *= d > 0 ? Math.min(1.2, (100 - pop) / 60) : Math.min(1.2, pop / 60);
    w.popularity[r] = round1(clamp(pop + d));
  }
}

function getHeat(world: World, feudId?: string) {
  return feudId ? world.feuds[feudId]?.heat : undefined;
}

function bumpFeud(world: World, ev: ScheduledEvent, sideA: string[], sideB: string[], feudId: string | undefined, amount: number): string {
  let feud: Feud | undefined = feudId ? world.feuds[feudId] : undefined;
  if (!feud) {
    feud = { id: newId(world, 'f'), promotionId: ev.promotionId, sideA, sideB, heat: 15, startDay: world.day };
    world.feuds[feud.id] = feud;
  }
  feud.heat = clamp(feud.heat + amount);
  return feud.id;
}

function simulateMatch(world: World, ev: ScheduledEvent, seg: MatchSegment, rng: Rng, isMain: boolean): SegmentResult {
  const sides = seg.sides.map((s) => s.map((id) => world.wrestlers[id]));
  const title = seg.titleId ? world.titles[seg.titleId] : undefined;
  const r = rateMatch(
    {
      sides, matchType: seg.matchType, minutes: seg.minutes, finish: seg.finish,
      feudHeat: getHeat(world, seg.feudId), titlePrestige: title?.prestige, region: ev.region, seed: String(world.seed),
    },
    rng,
  );
  const notes = [...r.notes];
  const exp = exposure(world, ev);
  const weight = eventWeight(ev) * (isMain ? 1.3 : 1);
  const changes: Record<string, number> = {};
  // A match only builds a wrestler if it beats what the crowd expects from someone that popular.
  const quality = (w: Wrestler) => ((r.rating - expectedRating(popularityIn(w, ev.region))) / 50) * 1.2;
  const winners = seg.winner === null ? [] : sides[seg.winner];
  const losers = seg.winner === null ? [] : sides.filter((_, i) => i !== seg.winner).flat();
  const winPop = mean(winners.map((w) => popularityIn(w, ev.region)));
  const losePop = mean(losers.map((w) => popularityIn(w, ev.region)));
  const upset = Math.max(0, (losePop - winPop) / 50);
  const decisive = seg.finish !== 'dq' && seg.finish !== 'countout' && seg.finish !== 'no_contest';

  for (const w of sides.flat()) {
    const before = popularityIn(w, ev.region);
    let delta = quality(w);
    if (winners.includes(w)) {
      delta += decisive ? 0.8 + 0.6 * upset : 0.3;
      w.momentum = clamp(w.momentum + (decisive ? 6 : 2), -100, 100);
    } else if (losers.includes(w)) {
      delta -= seg.finish === 'squash' ? 1.0 : decisive ? 0.5 + 0.4 * upset : 0.1;
      w.momentum = clamp(w.momentum - (decisive ? 5 : 1), -100, 100);
    }
    shiftPopularity(w, delta * weight, exp);
    changes[w.id] = round1(popularityIn(w, ev.region) - before);

    // Wear and tear.
    const risk = seg.matchType === 'ladder' || seg.matchType === 'no_dq' || seg.matchType === 'cage' ? 1.6 : 1;
    w.condition = clamp(w.condition - seg.minutes * 0.5 * risk);
    const others = sides.flat().filter((o) => o !== w);
    const safety = others.length ? mean(others.map((o) => o.attrs.safety)) : 70;
    const pInjury = 0.0006 * seg.minutes * (0.5 + w.hidden.injuryProneness / 50) * (1 + (100 - safety) / 100) * risk * (w.condition < 50 ? 1.5 : 1);
    if (rng.chance(pInjury)) {
      const days = Math.round(7 + rng.next() ** 2 * 120);
      w.injuredUntil = world.day + days;
      notes.push(`${w.name} was injured (out ~${Math.ceil(days / 7)} weeks).`);
      if (ev.promotionId === world.playerPromotionId)
        addInbox(world, { category: 'injury', title: `${w.name} injured`, body: `Hurt at ${ev.name}. Expected to miss about ${Math.ceil(days / 7)} weeks.` });
    }
  }

  // Feud heat: matches build the rivalry (good ones more, non-finishes demand a rematch),
  // but running the same match again within 3 weeks burns the crowd out.
  const prev = seg.feudId ? world.feuds[seg.feudId] : undefined;
  const tooSoon = prev?.lastMatchDay !== undefined && world.day - prev.lastMatchDay < 21;
  const heatGain = tooSoon ? -6 : 4 + Math.max(0, r.rating - 50) / 8 + (decisive ? 0 : 4);
  if (tooSoon) notes.push('The crowd has seen this match too recently.');
  seg.feudId = bumpFeud(world, ev, seg.sides[0], seg.sides[1] ?? [], seg.feudId, heatGain);
  world.feuds[seg.feudId].lastMatchDay = world.day;

  // Title changes.
  if (title && seg.winner !== null) {
    const newHolders = seg.sides[seg.winner];
    const reign = title.history[title.history.length - 1];
    if (decisive && !newHolders.every((id) => title.holderIds.includes(id))) {
      if (reign) reign.lostDay = world.day;
      title.holderIds = [...newHolders];
      title.history.push({ holderIds: [...newHolders], wonDay: world.day, defenses: 0 });
      notes.push(`NEW CHAMPION: ${newHolders.map((id) => world.wrestlers[id].name).join(' & ')} wins the ${title.name}!`);
    } else if (reign) {
      reign.defenses++;
    }
    // Great title matches raise prestige, bad ones lower it.
    title.prestige = round1(clamp(title.prestige + (r.rating - 55) / 40));
  }

  return { segmentId: seg.id, rating: r.rating, breakdown: r.breakdown, popularityChanges: changes, notes };
}

function simulateTalk(world: World, ev: ScheduledEvent, seg: TalkSegment, rng: Rng): SegmentResult {
  const ps = seg.participants.map((id) => world.wrestlers[id]);
  const r = rateTalkSegment(
    { kind: seg.kind, participants: ps, minutes: seg.minutes, feudHeat: getHeat(world, seg.feudId), region: ev.region },
    rng,
  );
  const exp = exposure(world, ev);
  const changes: Record<string, number> = {};
  for (const w of ps) {
    const before = popularityIn(w, ev.region);
    shiftPopularity(w, ((r.rating - expectedRating(popularityIn(w, ev.region))) / 50) * eventWeight(ev), exp);
    changes[w.id] = round1(popularityIn(w, ev.region) - before);
  }
  if (seg.feudId && world.feuds[seg.feudId]) world.feuds[seg.feudId].heat = clamp(world.feuds[seg.feudId].heat + 3 + Math.max(0, r.rating - 50) / 10);
  return { segmentId: seg.id, rating: r.rating, breakdown: r.breakdown, popularityChanges: changes, notes: r.notes };
}

/** Recent show quality of a recurring show (for TV share). */
function recentQuality(world: World, templateId: string): number {
  const past = Object.values(world.events)
    .filter((e) => e.templateId === templateId && e.result)
    .sort((a, b) => b.day - a.day)
    .slice(0, 4);
  return past.length ? mean(past.map((e) => e.result!.rating)) : 50;
}

export function runEvent(world: World, ev: ScheduledEvent, rng: Rng): EventResult {
  const p = world.promotions[ev.promotionId];
  if (!ev.card || ev.card.length === 0) ev.card = autoBook(world, ev, rng);
  const card = ev.card;

  const segResults: SegmentResult[] = card.map((seg, i) =>
    seg.kind === 'match' ? simulateMatch(world, ev, seg, rng, i === card.length - 1) : simulateTalk(world, ev, seg, rng),
  );
  const show = rateShow(card.map((s, i) => ({ kind: s.kind, minutes: s.minutes, rating: segResults[i].rating })), ev.durationMinutes);

  // --- Attendance & gate ---
  const participants = [...new Set(card.flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants)))].map((id) => world.wrestlers[id]);
  const topDraw = participants.map((w) => drawRating(w, ev.region)).sort((a, b) => b - a).slice(0, 3);
  const hype = 0.5 * p.popularity[ev.region] + 0.5 * mean(topDraw);
  const venue = VENUES[ev.venueSize];
  const boost = ev.flagship ? 1.3 : ev.kind === 'special' ? 1.15 : 1;
  const fill = clamp((0.25 + 0.75 * Math.pow(hype / 70, 1.3)) * boost * (0.9 + rng.next() * 0.2), 0.08, 1);
  const attendance = Math.round(venue.capacity * fill);
  const price = p.ticketPrice * (ev.kind === 'special' ? 1.5 : 1);
  const gate = Math.round(attendance * price);

  // --- TV ---
  let tvRevenue = 0;
  let tvR: number | undefined;
  let viewers: number | undefined;
  const contract = ev.kind === 'weekly_tv' ? contractForTemplate(world, ev.templateId) : undefined;
  if (contract) {
    const net = world.networks[contract.networkId];
    viewers = Math.round(estimateViewers(p, net, recentQuality(world, ev.templateId)) * (0.93 + rng.next() * 0.14));
    tvR = tvRating(viewers, net);
    tvRevenue = contract.feePerEpisode;
    contract.history.push({ day: world.day, rating: tvR, viewers });
    if (contract.history.length > 60) contract.history.shift();
  }

  // --- PPV / streaming special ---
  let ppvBuys: number | undefined;
  let ppvRevenue = 0;
  if (ev.kind === 'special' && p.size !== 'local') {
    const buys = ppvBuysFor(p.popularity);
    ppvBuys = Math.round(buys * (ev.flagship ? 1.8 : 1) * (0.6 + mean(topDraw) / 100));
    ppvRevenue = Math.round(ppvBuys * PPV_PRICE * PPV_PROMOTION_SHARE);
  }

  // --- Expenses ---
  const televised = Boolean(contract) || (ev.kind === 'special' && p.size !== 'local');
  let expenses = venue.cost + EVENT_OPERATIONS[p.size] * (ev.kind === 'house_show' ? 0.5 : 1) + (televised ? (ev.durationMinutes / 60) * TV_PRODUCTION_PER_HOUR[p.size] : 0);
  for (const w of participants) if (w.contract?.type === 'per_appearance') expenses += w.contract.amount;
  expenses = Math.round(expenses);

  p.money += gate + tvRevenue + ppvRevenue - expenses;

  // --- Promotion popularity follows show quality ---
  const exp = exposure(world, ev);
  for (const r of REGION_IDS) {
    if (!exp[r]) continue;
    const d = ((show.rating - expectedRating(p.popularity[r])) / 50) * 0.5 * exp[r] * eventWeight(ev);
    p.popularity[r] = round1(clamp(p.popularity[r] + d * (d > 0 ? (100 - p.popularity[r]) / 60 : p.popularity[r] / 60)));
  }

  const result: EventResult = {
    rating: show.rating, segments: segResults, attendance, gate, tvRating: tvR, viewers, tvRevenue,
    ppvBuys, ppvRevenue, expenses,
  };
  ev.result = result;

  if (p.id === world.playerPromotionId) {
    const best = segResults.reduce((a, b) => (b.rating > a.rating ? b : a));
    const bestSeg = card.find((s) => s.id === best.segmentId)!;
    const label = bestSeg.kind === 'match'
      ? bestSeg.sides.map((s) => s.map((id) => world.wrestlers[id].name).join(' & ')).join(' vs ')
      : bestSeg.participants.map((id) => world.wrestlers[id].name).join(', ') + ' promo';
    addInbox(world, {
      category: 'show',
      title: `${ev.name} rated ${show.rating} (${starsLabel(show.rating)})`,
      body: [
        `${formatDate(world.startDate, ev.day)} · Attendance ${attendance.toLocaleString('en-US')} · Gate ${formatMoney(gate)}`,
        tvR !== undefined ? `TV rating ${tvR.toFixed(2)} · ${Math.round(viewers! / 1000)}K viewers · Fee ${formatMoney(tvRevenue)}` : '',
        ppvBuys ? `PPV buys ${ppvBuys.toLocaleString('en-US')} · ${formatMoney(ppvRevenue)}` : '',
        `Best segment: ${label} (${best.rating})`,
        ...show.notes,
      ].filter(Boolean).join('\n'),
      ref: { type: 'event', id: ev.id },
    });
  }
  return result;
}
