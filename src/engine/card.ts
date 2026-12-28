import { eventsOf, isOpen, nightOf } from './eventindex';
import { outLabel } from './incidents';
import { brandOf, brandOfEvent, onBrand } from './brands';
import { aggravationChance, hurtCopy, hurtPenalty, injurySeverity, isInjured } from './hurt';
import { MATCH_AIMS } from './ratings/aim';
import { FORMATS, RULES, STAKES, formatOf, matchKey, ruleOf } from './matchrules';
import type { Feud, MatchFormat, MatchSegment, MatchType, Post, PostIdea, RegionId, ScheduledEvent, Segment, TalkSegment, TalkStyle, World, Wrestler } from './types';
import { TALK_STYLES, styleOf } from './talkstyles';
import { ENDINGS, OPENINGS, beatWarnings, beatsForStyle, buildUp, castOf, ensureBeats, idealMinutes, isPhysical, needsRival, rateBeats } from './beats';
import { managerPull, withMouthpiece } from './managers';
import { howEffect } from './moves';
import { assignCrew, crewEffect } from './staff';
import { productionGap, productionOf } from './economy';
import { relationInMatch } from './relationships';
import { runInRating } from './feudheat';
import { attackIssues, attackRating } from './aftermath';
import { gimmickBonus } from './gimmicks';
import { mixVerdict, tasteAt, tasteBonus } from './product';
import { Rng, hashString } from './rng';
import { atmosphereFor, matchStyleOf, rateMatch } from './ratings/match';
import { SHOW_TIME_SHARE, entranceMinutes, extraMinutes, rateShow, slotMinutes } from './ratings/show';
import { findFeud, freshFeudHeat } from './booking';
import { STALE_REPEAT, rematchCheck } from './matchups';
import { canHoldTitle, titleGender } from './titles';
import { factionRunInRating, runInHelpers, sideTeamwork } from './teams';
import { advertIssues, showBuzz } from './promote';
import { turnProblem } from './turns';
import { clamp, mean, newId, round1 } from './util';
import { inRingRating, popularityIn } from './ratings/wrestler';
import { bookedElsewhere, worksFor } from './deals';
import { creativeIssues } from './clauses';
import { championFor, matchesThatNight, tiredCrowd } from './tapings';

/**
 * Card building helpers for the booking screen: new segments, validation and
 * pre-show estimates. Estimates never touch the world or its RNG, and treat
 * hidden chemistry as neutral (the booker can't know it in advance).
 */

const LEGACY_TYPES = {
  singles: { label: 'Singles', sides: 2, perSide: 1 },
  tag: { label: 'Tag team', sides: 2, perSide: 2 },
  triple_threat: { label: 'Triple threat', sides: 3, perSide: 1 },
  fatal_four_way: { label: 'Fatal four-way', sides: 4, perSide: 1 },
  battle_royal: { label: 'Battle royal', sides: 8, perSide: 1 },
  six_man: { label: 'Six-man tag', sides: 2, perSide: 3 },
  triple_threat_tag: { label: 'Triple threat tag', sides: 3, perSide: 2 },
  fatal_four_way_tag: { label: 'Four-way tag', sides: 4, perSide: 2 },
};

/** Every match type with its default shape. Rules can also be booked in other formats (see matchrules). */
export const MATCH_TYPES: Record<MatchType, { label: string; sides: number; perSide: number }> = {
  ...(Object.fromEntries(Object.entries(RULES).map(([k, r]) => {
    const f = FORMATS[r.formats[0]];
    return [k, { label: r.label, sides: f.slots.length, perSide: f.slots[0] }];
  })) as Record<MatchType, { label: string; sides: number; perSide: number }>),
  ...LEGACY_TYPES,
};

/** Matches with weapons and big bumps: harder on the body, not for family-friendly TV. */
export const HARDCORE_TYPES: MatchType[] = (Object.keys(RULES) as MatchType[]).filter((k) => RULES[k].hardcore);
/** How much harder each type is on the body than a normal match. */
export const MATCH_RISK: Partial<Record<MatchType, number>> = Object.fromEntries(Object.entries(RULES).filter(([, r]) => r.risk !== 1).map(([k, r]) => [k, r.risk]));

/** Each side's chance (0-1) of winning a match whose winner is left to chance. */
export function randomWinnerOdds(world: World, seg: MatchSegment, region?: RegionId): number[] {
  const score = seg.sides.map((s) => {
    const ws = s.map((id) => world.wrestlers[id]).filter(Boolean);
    if (!ws.length) return 0;
    return Math.max(5, mean(ws.map((w) => popularityIn(w, region) + 0.5 * inRingRating(w.attrs) + w.momentum / 4)));
  });
  // Squared: the better side is favoured, but upsets happen.
  const weights = score.map((x) => x * x);
  const total = weights.reduce((a, b) => a + b, 0);
  return total ? weights.map((x) => x / total) : seg.sides.map(() => 1 / seg.sides.length);
}

/** Draw the winner of a match left to chance. */
export function drawWinner(world: World, seg: MatchSegment, region: RegionId | undefined, rng: Rng): number {
  const odds = randomWinnerOdds(world, seg, region);
  let roll = rng.next();
  for (let i = 0; i < odds.length; i++) { roll -= odds[i]; if (roll < 0) return i; }
  return odds.length - 1;
}

export function newMatch(world: World, type: MatchType = 'singles'): MatchSegment {
  const info = MATCH_TYPES[type];
  const rule = RULES[type];
  return {
    kind: 'match', id: newId(world, 's'), matchType: type, sides: Array.from({ length: info.sides }, () => []),
    minutes: type === 'battle_royal' ? 15 : rule && type !== 'standard' ? rule.minutes : 10, winner: 0, finish: 'clean',
  };
}

export function newTalk(world: World, kind: 'promo' | 'angle', style: TalkStyle = kind): TalkSegment {
  return { kind: TALK_STYLES[style].kind, style, id: newId(world, 's'), participants: [], targets: [], minutes: 5, beats: beatsForStyle(style) };
}

/** Change a match's type, keeping whoever fits into the new layout. */
export function retypeMatch(seg: MatchSegment, type: MatchType): MatchSegment {
  // Keep the format when the new rules allow it, otherwise take the rules' default.
  const rule = ruleOf({ matchType: type });
  const info = RULES[rule] ?? RULES.standard;
  const cur = formatOf(seg);
  const format = rule === 'standard' && type !== 'standard' ? formatOf({ matchType: type, sides: seg.sides }) : info.formats.includes(cur) ? cur : info.formats[0];
  return reformatMatch({ ...seg, ...matchKey(rule, format), format: matchKey(rule, format).format }, format);
}

/** Change who is in the match (1 vs 1, tag, handicap...) keeping the rules. */
export function reformatMatch(seg: MatchSegment, format: MatchFormat): MatchSegment {
  const key = matchKey(ruleOf(seg), format);
  const f = FORMATS[format];
  const count = f.variable ? Math.max(f.slots.length, formatOf(seg) === format ? seg.sides.length : 0) : f.slots.length;
  const sides = Array.from({ length: count }, (_, i) => [...(seg.sides[i] ?? [])]);
  // Overflow from removed sides goes to the last side so nobody silently disappears.
  for (let i = sides.length; i < seg.sides.length; i++) sides[sides.length - 1].push(...seg.sides[i]);
  const next: MatchSegment = { ...seg, matchType: key.matchType, sides, winner: seg.winner !== null && seg.winner < sides.length ? seg.winner : 0 };
  if (key.format) next.format = key.format; else delete next.format;
  if (next.stakes && STAKES[next.stakes].twoSides && sides.length !== 2) delete next.stakes;
  return next;
}

export function participantsOf(seg: Segment): string[] {
  return seg.kind === 'match' ? seg.sides.flat() : seg.participants;
}

export interface SegmentEstimate {
  rating: number;
  low: number;
  high: number;
  notes: string[];
}

const RUNS = 40;

export function estimateSegment(world: World, ev: ScheduledEvent, seg: Segment, isMain: boolean): SegmentEstimate | null {
  const rng = new Rng(hashString(seg.id + participantsOf(seg).join()));
  const region = ev.region;
  if (seg.kind === 'match') {
    if (seg.sides.length < 2 || seg.sides.some((s) => s.length === 0)) return null;
    const healthy = seg.sides.map((s) => s.map((id) => world.wrestlers[id]));
    // Anyone working hurt performs below their best.
    const sides = healthy.map((s) => s.map((w) => {
      const sev = injurySeverity(w, nightOf(ev));
      return sev ? hurtCopy(w, hurtPenalty(sev, seg.minutes, seg.protect?.includes(w.id) ?? false)) : w;
    }));
    const feud = seg.feudId ? world.feuds[seg.feudId] : findFeud(world, seg.sides[0], seg.sides.slice(1).flat());
    const title = seg.titleId ? world.titles[seg.titleId] : undefined;
    const runs = Array.from({ length: RUNS }, () =>
      rateMatch({
        sides, matchType: seg.matchType, format: seg.format, stakes: seg.stakes, minutes: seg.minutes, finish: seg.finish, feudHeat: feud?.heat,
        titlePrestige: title?.prestige, region, chemistry: () => 0, teamwork: sideTeamwork(world, seg.sides), atmosphere: atmosphereFor(ev.kind, ev.flagship, isMain),
        style: matchStyleOf(world, ev.promotionId),
        repeat: rematchCheck(world, seg, feud?.heat).stale ? STALE_REPEAT : 0, aim: seg.aim,
        ...(seg.blowoff && feud ? { blowoff: { special: ev.kind === 'special' } } : {}),
      }, rng));
    const more = matchExtras(world, ev, seg, healthy, isMain, feud) - tiredCrowd(world, ev);
    const r = runs.map((x) => round1(clamp(x.rating + more))).sort((a, b) => a - b);
    const notes = [...new Set(runs.flatMap((x) => x.notes).filter((n) => !n.startsWith('An instant') && !n.includes('chemistry')))];
    return { rating: round1(mean(r)), low: r[Math.floor(RUNS * 0.1)], high: r[Math.floor(RUNS * 0.9)], notes };
  }
  if (seg.participants.length === 0) return null;
  // A segment has one roll of luck: rate it with none, then allow for the usual swing.
  const talk = seg.beats ? seg : { ...seg };
  const flat = { normal: (m: number) => m } as unknown as Rng;
  const r = rateBeats(world, talk, ev, flat, (w) => withMouthpiece(world, w, ev.promotionId).w);
  const ps = seg.participants.map((id) => world.wrestlers[id]).filter(Boolean);
  const rating = round1(clamp(r.rating + gimmickBonus(world, ps, true) + tasteBonus(world, ev, seg).bonus - tiredCrowd(world, ev)));
  return { rating, low: clamp(rating - 4), high: clamp(rating + 4), notes: r.notes };
}

/** The card with an agent and a referee on every match, the way the show will staff it. Copies; the card stays as it is. */
function withCrew(world: World, ev: ScheduledEvent, card: Segment[]): Segment[] {
  const staffed = card.map((s) => ({ ...s }));
  assignCrew(world, { ...ev, card: staffed });
  return staffed;
}

/** What a match gets on top of the wrestling: ringside, the crew, gimmicks, taste, run-ins and a feud's build. */
function matchExtras(world: World, ev: ScheduledEvent, seg: MatchSegment, sides: Wrestler[][], isMain: boolean, feud?: Feud): number {
  // No luck in an estimate: nothing with a chance of happening happens.
  const never = { chance: () => false } as unknown as Rng;
  const all = sides.flat();
  const crew = crewEffect(world, withCrew(world, ev, [seg])[0] as MatchSegment, all, never);
  const win = seg.randomWinner || seg.winner === null ? undefined : seg.sides[seg.winner];
  const built = seg.blowoff && feud ? buildUp(feud, win && (win.some((id) => feud.sideA.includes(id)) ? 0 : win.some((id) => feud.sideB.includes(id)) ? 1 : undefined)).bonus : 0;
  // The crowd came for an advertised match.
  const ads = showBuzz(world, { ...ev, card: [seg] }).bonus[seg.id] ?? 0;
  return ads + howEffect(world, ev, { ...seg, feudId: feud?.id }, isMain).bonus + managerPull(world, ev, seg) + crew.agent + crew.referee + relationInMatch(world, sides, never).rating
    + gimmickBonus(world, all, false) + tasteBonus(world, ev, seg).bonus + factionRunInRating(world, ev, seg) + runInRating(world, ev, seg) + attackRating(world, ev, seg) + built;
}

export function estimateCard(world: World, ev: ScheduledEvent, card: Segment[]) {
  const dark = (s: Segment) => s.kind === 'match' && Boolean(s.dark);
  const mainIdx = card.reduce((m, s, i) => (dark(s) ? m : i), -1);
  const segments = withCrew(world, ev, card).map((s, i) => estimateSegment(world, ev, s, i === mainIdx));
  const rated = card.map((s, i) => ({ kind: s.kind, minutes: s.minutes, entrance: extraMinutes(s), rating: segments[i]?.rating ?? 0 })).filter((_, i) => segments[i] && !dark(card[i]));
  const show = rated.length ? rateShow(rated, ev.durationMinutes) : null;
  const aired = card.filter((s) => !dark(s));
  if (show) {
    // The mix this crowd wants and how big the show looks count too.
    const p = world.promotions[ev.promotionId];
    const mix = aired.length >= 3 ? mixVerdict(tasteAt(world, ev), aired, ev.kind === 'special').bonus : 0;
    const gap = productionGap(p, productionOf(p, p.shows.find((t) => t.id === ev.templateId) ?? {}));
    show.rating = round1(clamp(show.rating + mix + gap * 2));
  }
  const used = aired.reduce((s, x) => s + slotMinutes(x), 0);
  const entrances = aired.reduce((s, x) => s + entranceMinutes(x), 0);
  return { segments, show, used, entrances, budget: Math.round(ev.durationMinutes * SHOW_TIME_SHARE) };
}

export interface CardIssue {
  segmentId?: string;
  level: 'error' | 'warning';
  text: string;
}

export function cardIssues(world: World, ev: ScheduledEvent, card: Segment[]): CardIssue[] {
  const issues: CardIssue[] = [...advertIssues(world, ev, card as { id: string; kind: string; sides?: string[][] }[])];
  const name = (id: string) => world.wrestlers[id]?.name ?? id;
  const seen = new Map<string, number>();
  card.forEach((seg) => {
    for (const id of participantsOf(seg)) seen.set(id, (seen.get(id) ?? 0) + (seg.kind === 'match' ? 1 : 0));
  });

  for (const seg of card) {
    const add = (level: CardIssue['level'], text: string) => issues.push({ segmentId: seg.id, level, text });
    const ids = participantsOf(seg);
    if (ids.length === 0) add('error', 'Nobody is booked in this segment.');
    const turnIssue = turnProblem(world, seg);
    if (turnIssue) add('error', turnIssue);
    if (seg.kind === 'match' && seg.farewellOf && !ids.includes(seg.farewellOf)) add('error', `${name(seg.farewellOf)} has to be in their own farewell match.`);
    if (new Set(ids).size !== ids.length) add('error', 'The same wrestler is in this segment twice.');
    if (seg.kind === 'match' && seg.dark && seg.titleId) add('error', 'A title match has to be on the air, not a dark match.');
    if (seg.kind === 'match' && seg.dark && seg.blowoff) add('warning', 'Ending a feud in a dark match: the TV audience never sees the payoff.');
    if (seg.kind === 'match' && seg.runIns?.length) {
      for (const r of seg.runIns) {
        const w = world.wrestlers[r.id];
        if (!w) continue;
        if (seg.sides.flat().includes(r.id)) add('error', `${w.name} is in the match and can't also run in.`);
        else if (isInjured(w, nightOf(ev))) add('warning', `${w.name} is hurt and can't run in.`);
        else if (r.side >= seg.sides.length) add('error', `${w.name} runs in for a side that isn't there.`);
      }
    }
    if (seg.kind === 'match' && seg.runIn) {
      const t = world.teams?.[seg.runIn];
      if (!t || !seg.sides.flat().some((id) => t.memberIds.includes(id))) add('error', 'The faction running in has nobody in this match.');
      else if (!runInHelpers(world, seg, seg.runIn, nightOf(ev)).length) add('warning', `Nobody from ${t.name} is free to run in.`);
      else if (seg.winner === null || !seg.sides[seg.winner].some((id) => t.memberIds.includes(id))) add('warning', `${t.name} run in and still lose: it will backfire.`);
    }
    if (seg.kind === 'match') for (const why of attackIssues(world, ev, seg)) add('warning', why);
    if (seg.kind === 'match' && seg.titleId) {
      const t = world.titles[seg.titleId];
      const tb = t?.brandId && world.promotions[ev.promotionId].brands?.find((b) => b.id === t.brandId);
      const eb = brandOfEvent(world, ev);
      if (tb && eb && tb.id !== eb.id) add('warning', `The ${t.name} belongs to ${tb.name}.`);
    }
    for (const id of new Set(ids)) {
      const w = world.wrestlers[id];
      if (!w) continue;
      if (!worksFor(w, ev.promotionId)) add('error', `${w.name} is not under contract with us.`);
      else {
        const clash = bookedElsewhere(world, id, nightOf(ev), ev.promotionId);
        if (clash) add('error', `${w.name} is booked on ${clash.name} (${world.promotions[clash.promotionId]?.abbr ?? 'another promotion'}) that night.`);
      }
      if (!onBrand(world, w, ev)) add('warning', `${w.name} is on ${brandOf(world, w, ev.promotionId)!.name}, not ${brandOfEvent(world, ev)!.name}. Crossing brands is fine now and then.`);
      if (seg.kind === 'match' && w.managerOnly) add('error', `${w.name} works only as a manager and doesn't wrestle.`);
      const sev = injurySeverity(w, nightOf(ev));
      if (sev && seg.kind !== 'match') {
        // Talking is fine; a physical angle is a risk.
        if (seg.beats ? isPhysical(seg.beats) : styleOf(seg) === 'attack') add('warning', `${w.name} is injured: keep them out of the physical part.`);
      } else if (sev === 'severe') add('error', `${w.name} has a severe injury and can't wrestle (back in ${w.injuredUntil! - nightOf(ev)} days). They can still cut a promo.`);
      else if (sev && seg.kind === 'match') {
        const prot = seg.protect?.includes(id) ?? false;
        const risk = (MATCH_RISK[seg.matchType] ?? 1) * MATCH_AIMS[seg.aim ?? 'balanced'].risk;
        const chance = Math.round(aggravationChance(w, nightOf(ev), seg.minutes, risk, prot) * 100);
        add('warning', `${w.name} would work hurt (${sev} injury, ${w.injuredUntil! - nightOf(ev)} days left)${prot ? ', protected' : ''}: about ${chance}% chance it gets worse, and they won't be at their best.`);
      } else if (w.injuredUntil !== undefined && w.injuredUntil >= nightOf(ev)) add('error', `${w.name} is ${outLabel(w).toLowerCase()}.`);
      else if (w.condition < 50) add('warning', `${w.name} is worn down (${Math.round(w.condition)}% condition): injury risk is higher.`);
      if (seg.kind === 'match' && (seen.get(id) ?? 0) > 1) add('error', `${w.name} is in more than one match.`);
      const others = seg.kind === 'match' ? matchesThatNight(world, ev, id) : 0;
      if (others >= 3) add('error', `${w.name} already has ${others} matches that night. Nobody can work more than three.`);
      // Working twice at a taping is normal. A third time is asking for trouble.
      else if (others === 2) add('warning', `${w.name} also wrestles ${others} other matches that night: each one wears them down.`);
    }
    for (const t of creativeIssues(world, ev.promotionId, seg)) add('error', t);
    if (seg.kind === 'match') {
      if (seg.sides.length < 2) add('error', 'A match needs at least two sides.');
      else if (seg.sides.some((s) => s.length === 0)) add('error', 'Every side needs at least one wrestler.');
      if (!seg.randomWinner && seg.winner !== null && seg.winner >= seg.sides.length) add('error', 'Pick a winner.');
      if (seg.titleId) {
        const t = world.titles[seg.titleId];
        // At a taping the belt may be booked to change hands an episode earlier. Left to chance, nobody can say yet.
        const holders = championFor(world, ev, t);
        if (holders?.length && !holders.some((id) => ids.includes(id))) add('error', holders === t.holderIds
          ? `The ${t.name} holder (${t.holderIds.map(name).join(' & ')}) is not in this match.`
          : `By then the ${t.name} belongs to ${holders.map(name).join(' & ')}, who won it earlier that night and isn't in this match.`);
        else if (!holders) add('warning', `The ${t.name} is on the line earlier that night with the winner left to chance. If the champion isn't in this match, it goes ahead without the title.`);
        if (t.retired) add('error', `The ${t.name} is retired.`);
        for (const id of ids) {
          const w = world.wrestlers[id];
          if (w && !canHoldTitle(world, t, w)) add('error', `${w.name} can't hold the ${t.name} (${titleGender(world, t) === 'female' ? "women's" : "men's"} title).`);
        }
      }
      if (seg.sides.length >= 2 && seg.sides.every((s) => s.length)) {
        const feudNow = seg.feudId ? world.feuds[seg.feudId] : findFeud(world, seg.sides[0], seg.sides.slice(1).flat());
        const rm = rematchCheck(world, seg, feudNow?.heat);
        const when = rm.days === 7 ? 'last week' : `${rm.days} days ago`;
        if (rm.stale) add('warning', `This exact match happened ${when}. Unless it's the blowoff, has a new stipulation or the feud got hotter, the crowd will barely care.`);
      }
      const noWinner = seg.finish === 'no_contest' || seg.finish === 'draw';
      if (seg.winner === null && !seg.randomWinner && !noWinner) add('warning', 'No winner set: use "Draw" or "No contest" as the finish, or pick a winner.');
      if (noWinner && seg.tournament) add('warning', `Nobody moves on in the tournament after a ${seg.finish === 'draw' ? 'draw' : 'no contest'}. You would have to book this match again.`);
      if (seg.blowoff) {
        const feud = seg.feudId ? world.feuds[seg.feudId] : seg.sides.length >= 2 ? findFeud(world, seg.sides[0], seg.sides.slice(1).flat()) : undefined;
        if (!feud || feud.endedDay !== undefined) add('error', 'A blowoff match needs an active feud between these wrestlers.');
        else {
          if (seg.winner === null && !seg.randomWinner) add('error', 'A blowoff needs a winner: it decides who won the feud.');
          else if (seg.finish !== 'clean' && seg.finish !== 'squash') add('warning', 'Blowoffs work best with a clean finish.');
          if (ev.kind !== 'special') add('warning', 'Blowoffs pay off far better on a special than on weekly TV.');
          if (feud.heat < 45) add('warning', `The feud is only at heat ${Math.round(feud.heat)}: the payoff will feel flat.`);
        }
      }
    } else {
      const beats = seg.beats ?? ensureBeats(world, { ...seg }, ev.promotionId, nightOf(ev));
      const { a, b, savers } = castOf(seg);
      if (ids.length) {
        if (!a.length) add('error', 'The segment needs someone to lead it.');
        else if (needsRival(beats) && !b.length) add('error', `"${ENDINGS[beats.end].two ? ENDINGS[beats.end].label : OPENINGS[beats.open].label}" needs someone on the other side.`);
        else if (beats.end === 'save' && !savers.length) add('error', 'Pick who makes the save.');
        else for (const why of beatWarnings(world, { ...seg, beats }, ev.promotionId, nightOf(ev))) add('warning', why);
      }
      const [lo, hi] = idealMinutes(beats);
      if (seg.minutes > hi + 2) add('warning', `A segment like this works best at ${lo}-${hi} minutes; this one will drag.`);
    }
  }

  const { used, budget } = estimateCard(world, ev, card);
  if (card.length === 0) issues.push({ level: 'error', text: 'The card is empty.' });
  else {
    if (used > budget * 1.1) issues.push({ level: 'warning', text: `${used} minutes booked for about ${budget} available: the show will run long.` });
    if (used < budget * 0.8) issues.push({ level: 'warning', text: `Only ${used} of about ${budget} minutes booked: the show will feel thin.` });
    if (card[card.length - 1].kind !== 'match') issues.push({ level: 'warning', text: 'The show ends on a talking segment instead of a match.' });
  }
  return issues;
}

// ---------- Player storylines ----------

export function startFeud(world: World, promotionId: string, sideA: string[], sideB: string[], titleId?: string): Feud {
  const existing = findFeud(world, sideA, sideB);
  if (existing) return existing;
  const f: Feud = { id: newId(world, 'f'), promotionId, sideA, sideB, heat: freshFeudHeat(world, sideA, sideB), titleId, startDay: world.day };
  world.feuds[f.id] = f;
  return f;
}

export function endFeud(world: World, feudId: string) {
  const f = world.feuds[feudId];
  if (f && !f.endedDay) f.endedDay = world.day;
}

export function activeFeuds(world: World, promotionId: string): Feud[] {
  return Object.values(world.feuds).filter((f) => f.promotionId === promotionId && !f.endedDay).sort((a, b) => b.heat - a.heat);
}


/** The player's next show that hasn't happened yet. */
export function nextPlayerShow(world: World): ScheduledEvent | undefined {
  return [...eventsOf(world, world.playerPromotionId)]
    .filter((e) => isOpen(e) && e.day >= world.day)
    .sort((a, b) => nightOf(a) - nightOf(b) || a.day - b.day)[0];
}

/**
 * The show a fan idea is booked on, if it still is: the segment must still be on the card
 * (a show that ran keeps its card). Clearing the card un-books the idea.
 */
export function ideaBookedOn(world: World, post: Post): ScheduledEvent | undefined {
  const ev = post.bookedEventId ? world.events[post.bookedEventId] : undefined;
  if (!ev || !post.idea) return undefined;
  const segs = ev.card ?? [];
  const ids = post.idea.wrestlerIds;
  const hit = segs.some((s) => post.bookedSegmentId
    ? s.id === post.bookedSegmentId
    : ids.every((id) => (s.kind === 'match' ? s.sides.flat() : s.participants).includes(id)));
  return hit ? ev : undefined;
}

/** Why a fan idea can't be booked right now (undefined = it can). */
export function ideaBlocker(world: World, idea: PostIdea): string | undefined {
  const me = world.playerPromotionId;
  for (const id of idea.wrestlerIds) {
    const w = world.wrestlers[id];
    if (!w || !worksFor(w, me)) return `${w?.name ?? 'Someone'} isn't on your roster`;
  }
  if (idea.kind === 'title') {
    const t = idea.titleId ? world.titles[idea.titleId] : undefined;
    if (!t || !t.holderIds.length) return 'That title is vacant';
    if (t.holderIds.includes(idea.wrestlerIds[0])) return 'They already hold it';
  }
  if (!nextPlayerShow(world)) return 'No upcoming show';
  return undefined;
}

/**
 * Turn a fan idea into a segment: dream match -> singles match, title pick ->
 * title match against the champion, push -> a promo, turn -> an angle.
 */
export function segmentFromIdea(world: World, idea: PostIdea): Segment {
  const ids = idea.wrestlerIds;
  if (idea.kind === 'dream_match' || idea.kind === 'title') {
    const m = newMatch(world);
    const title = idea.kind === 'title' && idea.titleId ? world.titles[idea.titleId] : undefined;
    m.sides = title ? [[ids[0]], [...title.holderIds]] : [[ids[0]], [ids[1]]];
    if (title) { m.titleId = title.id; m.minutes = 15; }
    const feud = findFeud(world, m.sides[0], m.sides[1]);
    if (feud) m.feudId = feud.id;
    return m;
  }
  const t = newTalk(world, 'promo');
  t.participants = [ids[0]];
  const w = world.wrestlers[ids[0]];
  if (idea.kind === 'turn' && w) t.turn = { wrestlerId: w.id, to: w.alignment === 'heel' ? 'face' : 'heel' };
  return t;
}
