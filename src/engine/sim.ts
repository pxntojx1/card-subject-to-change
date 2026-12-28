import { applySharedMatchHeat, individualRunIns, runInWrestlers } from './feudheat';
import { eventsBetween, nightOf } from './eventindex';
import { MATCH_RISK, drawWinner } from './card';
import { noteChampion } from './history';
import { rosterForEvent } from './brands';
import { contractWith } from './deals';
import { ringsideEffect, withMouthpiece } from './managers';
import { gimmickBonus, gimmickPull } from './gimmicks';
import { assignCrew, crewEffect } from './staff';
import { relationInMatch } from './relationships';
import { aiStoryBeats, storyBeats } from './storylines';
import { mixVerdict, tasteAt, tasteBonus } from './product';
import { afterHurtMatch, hurtCopy, hurtPenalty, injurySeverity, isInjured } from './hurt';
import { afterTournamentMatch } from './tournaments';
import type {
  EventResult, Feud, MatchSegment, RegionId, ScheduledEvent, Segment, SegmentResult, TalkSegment, World, Wrestler,
} from './types';
import type { Rng } from './rng';
import { TOP, TOP_KNEE, atmosphereFor, defaultChemistry, matchStyleOf, rateMatch, softCap } from './ratings/match';
import { chemistryBoost } from './incidents';
import { extraMinutes, rateShow } from './ratings/show';
import { attackEnd, attackRating, outsiders, runAttack } from './aftermath';
import { styleShiftEffect } from './stylechange';
import { drawRating, popularityIn, starsLabel } from './ratings/wrestler';
import { autoBook, findFeud, stakesShowRan } from './booking';
import { fillCard, isEmptySegment } from './templates';
import { endReign, startReign, unifyAfterMatch } from './titles';
import { afterFinish, howEffect } from './moves';
import { tellMatch } from './matchstory';
import { afterTeamMatch, runInEffect, runInHelpers, sideName, sideTeamwork } from './teams';
import { contractForTemplate, estimateViewers, tvRating } from './tv';
import { MERCH_PER_HEAD, PPV_PRICE, PPV_PROMOTION_SHARE, VENUES, formatMoney, formatViewers, ppvBuysFor, productionGap, productionOf, showCosts, type ProductionLevel } from './economy';
import { REGION_IDS } from './regions';
import { clamp, mean, newId, round1 } from './util';
import { addInbox } from './inbox';
import { resolveTurn } from './turns';
import { competition, habit, recentQuality } from './ratingswar';
import { farewellBonus, retireAfterFarewell } from './retirement';
import { clearContenders, settleStakes } from './stakes';
import { deliverAnnouncements, punishBroken, showBuzz, suggestFollowUp } from './promote';
import { formatDate } from './calendar';
import { tiredCrowd } from './tapings';
import { MATCH_AIMS } from './ratings/aim';
import { afterMatch, afterTalk } from './people';
import { applyTalkOutcome, keepPendingPromise, matchStory } from './segments';
import { matchHeatDelta } from './talkstyles';
import { buildUp, ensureBeats, rateBeats, rememberAngle, segmentHeat, tellBeats } from './beats';

/** How strongly each region "sees" an event (live crowd, TV, PPV). 0-1. */
export function exposure(world: World, ev: ScheduledEvent): Record<RegionId, number> {
  const exp = Object.fromEntries(REGION_IDS.map((r) => [r, 0])) as Record<RegionId, number>;
  // A live crowd only moves a whole country's opinion a little, more in a big venue.
  exp[ev.region] = LIVE_EXPOSURE[ev.venueSize];
  const contract = contractForTemplate(world, ev.templateId);
  if (contract) {
    for (const [r, reach] of Object.entries(world.networks[contract.networkId].reach)) {
      exp[r as RegionId] = Math.max(exp[r as RegionId], (reach! / 100) * 0.95);
    }
  }
  if (ev.kind === 'special') {
    // PPV / streaming: seen by roughly the promotion's fan base in each region.
    const p = world.promotions[ev.promotionId];
    for (const r of REGION_IDS) exp[r] = Math.max(exp[r], clamp(p.popularity[r] / 80, 0, 1));
  }
  return exp;
}

/** The rating a crowd expects from a performer/promotion of a given popularity. */
export function expectedRating(popularity: number): number {
  return 35 + 0.4 * popularity;
}

const LIVE_EXPOSURE: Record<ScheduledEvent['venueSize'], number> = {
  bar: 0.05, hall: 0.12, arena: 0.25, big_arena: 0.35, stadium: 0.5,
};

function eventWeight(ev: ScheduledEvent) {
  return ev.flagship ? 2 : ev.kind === 'special' ? 1.5 : ev.kind === 'house_show' ? 0.5 : 1;
}

/**
 * Apply a popularity delta (per region scaled by exposure) with diminishing returns.
 * Gains stall about 25 points above the promotion's own popularity in that region:
 * to become a national star you need a national platform.
 */
function shiftPopularity(w: Wrestler, delta: number, exp: Record<RegionId, number>, platform: Record<RegionId, number>) {
  for (const r of REGION_IDS) {
    if (!exp[r]) continue;
    const pop = w.popularity[r];
    let d = delta * exp[r];
    d *= d > 0 ? Math.min(1.2, (100 - pop) / 60) : Math.min(1.2, pop / 60);
    if (d > 0) d *= clamp((platform[r] + 25 - pop) / 15, 0, 1);
    w.popularity[r] = round1(clamp(pop + d));
  }
}

function getHeat(world: World, feudId?: string) {
  return feudId ? world.feuds[feudId]?.heat : undefined;
}

export { matchupKey } from './matchups';
import { STALE_REPEAT, recordMatchup, rematchCheck } from './matchups';

function simulateMatch(world: World, ev: ScheduledEvent, seg: MatchSegment, rng: Rng, isMain: boolean): SegmentResult {
  seg.feudId ??= findFeud(world, seg.sides[0], seg.sides.slice(1).flat())?.id;
  const sides = seg.sides.map((s) => s.map((id) => world.wrestlers[id]));
  // Anyone working hurt performs below their best.
  const rated = sides.map((s) => s.map((w) => {
    const sev = injurySeverity(w, world.day);
    return sev ? hurtCopy(w, hurtPenalty(sev, seg.minutes, seg.protect?.includes(w.id) ?? false)) : w;
  }));
  const title = seg.titleId ? world.titles[seg.titleId] : undefined;
  // The same match again within four weeks needs a reason (blowoff, new stipulation, hotter feud).
  const heatBefore = getHeat(world, seg.feudId);
  const rematch = rematchCheck(world, seg, heatBefore);
  const repeat = rematch.stale ? STALE_REPEAT : 0;
  recordMatchup(world, seg, heatBefore);
  if (!seg.dark) keepPendingPromise(world, seg.sides);
  const r = rateMatch(
    {
      sides: rated, matchType: seg.matchType, format: seg.format, stakes: seg.stakes, minutes: seg.minutes, finish: seg.finish,
      feudHeat: getHeat(world, seg.feudId), titlePrestige: title?.prestige, region: ev.region, seed: String(world.rosterSeed ?? world.seed),
      atmosphere: atmosphereFor(ev.kind, ev.flagship, isMain),
      teamwork: sideTeamwork(world, seg.sides),
      repeat,
      style: matchStyleOf(world, ev.promotionId),
      ...(seg.blowoff && seg.feudId ? { blowoff: { special: ev.kind === 'special' } } : {}),
      aim: seg.aim,
      ...(world.chemistryBoost ? { chemistry: (a: Wrestler, b: Wrestler) => defaultChemistry(a, b, String(world.rosterSeed ?? world.seed)) + chemistryBoost(world, a, b) } : {}),
    },
    rng,
  );
  const notes = [...r.notes];
  // Managers at ringside.
  const ring = ringsideEffect(world, ev, seg, rng);
  if (ring.bonus) { r.rating = round1(Math.max(0, r.rating + ring.bonus)); (r.breakdown as Record<string, number>)['Managers'] = ring.bonus; }
  notes.push(...ring.notes);
  const crew = crewEffect(world, seg, sides.flat(), rng);
  r.rating = round1(Math.max(0, r.rating + crew.agent + crew.referee));
  if (crew.agent) (r.breakdown as Record<string, number>)['Agent'] = crew.agent;
  if (crew.referee) (r.breakdown as Record<string, number>)['Referee'] = crew.referee;
  notes.push(...crew.notes);
  const rel = relationInMatch(world, sides, rng);
  if (rel.rating) { r.rating = round1(Math.max(0, r.rating + rel.rating)); (r.breakdown as Record<string, number>)['Backstage'] = rel.rating; }
  notes.push(...rel.notes);
  for (const id of rel.stiff) world.wrestlers[id].condition = clamp(world.wrestlers[id].condition - 8);
  const gb = gimmickBonus(world, sides.flat(), false);
  if (gb) { r.rating = round1(Math.max(0, r.rating + gb)); (r.breakdown as Record<string, number>)['Gimmicks'] = gb; }
  const taste = tasteBonus(world, ev, seg);
  if (taste.bonus) { r.rating = round1(Math.max(0, r.rating + taste.bonus)); (r.breakdown as Record<string, number>)['Crowd taste'] = taste.bonus; if (taste.why) notes.push(taste.why); }
  const runIn = runInEffect(world, ev, seg);
  if (runIn.bonus) { r.rating = round1(Math.max(0, r.rating + runIn.bonus)); (r.breakdown as Record<string, number>)['Run-in'] = runIn.bonus; }
  notes.push(...runIn.notes);
  if (runIn.heat && seg.feudId && world.feuds[seg.feudId]) world.feuds[seg.feudId].heat = clamp(world.feuds[seg.feudId].heat + runIn.heat);
  const solo = individualRunIns(world, ev, seg);
  if (solo.bonus) { r.rating = round1(Math.max(0, r.rating + solo.bonus)); const b = r.breakdown as Record<string, number>; b['Run-in'] = round1((b['Run-in'] ?? 0) + solo.bonus); }
  notes.push(...solo.notes);
  // Someone running in for a side also heats the booked feud.
  if (solo.notes.length && seg.feudId && world.feuds[seg.feudId]) world.feuds[seg.feudId].heat = clamp(world.feuds[seg.feudId].heat + 3);
  if (ring.heat && seg.feudId && world.feuds[seg.feudId]) world.feuds[seg.feudId].heat = clamp(world.feuds[seg.feudId].heat + ring.heat);
  // How the fall happens: the finisher, a kick-out, a roll-up, or the loser's own move.
  const how = howEffect(world, ev, seg, isMain);
  if (how.bonus) { r.rating = round1(Math.max(0, r.rating + how.bonus)); (r.breakdown as Record<string, number>)['Ending'] = how.bonus; }
  if (how.heat && seg.feudId && world.feuds[seg.feudId]) world.feuds[seg.feudId].heat = clamp(world.feuds[seg.feudId].heat + how.heat);
  // The match that ends a feud pays off the weeks of segments that led to it.
  if (seg.blowoff && seg.feudId && world.feuds[seg.feudId]) {
    const f = world.feuds[seg.feudId];
    const win = seg.winner === null ? undefined : seg.sides[seg.winner];
    const built = buildUp(f, win && (win.some((id) => f.sideA.includes(id)) ? 0 : win.some((id) => f.sideB.includes(id)) ? 1 : undefined));
    if (built.bonus) { r.rating = round1(r.rating + built.bonus); (r.breakdown as Record<string, number>)['Build'] = built.bonus; }
    if (built.why) notes.push(built.why);
  }
  // What people talk about on the way out is part of the match too.
  const bell = attackRating(world, ev, seg);
  if (bell) { r.rating = round1(Math.max(0, r.rating + bell)); (r.breakdown as Record<string, number>)['After the bell'] = bell; }
  // Every bonus is in: nothing goes past a perfect score.
  r.rating = Math.min(100, r.rating);
  const exp = exposure(world, ev);
  // Only the people in the building see a dark match.
  const weight = eventWeight(ev) * (isMain ? 1.3 : 1) * (seg.dark ? 0.25 : 1);
  const changes: Record<string, number> = {};
  // A match only builds a wrestler if it beats what the crowd expects from someone that popular.
  const quality = (w: Wrestler) => ((r.rating - expectedRating(popularityIn(w, ev.region))) / 50) * 1.2;
  const winners = seg.winner === null ? [] : sides[seg.winner];
  const losers = seg.winner === null ? [] : sides.filter((_, i) => i !== seg.winner).flat();
  const winPop = mean(winners.map((w) => popularityIn(w, ev.region)));
  const losePop = mean(losers.map((w) => popularityIn(w, ev.region)));
  const upset = Math.max(0, (losePop - winPop) / 50);
  const decisive = seg.finish !== 'dq' && seg.finish !== 'countout' && seg.finish !== 'no_contest' && seg.finish !== 'draw';

  for (const w of sides.flat()) {
    const before = popularityIn(w, ev.region);
    let delta = quality(w);
    if (winners.includes(w)) {
      delta += (decisive ? 0.8 + 0.6 * upset : 0.3) * how.winShare;
      w.momentum = clamp(w.momentum + (decisive ? 6 : 2) * how.winShare, -100, 100);
    } else if (losers.includes(w)) {
      delta -= (seg.finish === 'squash' ? 1.0 : decisive ? 0.5 + 0.4 * upset : 0.1) * how.lossShare;
      w.momentum = clamp(w.momentum - (decisive ? 5 : 1) * how.lossShare, -100, 100);
    }
    if (delta > 0) delta *= gimmickPull(world, w);
    // Simply being on the show gets you known, a little.
    delta += 0.12;
    shiftPopularity(w, delta * weight, exp, world.promotions[ev.promotionId].popularity);
    w.lastAppearanceDay = world.day;
    changes[w.id] = round1(popularityIn(w, ev.region) - before);

    // Wear and tear.
    const risk = (MATCH_RISK[seg.matchType] ?? 1) * MATCH_AIMS[seg.aim ?? 'balanced'].risk;
    w.condition = clamp(w.condition - seg.minutes * 0.5 * risk);
    const others = sides.flat().filter((o) => o !== w);
    const safety = others.length ? mean(others.map((o) => o.attrs.safety)) : 70;
    if (isInjured(w, world.day)) {
      const hurtNote = afterHurtMatch(world, w, seg, risk, safety, ev.name, rng, ev.promotionId === world.playerPromotionId);
      if (hurtNote) notes.push(hurtNote);
      continue;
    }
    const pInjury = ((w.wornDownUntil ?? -1) > world.day ? 3 : 1) * 0.0006 * seg.minutes * (0.5 + w.hidden.injuryProneness / 50) * (1 + (100 - safety) / 100) * risk * (w.condition < 50 ? 1.5 : 1);
    if (rng.chance(pInjury)) {
      const days = Math.round(7 + rng.next() ** 2 * 120);
      w.injuredUntil = world.day + days;
      w.outReason = 'injury';
      notes.push(`${w.name} was injured (out ~${Math.ceil(days / 7)} weeks).`);
      if (ev.promotionId === world.playerPromotionId)
        addInbox(world, { category: 'injury', title: `${w.name} injured`, body: `Hurt at ${ev.name}. Expected to miss about ${Math.ceil(days / 7)} weeks.` });
    }
  }

  // Rivals who share this match, though it isn't their feud's match, heat that feud too.
  notes.push(...applySharedMatchHeat(world, seg, r.rating, decisive));
  // Feud heat: matches build the rivalry (good ones more, non-finishes demand a rematch).
  const feud = seg.feudId ? world.feuds[seg.feudId] : undefined;
  if (feud) {
    // A stale rematch builds nothing; a bad match cools the feud off.
    const before = feud.heat;
    feud.heat = clamp(feud.heat + matchHeatDelta(r.rating, decisive, rematch.stale));
    notes.push(heatNote(feud.heat - before, feud.heat));
    feud.peakHeat = Math.max(feud.peakHeat ?? 0, feud.heat);
    feud.lastMatchDay = world.day;
    if (seg.blowoff) endWithBlowoff(world, ev, seg, feud, r.rating, sides, notes);
    // AI promotions: a decisive match on a special is the blow-off; a screwy finish demands a rematch.
    else if (ev.promotionId !== world.playerPromotionId && ev.kind === 'special' && decisive) feud.endedDay = world.day;
  }

  // Title changes.
  let titleChanged = false;
  const defended = (t: NonNullable<typeof title>, reign: NonNullable<typeof title>['history'][number]) => {
    reign.defenses++;
    if (t.holderIds.length) (reign.defenseLog ??= []).push({
      day: world.day, eventId: ev.id, eventName: ev.name, rating: Math.round(r.rating),
      opponents: seg.sides.flat().filter((id) => !t.holderIds.includes(id)),
    });
  };
  if (title && seg.winner === null && seg.finish === 'draw') {
    // A draw means the champion keeps it.
    const reign = title.history[title.history.length - 1];
    if (title.holderIds.length && reign) { defended(title, reign); notes.push(`The match was a draw, so ${sideName(world, title.holderIds)} keeps the ${title.name}.`); }
    title.prestige = round1(clamp(title.prestige + (r.rating - 55) / 40));
  }
  if (title && seg.winner !== null) {
    const newHolders = seg.sides[seg.winner];
    const reign = title.history[title.history.length - 1];
    if (decisive && !newHolders.every((id) => title.holderIds.includes(id))) {
      const beat = seg.sides.flat().filter((id) => !newHolders.includes(id));
      if (title.holderIds.length) endReign(world, title, 'match', ev);
      startReign(world, title, newHolders, ev, beat);
      noteChampion(world, title.id, newHolders);
      titleChanged = true;
      notes.push(`NEW CHAMPION: ${newHolders.map((id) => world.wrestlers[id].name).join(' & ')} wins the ${title.name}!`);
    } else if (reign) {
      defended(title, reign);
    }
    // Great title matches raise prestige, bad ones lower it.
    title.prestige = round1(clamp(title.prestige + (r.rating - 55) / 40));
  }
  afterFinish(world, seg, how);
  clearContenders(world, seg);
  // The bell has rung, but not for everybody. This comes before anyone has to pack their bags.
  const attack = seg.after ? runAttack(world, ev, seg, r.rating, rng) : undefined;
  const attackNotes = attack?.notes ?? [];
  if (attack) for (const w of outsiders(seg, attack.cast).map((id) => world.wrestlers[id])) {
    const before = popularityIn(w, ev.region);
    shiftPopularity(w, (quality(w) * 0.4 + 0.2) * weight, exp, world.promotions[ev.promotionId].popularity);
    changes[w.id] = round1(popularityIn(w, ev.region) - before);
  }
  settleStakes(world, ev, seg, decisive, notes);
  const bracket = afterTournamentMatch(world, seg, ev, r.rating);
  if (bracket) notes.push(bracket);
  afterTeamMatch(world, seg, r.rating, decisive);
  const unified = unifyAfterMatch(world, seg, ev.id);
  if (unified) notes.push(unified);
  notes.push(...attackNotes);

  const mine = ev.promotionId === world.playerPromotionId;
  const helpers = [...(seg.runIn && runIn.notes.length ? runInHelpers(world, seg, seg.runIn, nightOf(ev)).map((w) => w.id) : []), ...(solo.notes.length ? runInWrestlers(world, seg, nightOf(ev)).map((x) => x.w.id) : [])];

  // Career record and development.
  sides.forEach((side, i) => {
    for (const w of side) {
      afterMatch(world, w, {
        rating: r.rating,
        result: seg.winner === null || !decisive && seg.finish === 'no_contest' ? 'D' : seg.winner === i ? 'W' : 'L',
        main: isMain,
        minutes: seg.minutes,
        opponents: sides.filter((_, j) => j !== i).flat(),
        titleMatch: Boolean(title),
        wonTitle: titleChanged && seg.winner === i,
      });
    }
  });

  const after = attack && { end: attackEnd(seg, attack.cast), by: attack.cast.by, on: attack.cast.on, save: attack.cast.save };
  return {
    segmentId: seg.id, rating: r.rating, breakdown: r.breakdown, popularityChanges: changes, notes, ...(after ? { after } : {}),
    ...(mine ? { match: tellMatch(world, seg, { rating: r.rating, heat: heatBefore, helpers, show: ev, after }) } : { story: matchStory(world, seg, r.rating) }),
  };
}

/** The feud is over: the winners ride it, the losers pay for it. */
function endWithBlowoff(world: World, ev: ScheduledEvent, seg: MatchSegment, feud: Feud, rating: number, sides: Wrestler[][], notes: string[]) {
  feud.endedDay = world.day;
  if (seg.winner === null) { notes.push('The feud ended with no winner. Fans feel cheated.'); return; }
  const win = seg.sides[seg.winner];
  feud.blowoff = { winner: [...win], eventId: ev.id, rating };
  const payoff = Math.max(0, (feud.heat - 40) / 6);
  for (const w of sides[seg.winner]) w.momentum = clamp(w.momentum + 6 + payoff, -100, 100);
  for (const w of sides.filter((_, i) => i !== seg.winner).flat()) w.momentum = clamp(w.momentum - 3 - payoff / 2, -100, 100);
  notes.push(`FEUD OVER: ${sideName(world, win)} won the feud${feud.heat >= 55 ? ', and it meant something' : ''}.`);
}

/** A line on what a segment did to its feud. */
function heatNote(d: number, now: number): string {
  const r = Math.round(d);
  if (r === 0) return `Feud heat unchanged (${Math.round(now)}).`;
  return `Feud heat ${r > 0 ? '+' : ''}${r} (now ${Math.round(now)}).`;
}

function simulateTalk(world: World, ev: ScheduledEvent, seg: TalkSegment, rng: Rng): SegmentResult {
  const ps = seg.participants.map((id) => world.wrestlers[id]);
  ensureBeats(world, seg, ev.promotionId, nightOf(ev));
  // A wrestler who can't talk lets their manager do it.
  const voiced = ps.map((w) => withMouthpiece(world, w, ev.promotionId));
  const r = rateBeats(world, seg, ev, rng, (w) => voiced.find((v) => v.w.id === w.id)?.w ?? w);
  const gb = gimmickBonus(world, ps, true);
  if (gb) { r.rating = round1(clamp(r.rating + gb)); (r.breakdown as Record<string, number>)['Gimmicks'] = gb; }
  const taste = tasteBonus(world, ev, seg);
  if (taste.bonus) { r.rating = round1(clamp(r.rating + taste.bonus)); (r.breakdown as Record<string, number>)['Crowd taste'] = taste.bonus; if (taste.why) r.notes.push(taste.why); }
  const exp = exposure(world, ev);
  const changes: Record<string, number> = {};
  for (const w of ps) {
    const before = popularityIn(w, ev.region);
    // A strong promo gets someone over; being on TV at all helps a little, like in a match.
    const d = (((r.rating - expectedRating(popularityIn(w, ev.region))) / 40) + 0.08) * eventWeight(ev);
    shiftPopularity(w, d > 0 ? d * gimmickPull(world, w) : d, exp, world.promotions[ev.promotionId].popularity);
    w.lastAppearanceDay = world.day;
    changes[w.id] = round1(popularityIn(w, ev.region) - before);
    afterTalk(world, w, r.rating);
  }
  // Tell it before it changes anything, then settle who came out on top, injuries and matches it set up.
  const beats = tellBeats(world, seg, r.beats, ev.promotionId, nightOf(ev));
  const out = applyTalkOutcome(world, ev, seg, r.rating, rng);
  // Talking builds rivalries: a good promo heats a feud up fast, a face-off or an attack even faster.
  if (seg.feudId && world.feuds[seg.feudId]) {
    const f = world.feuds[seg.feudId];
    const before = f.heat;
    f.heat = clamp(f.heat + segmentHeat(world, seg, r.rating, nightOf(ev)));
    out.notes.push(heatNote(f.heat - before, f.heat));
    f.peakHeat = Math.max(f.peakHeat ?? 0, f.heat);
    rememberAngle(world, seg, r.rating, ev.name);
  }
  const mouth = voiced.filter((v) => v.by).map((v) => `${v.by!.name} did the talking for ${v.w.name}.`);
  for (const v of voiced) if (v.by) v.by.lastAppearanceDay = world.day;
  return { segmentId: seg.id, rating: r.rating, breakdown: r.breakdown, popularityChanges: changes, notes: [...mouth, ...r.notes, ...out.notes], beats, upperHand: out.upperHand };
}

/** A show as it happened in the building, before anyone counts the money or the viewers. */
export interface Performance {
  card: Segment[];
  segments: SegmentResult[];
  rating: number;
  notes: string[];
  participants: Wrestler[];
  topDraw: number[];
  level: ProductionLevel;
  /** Production against what fans expect, -2 to +2. */
  gap: number;
  buzz: ReturnType<typeof showBuzz>;
  blowoffDraw: number;
}

/** Everything in the ring: the card is filled in if it has to be, wrestled, and rated. */
export function perform(world: World, ev: ScheduledEvent, rng: Rng): Performance {
  const p = world.promotions[ev.promotionId];
  // Nothing booked, or template slots still empty: the assistant fills them.
  let assisted = ev.promotionId !== world.playerPromotionId;
  if (!ev.card || ev.card.length === 0 || ev.card.some(isEmptySegment)) {
    ev.card = fillCard(world, ev, rng).filter((s) => !isEmptySegment(s));
    if (!ev.card.length) ev.card = autoBook(world, ev, rng);
    assisted = true;
  }
  // Whoever booked it works the storylines in.
  if (assisted) aiStoryBeats(world, ev);
  // AI companies often run a dark match first to try out the lower card.
  if (ev.promotionId !== world.playerPromotionId && ev.kind === 'weekly_tv' && !ev.card.some((s) => s.kind === 'match' && s.dark) && rng.chance(0.35)) {
    const used = new Set(ev.card.flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants)));
    const pool = rosterForEvent(world, ev).filter((w) => !used.has(w.id) && (w.cardPosition === 'jobber' || w.cardPosition === 'opener' || w.cardPosition === 'lower'));
    const a = pool[0];
    const b = a && pool.find((w) => w.gender === a.gender && w.id !== a.id);
    if (a && b) ev.card.unshift({ kind: 'match', id: newId(world, 'm'), sides: [[a.id], [b.id]], matchType: 'singles', minutes: 6, winner: rng.chance(0.5) ? 0 : 1, finish: 'clean', dark: true });
  }
  const card = ev.card;
  // Matches left to chance get their winner now, before anything else reads it.
  for (const seg of card) {
    if (seg.kind === 'match' && seg.randomWinner && seg.finish !== 'no_contest' && seg.finish !== 'draw' && seg.sides.length >= 2) seg.winner = drawWinner(world, seg, ev.region, rng);
  }

  assignCrew(world, ev);
  stakesShowRan(world, ev, rng);
  const buzz = showBuzz(world, ev);
  // Fans buy tickets to see a hot feud end.
  const blowoffHeat = Math.max(0, ...card.map((s) => (s.kind === 'match' && s.blowoff && s.feudId ? world.feuds[s.feudId]?.heat ?? 0 : 0)));
  const blowoffDraw = Math.max(0, blowoffHeat - 40) / 300;
  // The main event is the last segment on air; dark matches don't count.
  const mainIdx = card.reduce((m, s, i) => (s.kind === 'match' && s.dark ? m : i), -1);
  const segResults: SegmentResult[] = card.map((seg, i) =>
    seg.kind === 'match' ? simulateMatch(world, ev, seg, rng, i === mainIdx) : simulateTalk(world, ev, seg, rng),
  );
  // Matches the crowd came to see play to a hotter room.
  segResults.forEach((r) => {
    const b = buzz.bonus[r.segmentId];
    if (!b) return;
    r.rating = Math.min(100, Math.round(softCap(r.rating + b, TOP, TOP_KNEE) * 10) / 10);
    r.breakdown['Advertised'] = b;
    r.notes.push('The crowd came for this one.');
  });
  // The later episodes of a taping play to people who have been in their seats for hours.
  const tired = tiredCrowd(world, ev);
  if (tired) for (const r of segResults) { r.rating = round1(Math.max(0, r.rating - tired)); r.breakdown['Tired crowd'] = -tired; }
  storyBeats(world, ev, card, segResults);
  // Turns happen after the segment they're booked in.
  card.forEach((seg, i) => { if (seg.turn) resolveTurn(world, ev, seg, segResults[i]); });
  card.forEach((seg, i) => { if (seg.kind === 'match' && seg.farewellOf) farewellBonus(world, seg, segResults[i]); });
  const aired = card.map((s, i) => ({ s, i })).filter((x) => !(x.s.kind === 'match' && x.s.dark));
  const show = rateShow(aired.map(({ s, i }) => ({ kind: s.kind, minutes: s.minutes, entrance: extraMinutes(s), rating: segResults[i].rating })), ev.durationMinutes);
  // Did the show give this crowd the mix of wrestling and talking it wants?
  if (aired.length >= 3) {
    const mix = mixVerdict(tasteAt(world, ev), aired.map(({ s }) => s), ev.kind === 'special');
    show.rating = Math.round(clamp(show.rating + mix.bonus) * 10) / 10;
    if (mix.note) show.notes.push(mix.note);
  }
  // A good dark match warms the crowd up for the show.
  const warm = card.some((s, i) => s.kind === 'match' && s.dark && segResults[i].rating >= 60);
  if (warm && aired.length) { show.rating = Math.round((show.rating + 0.5) * 10) / 10; show.notes.push('The dark match warmed the crowd up.'); }
  // Production: a show that looks bigger than fans expect plays better, and a cheap one feels small.
  const level = productionOf(p, p.shows.find((t) => t.id === ev.templateId) ?? {});
  const gap = productionGap(p, level);
  if (card.length) show.rating = Math.min(100, Math.round(Math.max(0, softCap(show.rating + gap * 2, TOP, TOP_KNEE)) * 10) / 10);

  const participants = castOfCard(world, card);
  const topDraw = topDrawOf(participants, ev.region);
  return { card, segments: segResults, rating: show.rating, notes: show.notes, participants, topDraw, level, gap, buzz, blowoffDraw };
}

/** Everyone on a card, once each. */
export const castOfCard = (world: World, card: Segment[]) =>
  [...new Set(card.flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants)))].map((id) => world.wrestlers[id]);

export const topDrawOf = (ws: Wrestler[], region: RegionId) => ws.map((w) => drawRating(w, region)).sort((a, b) => b - a).slice(0, 3);

/** Shows with a live crowd a promotion can run in two weeks before its fans start staying home. */
const FRESH_SHOWS = 6;

/** Share of the crowd lost because the promotion has asked its fans out too often lately. */
export function crowdedOut(world: World, promotionId: string, day: number): number {
  const lately = eventsBetween(world, day - 13, day - 1).filter((e) => e.promotionId === promotionId && e.result && e.result.gate > 0).length;
  return Math.min(0.45, Math.max(0, lately + 1 - FRESH_SHOWS) * 0.06);
}

interface HouseInput { topDraw: number[]; level: ProductionLevel; gap: number; pull: number; crowd?: number; ticket?: number; open: boolean }

/** The live crowd: how many came, and what they spent on tickets and merch. */
export function sellTickets(world: World, ev: ScheduledEvent, x: HouseInput, rng: Rng) {
  const p = world.promotions[ev.promotionId];
  const hype = 0.5 * p.popularity[ev.region] + 0.5 * mean(x.topDraw);
  const venue = VENUES[ev.venueSize];
  const boost = ev.flagship ? 1.3 : ev.kind === 'special' ? 1.15 : 1;
  const crowded = crowdedOut(world, p.id, world.day);
  const fill = clamp((0.25 + 0.75 * Math.pow(hype / 70, 1.3)) * boost * (1 + x.gap * 0.04) * (1 + x.pull) * styleShiftEffect(p, world.day).attendance * (x.crowd ?? 1) * (1 - crowded) * (0.9 + rng.next() * 0.2), 0.08, 1);
  // Nobody to put in the ring: the doors stay shut and the tickets are refunded.
  const attendance = x.open ? Math.round(venue.capacity * fill) : 0;
  const gate = Math.round(attendance * p.ticketPrice * (ev.kind === 'special' ? 1.5 : 1) * (x.ticket ?? 1));
  // Merch at the building: more when the stars on the card are hot.
  const merch = Math.round(attendance * MERCH_PER_HEAD[p.size] * (0.6 + mean(x.topDraw) / 100) * (ev.kind === 'special' ? 1.3 : 1) * (1 + (x.level - 3) * 0.08));
  return { attendance, gate, merch, crowded };
}

/** The TV audience and the network's fee. `spoiled` is the share that already knows what happens. */
export function broadcast(world: World, ev: ScheduledEvent, x: { gap: number; pull: number; spoiled?: number; open: boolean }, rng: Rng) {
  const contract = ev.kind === 'weekly_tv' || ev.kind === 'special' ? contractForTemplate(world, ev.templateId) : undefined;
  if (!contract) return { tvRevenue: 0 };
  const p = world.promotions[ev.promotionId];
  const net = world.networks[contract.networkId];
  const comp = competition(world, ev);
  const viewers = Math.round(estimateViewers(p, net, recentQuality(world, ev.templateId)) * (1 + x.pull) * comp * habit(world, ev) * (ev.allOut ? 1.05 : 1) * (1 + x.gap * 0.04) * (1 - (x.spoiled ?? 0)) * (0.93 + rng.next() * 0.14));
  const rating = tvRating(viewers, net);
  contract.history.push({ day: world.day, rating, viewers });
  if (contract.history.length > 60) contract.history.shift();
  return { contract, viewers, tvRating: rating, tvRevenue: x.open ? contract.feePerEpisode : 0, competition: comp };
}

/** The promotion's popularity follows the quality of its shows, wherever they're seen. */
export function moveFans(world: World, ev: ScheduledEvent, rating: number, exp: Record<RegionId, number>) {
  const p = world.promotions[ev.promotionId];
  const shift = styleShiftEffect(p, world.day);
  for (const r of REGION_IDS) {
    if (!exp[r]) continue;
    let d = ((rating - expectedRating(p.popularity[r])) / 50) * 0.5 * exp[r] * eventWeight(ev);
    // Word of mouth: a small company's good shows spread through its own scene.
    if (d > 0 && r === p.homeRegion) d *= 1 + 3 * Math.max(0, 1 - p.popularity[r] / 40);
    // Not rounded: small companies grow by hundredths of a point a show.
    p.popularity[r] = clamp(p.popularity[r] + d * (d > 0 ? shift.growth * (100 - p.popularity[r]) / 60 : p.popularity[r] / 60));
  }
}

/** What the wrestlers on per-appearance deals cost for one night. */
export function appearanceFees(ws: Wrestler[], ev: ScheduledEvent): number {
  let total = 0;
  for (const w of ws) {
    const c = contractWith(w, ev.promotionId);
    if (c?.type === 'per_appearance') total += c.amount;
    // Special event bonus clause.
    if (c?.clauses?.ppvBonus && ev.kind === 'special') total += c.clauses.ppvBonus;
  }
  return total;
}

/** How fans take to another pay-per-view this soon after the last one. */
export function ppvAppetite(world: World, ev: ScheduledEvent): number {
  const last = Math.max(-Infinity, ...eventsBetween(world, ev.day - 13, ev.day - 1).filter((e) => e.promotionId === ev.promotionId && e.result?.ppvBuys).map((e) => e.day));
  const days = ev.day - last;
  return days < 7 ? 0.5 : days < 14 ? 0.8 : 1;
}

/** The best segment of a show, in words, for the inbox. */
export function bestSegment(world: World, card: Segment[], results: SegmentResult[]): string {
  const best = results.reduce((a, b) => (b.rating > a.rating ? b : a));
  const seg = card.find((s) => s.id === best.segmentId)!;
  const label = seg.kind === 'match'
    ? seg.sides.map((s) => s.map((id) => world.wrestlers[id].name).join(' & ')).join(' vs ')
    : seg.participants.map((id) => world.wrestlers[id].name).join(', ') + ' promo';
  return `Best segment: ${label} (${best.rating})`;
}

export function runEvent(world: World, ev: ScheduledEvent, rng: Rng): EventResult {
  const p = world.promotions[ev.promotionId];
  const show = perform(world, ev, rng);
  const { card, segments: segResults, participants, topDraw, level, gap, buzz, blowoffDraw } = show;
  const open = card.length > 0;
  const { attendance, gate, merch, crowded } = sellTickets(world, ev, { topDraw, level, gap, pull: buzz.attendance + blowoffDraw, open }, rng);
  const tv = broadcast(world, ev, { gap, pull: buzz.viewers, open }, rng);

  // --- PPV / streaming special ---
  let ppvBuys: number | undefined;
  let ppvRevenue = 0;
  if (ev.kind === 'special' && p.size !== 'local' && !tv.contract && open) {
    const buys = ppvBuysFor(p.popularity) * ppvAppetite(world, ev);
    ppvBuys = Math.round(buys * (ev.flagship ? 1.8 : 1) * (0.6 + mean(topDraw) / 100) * (1 + buzz.ppv + blowoffDraw * 1.5));
    ppvRevenue = Math.round(ppvBuys * PPV_PRICE * PPV_PROMOTION_SHARE);
  }

  // --- Expenses ---
  const televised = Boolean(tv.contract) || (ev.kind === 'special' && p.size !== 'local');
  const costs = showCosts(p, { production: level, venueSize: ev.venueSize, kind: ev.kind, durationMinutes: ev.durationMinutes }, televised);
  costs.talent += appearanceFees(participants, ev);
  const expenses = Math.round(costs.venue + costs.crew + costs.tv + costs.talent);

  p.money += gate + merch + tv.tvRevenue + ppvRevenue - expenses;
  moveFans(world, ev, show.rating, exposure(world, ev));

  const result: EventResult = {
    rating: show.rating, segments: segResults, attendance, gate, tvRating: tv.tvRating, viewers: tv.viewers, tvRevenue: tv.tvRevenue,
    ppvBuys, ppvRevenue, merch, expenses, costs, production: level,
    ...(tv.competition !== undefined && tv.competition < 1 ? { competition: Math.round(tv.competition * 1000) / 1000 } : {}),
    ...(crowded ? { crowded } : {}),
    ...(ev.adverts?.length ? { buzz: { attendance: buzz.attendance, viewers: buzz.viewers, broken: buzz.broken } } : {}),
  };
  ev.result = result;
  punishBroken(world, ev, buzz.broken);
  deliverAnnouncements(world, ev);
  suggestFollowUp(world, ev, segResults);
  retireAfterFarewell(world, ev);

  if (p.id === world.playerPromotionId && segResults.length) {
    addInbox(world, {
      category: 'show',
      title: `${ev.name} rated ${show.rating} (${starsLabel(show.rating)})`,
      body: [
        `${formatDate(world.startDate, ev.day)} · Attendance ${attendance.toLocaleString('en-US')} · Gate ${formatMoney(gate)}`,
        tv.tvRating !== undefined ? `TV rating ${tv.tvRating.toFixed(2)} · ${formatViewers(tv.viewers!)} viewers · Fee ${formatMoney(tv.tvRevenue)}` : '',
        ppvBuys ? `PPV buys ${ppvBuys.toLocaleString('en-US')} · ${formatMoney(ppvRevenue)}` : '',
        bestSegment(world, card, segResults),
        crowded ? `You have run a lot of shows lately, so about ${Math.round(crowded * 100)}% of the crowd stayed home.` : '',
        buzz.attendance > 0 ? `Advertised matches brought in about ${Math.round(buzz.attendance * 100)}% more fans${tv.tvRating !== undefined ? ` and ${Math.round(buzz.viewers * 100)}% more viewers` : ''}.` : '',
        ...buzz.broken.map((l) => `Fans were promised ${l} and didn't get it. They're not happy.`),
        ...show.notes,
      ].filter(Boolean).join('\n'),
      ref: { type: 'event', id: ev.id },
    });
  }
  return result;
}
