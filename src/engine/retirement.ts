// Retirements and the Hall of Fame.
//
// Age, wear, a fading spot and bad morale push wrestlers toward retirement. Other promotions'
// wrestlers simply retire; the player's come to the office first, and the player can talk
// them out of it, let them go, or give them a farewell match (a big draw, and an emotional
// night). Retired wrestlers with a real career can be inducted into the player's Hall of
// Fame, a few per year. The world starts with some legends from before the game.

import { eventsBetween } from './eventindex';
import { noteDebut, noteRetirement } from './history';
import { retireToStaff } from './staff';
import { dateOf, formatDate } from './calendar';
import { participantsOf } from './card';
import { addInbox } from './inbox';
import { ageOf, personalityOf, stats } from './people';
import { inRingRating, popularityIn } from './ratings/wrestler';
import { Rng, hashString } from './rng';
import { incidentPost } from './social';
import { removeFromTeam, teamsOf } from './teams';
import { endReign, reignsOf } from './titles';
import { generateWrestler } from './generate/wrestler';
import { ringName } from './generate/names';
import type { HallOfFamer, MatchSegment, RegionId, ScheduledEvent, SegmentResult, World, Wrestler } from './types';
import { clamp, newId, round1 } from './util';
import { worksFor } from './deals';

/** Hall of Fame inductees per class (calendar year). */
export const HOF_CLASS_SIZE = 3;
/** How long a farewell tour lasts at most. */
export const FAREWELL_DAYS = 42;

const yearOf = (world: World, day = world.day) => dateOf(world.startDate, day).getUTCFullYear();

// ------------------------------------------------------------------ deciding to retire

/** Weekly chance this wrestler decides to retire, 0..1, and why. */
export function retirementRisk(world: World, w: Wrestler): { chance: number; reasons: string[] } {
  const age = ageOf(w, world.day);
  const reasons: string[] = [];
  if (w.retired || age < 35) return { chance: 0, reasons };
  // Weekly odds: about 3% a year in the late thirties, a quarter at 45-47, most past 50.
  let chance = age >= 51 ? 0.045 : age >= 48 ? 0.028 : age >= 45 ? 0.016 : age >= 42 ? 0.008 : age >= 39 ? 0.0035 : 0.0008;
  reasons.push(`${age} years old`);
  const mul = (m: number, why: string) => { chance *= m; reasons.push(why); };
  if (inRingRating(w.attrs) < 45) mul(1.5, 'the body is slowing down');
  if ((w.injuredUntil ?? -1) - world.day > 60) mul(3, 'a long injury');
  if (w.morale < 35) mul(1.5, 'unhappy');
  if (!w.contract) mul(age >= 40 ? 4 : 2, 'no job');
  if (w.momentum < -30) mul(1.3, 'going nowhere');
  const region = w.contract ? world.promotions[w.contract.promotionId]?.homeRegion : w.nationality;
  if (popularityIn(w, region) >= 60) mul(0.6, 'still a big star');
  // Wrestlers near the top of the card have the most reason to keep going.
  if (w.contract && w.cardPosition === 'main') mul(0.55, 'still in the main event');
  else if (w.contract && w.cardPosition === 'upper') mul(0.65, 'still near the top of the card');
  if (personalityOf(w).ambition >= 70) mul(0.8, 'still hungry');
  return { chance: Math.min(0.5, chance), reasons };
}

/** Take a wrestler out of the business: titles, teams, feuds, contract and future cards. */
export function retireWrestler(world: World, w: Wrestler, ev?: ScheduledEvent) {
  if (w.retired) return;
  debut(world, w.nationality);
  const from = w.contract?.promotionId;
  for (const t of Object.values(world.titles)) if (t.holderIds.includes(w.id)) endReign(world, t, 'retired', ev);
  for (const t of teamsOf(world, w.id)) removeFromTeam(world, t, w.id, `${w.name} retired.`);
  for (const f of Object.values(world.feuds)) if (!f.endedDay && (f.sideA.includes(w.id) || f.sideB.includes(w.id))) f.endedDay = world.day;
  for (const e of eventsBetween(world, world.day)) {
    if (e.result || e.taped || !e.card || e === ev) continue;
    e.card = e.card.filter((s) => !participantsOf(s).includes(w.id));
  }
  delete w.contract;
  delete w.farewell;
  delete w.promise;
  delete w.rivalOffer;
  delete w.preContract;
  delete w.injuredUntil;
  w.retired = true;
  w.retiredDay = world.day;
  if (from) w.retiredFrom = from;
  retireToStaff(world, w);
  noteRetirement(world, w);
}

/** Someone new breaks into the business, so the talent pool doesn't dry up as veterans leave. */
function debut(world: World, region: RegionId) {
  const rng = new Rng(hashString(`${world.seed}:debut:${world.day}:${world.nextId}`));
  // Most rookies are raw. Now and then one arrives that everybody in the business is talking about.
  const gift = rng.next();
  const [lo, hi, ceiling] = gift < 0.06 ? [42, 55, rng.int(86, 97)] : gift < 0.24 ? [36, 50, rng.int(72, 86)] : [28, 46, 0];
  const w = generateWrestler(rng, { id: newId(world, 'w'), nationality: region, age: rng.int(19, 25), level: rng.int(lo, hi), homePopularity: rng.range(1, 8) }, world.day);
  if (ceiling) {
    w.hidden.potential = Math.max(w.hidden.potential, ceiling);
    if (ceiling >= 86) for (const k of ['starQuality', 'charisma'] as const) w.attrs[k] = Math.max(w.attrs[k], rng.int(55, 78));
  }
  delete w.contract;
  world.wrestlers[w.id] = w;
  noteDebut(world, w);
}

/** Weekly: who decides to hang up the boots, and farewell tours that ran out of time. */
export function weeklyRetirements(world: World) {
  const rng = new Rng(hashString(`${world.seed}:retire:${world.day}`));
  const me = world.playerPromotionId;
  for (const w of Object.values(world.wrestlers)) {
    if (w.retired || w.managerOnly) continue;
    // Nobody has booked them in over a year: most find another line of work.
    if (w.contract) delete w.idleSince;
    else if (world.day - (w.idleSince ??= world.day) > 365 && rng.chance((ageOf(w, world.day) >= 30 ? 0.025 : 0.01) * (popularityIn(w) >= 30 ? 0.3 : 1))) {
      retireWrestler(world, w);
      continue;
    }
    const mine = worksFor(w, me);
    if (w.farewell) {
      if (world.day >= w.farewell.byDay) {
        retireWrestler(world, w);
        if (mine) addInbox(world, { category: 'roster', title: `${w.name} has retired`, body: `${w.name} never got a farewell match and quietly retired. Fans wanted a goodbye.`, ref: { type: 'wrestler', id: w.id } });
      }
      continue;
    }
    if (mine && w.retireTalkDay !== undefined && world.day - w.retireTalkDay < 180) continue;
    if (!rng.chance(retirementRisk(world, w).chance)) continue;
    if (!mine) {
      const big = popularityIn(w) >= 30;
      const pid = w.contract?.promotionId;
      retireWrestler(world, w);
      if (big && pid) incidentPost(world, `retire:${w.id}`, pid, 'insider', ['{n} has retired. What a career.', 'End of an era: {n} is hanging up the boots.'], 'neutral', { n: w.name }, w);
      continue;
    }
    const reasons = retirementRisk(world, w).reasons.slice(1).join(', ');
    const why = reasons ? reasons.charAt(0).toUpperCase() + reasons.slice(1) : 'Time catches up with everyone';
    w.retireTalkDay = world.day;
    addInbox(world, {
      category: 'roster', title: `${w.name} is thinking about retiring`,
      body: `${w.name} (${ageOf(w, world.day)}) came to the office. ${why}. They're ready to call it a career.`,
      ref: { type: 'wrestler', id: w.id }, topic: `retire:${w.id}`,
      actions: [
        { id: 'ret_farewell', label: 'Give them a farewell match' },
        { id: 'ret_stay', label: 'Talk them out of it' },
        { id: 'ret_now', label: 'Thank them and let them go' },
      ],
    });
  }
  newTalent(world);
  hofReminder(world);
}

/** Share of the business under 25 that the training schools keep topping up to. */
const YOUNG_SHARE = 0.2;

/**
 * Weekly: schools and indies keep turning out rookies, so the business doesn't grey. More arrive
 * when young talent is scarce, none when the business is already bigger than it started.
 */
function newTalent(world: World) {
  const active = Object.values(world.wrestlers).filter((w) => !w.retired);
  world.talentBaseline ??= active.length;
  if (active.length >= world.talentBaseline * 1.12) return;
  const young = active.filter((w) => ageOf(w, world.day) < 25).length / Math.max(1, active.length);
  const n = young < YOUNG_SHARE * 0.5 ? 2 : young < YOUNG_SHARE ? 1 : 0;
  const rng = new Rng(hashString(`${world.seed}:talent:${world.day}`));
  const regions = active.map((w) => w.nationality);
  for (let i = 0; i < n; i++) debut(world, rng.pick(regions));
}

/** Start a farewell tour: they retire after their farewell match, or by the deadline. */
export function announceRetirement(world: World, w: Wrestler, days = FAREWELL_DAYS) {
  w.farewell = { announcedDay: world.day, byDay: world.day + days };
  w.retireTalkDay = world.day;
}

/** The player's answer to "thinking about retiring". */
export function answerRetirement(world: World, topic: string, action: string): string {
  const w = world.wrestlers[topic.split(':')[1]];
  if (!w || w.retired) return 'Too late.';
  if (action === 'ret_now') { retireWrestler(world, w); return `${w.name} has retired. Thank you for everything.`; }
  if (action === 'ret_farewell') { announceRetirement(world, w); return `${w.name}'s farewell is announced. Book their last match before ${formatDate(world.startDate, w.farewell!.byDay, false)}.`; }
  const p = personalityOf(w);
  const odds = 0.25 + (p.loyalty - 50) / 200 + (w.morale - 50) / 200 + (popularityIn(w) >= 50 ? 0.15 : 0);
  if (new Rng(hashString(`${world.seed}:stay:${w.id}:${world.day}`)).chance(clamp(odds, 0.05, 0.85))) {
    w.morale = clamp(w.morale + 4);
    return `${w.name} agreed to keep going, for now.`;
  }
  announceRetirement(world, w, 28);
  return `${w.name} has made up their mind. They'll retire within four weeks; give them a farewell match.`;
}

/** A farewell match for someone on their way out. */
export function farewellDraft(world: World, w: Wrestler, opponentId?: string): MatchSegment {
  return {
    kind: 'match', id: newId(world, 's'), matchType: 'singles', sides: [[w.id], opponentId ? [opponentId] : []],
    minutes: 15, winner: 0, finish: 'clean', farewellOf: w.id,
  };
}

/** Rating bonus for a farewell match, applied before the show is rated. */
export function farewellBonus(world: World, seg: MatchSegment, r: SegmentResult) {
  const w = seg.farewellOf ? world.wrestlers[seg.farewellOf] : undefined;
  if (!w || !seg.sides.flat().includes(w.id)) return;
  const b = Math.round(3 + popularityIn(w) / 20);
  r.rating = Math.round(clamp(r.rating + b) * 10) / 10;
  r.breakdown['Farewell'] = b;
  r.notes.push(`${w.name}'s farewell. The crowd gave them a standing ovation.`);
}

/** After the show: whoever had their farewell match retires. */
export function retireAfterFarewell(world: World, ev: ScheduledEvent) {
  for (const s of ev.card ?? []) {
    if (s.kind !== 'match' || !s.farewellOf || !s.sides.flat().includes(s.farewellOf)) continue;
    const w = world.wrestlers[s.farewellOf];
    if (!w || w.retired) continue;
    retireWrestler(world, w, ev);
    incidentPost(world, `farewell:${w.id}`, ev.promotionId, 'fan', ['Not crying, you are. Thank you {n}.', '{n} said goodbye tonight. What a career. {tag}'], 'positive', { n: w.name }, w);
  }
}

// ------------------------------------------------------------------ legacy and the Hall of Fame

/** How big a career was, 0-100, with the parts that make it up. */
export function legacyOf(world: World, w: Wrestler): { score: number; parts: [string, number][] } {
  const s = stats(w);
  const reigns = reignsOf(world, w.id);
  const lg = w.legend;
  const endDay = w.retiredDay ?? world.day;
  const years = lg ? lg.to - lg.from : Math.max(0, ageOf(w, endDay) - 20);
  const peak = Math.max(lg?.peak ?? 0, ...s.history.map((h) => h.pop), ...Object.values(w.popularity));
  const titleDays = reigns.reduce((t, r) => t + r.days, 0);
  const parts: [string, number][] = [
    ['Titles', Math.round(Math.min(35, (lg?.titles ?? 0) * 6 + reigns.length * 6 + titleDays / 90))],
    ['Peak popularity', Math.round(peak * 0.35)],
    ['Longevity', Math.round(Math.min(20, years))],
    ['Big matches', Math.round(Math.min(15, s.mainEvents * 0.2 + (lg ? lg.peak / 8 : 0)) + (s.best >= 80 ? 5 : s.best >= 70 ? 2 : 0))],
  ];
  return { score: Math.round(clamp(parts.reduce((t, [, v]) => t + v, 0))), parts };
}

export const inHallOfFame = (world: World, wid: string) => (world.hallOfFame ?? []).find((h) => h.wrestlerId === wid);
export const hofClass = (world: World, year = yearOf(world)) => (world.hallOfFame ?? []).filter((h) => h.year === year);

/** Retired wrestlers with a career worth honouring, best first. */
export function hofCandidates(world: World): { w: Wrestler; legacy: number }[] {
  return Object.values(world.wrestlers)
    .filter((w) => w.retired && !inHallOfFame(world, w.id))
    .map((w) => ({ w, legacy: legacyOf(world, w).score }))
    .filter((c) => c.legacy >= 40)
    .sort((a, b) => b.legacy - a.legacy);
}

/** Why this wrestler can't be inducted now (undefined = they can). */
export function hofProblem(world: World, w: Wrestler): string | undefined {
  if (!w.retired) return 'Only retired wrestlers can be inducted.';
  if (inHallOfFame(world, w.id)) return 'Already in the Hall of Fame.';
  if (legacyOf(world, w).score < 40) return "Their career isn't big enough.";
  if (hofClass(world).length >= HOF_CLASS_SIZE) return `This year's class is full (${HOF_CLASS_SIZE}).`;
  return undefined;
}

/** Induct a legend: fans love the nostalgia, and the promotion looks like the home of wrestling history. */
export function induct(world: World, w: Wrestler): string {
  const why = hofProblem(world, w);
  if (why) return why;
  const { score, parts } = legacyOf(world, w);
  const p = world.promotions[world.playerPromotionId];
  const KNOWN: Record<string, string> = { Titles: 'championship gold', 'Peak popularity': 'drawing crowds', Longevity: 'a long career', 'Big matches': 'big-match performances' };
  const best = KNOWN[[...parts].sort((a, b) => b[1] - a[1])[0][0]];
  const entry: HallOfFamer = {
    wrestlerId: w.id, name: w.name, year: yearOf(world), day: world.day, legacy: score,
    summary: careerLine(world, w) + `, best known for ${best}`,
  };
  (world.hallOfFame ??= []).push(entry);
  p.popularity[p.homeRegion] = round1(clamp(p.popularity[p.homeRegion] + score / 60));
  w.popularity[p.homeRegion] = round1(clamp(w.popularity[p.homeRegion] + 5));
  incidentPost(world, `hof:${w.id}`, p.id, 'fan', ['{n} in the {promo} Hall of Fame. Deserved.', 'Hall of Famer {n}. Has a nice ring to it. {tag}'], 'positive', { n: w.name }, w);
  return '';
}

/** "1998-2026, 4 title reigns" style summary. */
export function careerLine(world: World, w: Wrestler): string {
  const lg = w.legend;
  const endYear = w.retiredDay !== undefined ? yearOf(world, w.retiredDay) : yearOf(world);
  const startYear = lg ? lg.from : dateOf(world.startDate, w.birthDay).getUTCFullYear() + 20;
  const titles = (lg?.titles ?? 0) + reignsOf(world, w.id).length;
  return `${startYear}-${lg ? lg.to : endYear}, ${titles} title reign${titles === 1 ? '' : 's'}`;
}

/** Each January: time to pick a class. */
function hofReminder(world: World) {
  const d = dateOf(world.startDate, world.day);
  if (d.getUTCMonth() !== 0 || d.getUTCDate() > 7) return;
  const n = hofCandidates(world).length;
  if (!n) return;
  addInbox(world, {
    category: 'news', title: `Hall of Fame, class of ${d.getUTCFullYear()}`,
    body: `${n} retired wrestler${n === 1 ? ' is' : 's are'} eligible. You can induct up to ${HOF_CLASS_SIZE} this year from the Legends page.`,
  });
}

// ------------------------------------------------------------------ legends from before the game

const LEGEND_REGIONS: RegionId[] = ['usa', 'usa', 'usa', 'mexico', 'mexico', 'japan', 'japan', 'uk', 'canada', 'europe', 'latam', 'oceania'];

/** A dozen retired names from wrestling's past, so the Hall of Fame has history from day one. */
export function generateLegends(world: World) {
  if (Object.values(world.wrestlers).some((w) => w.legend)) return;
  const rng = new Rng(hashString(`${world.rosterSeed ?? world.seed}:legends`));
  const year = yearOf(world, 0);
  const taken = new Set(Object.values(world.wrestlers).map((w) => w.name));
  LEGEND_REGIONS.forEach((region, i) => {
    const gender = i % 4 === 3 ? 'female' : 'male';
    const age = rng.int(52, 72);
    let name = '';
    for (let k = 0; k < 20 && (!name || taken.has(name)); k++) name = ringName(rng, region, gender, rng.pick(['brawler', 'technician', 'entertainer', 'powerhouse', 'highflyer'] as const));
    taken.add(name);
    const peak = rng.int(45, 90);
    const w = generateWrestler(rng, { id: `wl${i + 1}`, nationality: region, gender, age, level: rng.int(40, 60), homePopularity: Math.round(peak * 0.45), name }, 0);
    const to = year - rng.int(3, Math.max(4, age - 45));
    const from = to - rng.int(12, 26);
    w.legend = { from, to, titles: Math.round((peak - 35) / 8) + rng.int(0, 3), peak };
    delete w.contract;
    w.retired = true;
    w.retiredDay = -Math.round((year - to) * 365.25);
    world.wrestlers[w.id] = w;
  });
}
