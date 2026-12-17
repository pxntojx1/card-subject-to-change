import type { Alignment, Finish, MatchAim, MatchFormat, MatchStake, MatchStyle, MatchType, Style, Wrestler, RegionId } from '../types';
import { aimEffect } from './aim';
import { STYLE_PROFILES, styleFit } from './styles';
import { FORMATS, RULES, STAKES } from '../matchrules';
import type { Rng } from '../rng';
import { hashString } from '../rng';
import { clamp, mean, round1 } from '../util';
import { inRingRating, moraleEffect, popularityIn, starPowerRating } from './wrestler';

/**
 * MATCH RATING (0-100, shown as 0-5 stars)
 * ========================================
 *   raw = 0.70·Performance + 0.30·Crowd + Chemistry + StyleClash + Finish + Noise
 *   rating = min(raw, DurationCap(minutes))
 *
 * Performance: how well the match is *worked* (in-ring skill, the better
 *   worker carrying the weaker one, psychology for long matches, stamina vs length).
 * Crowd: how much the audience *cares* (popularity, feud heat, face/heel dynamic).
 * DurationCap: a 3-minute match can't be a classic; length must be earned.
 */

export interface MatchInput {
  sides: Wrestler[][];
  matchType: MatchType;
  /** Format when the rules are booked outside their default shape. */
  format?: MatchFormat;
  /** What is on the line: the crowd cares more. */
  stakes?: MatchStake;
  minutes: number;
  finish: Finish;
  feudHeat?: number; // 0-100
  titlePrestige?: number; // 0-100
  region?: RegionId;
  seed?: string; // used for deterministic chemistry
  /** How well each side works as a unit (tag teams), added to the rating. */
  teamwork?: number;
  /** Chemistry overrides (pair key -> -10..10), e.g. from a custom DB. */
  chemistry?: (a: Wrestler, b: Wrestler) => number;
  /**
   * Same match shown within the last 3 weeks: the crowd has seen it.
   * true = full penalty; a number 0-1 scales it (fresher repeats hurt less).
   */
  repeat?: boolean | number;
  /** Big-show atmosphere added to the crowd score (0 on TV, up to ~12 for a flagship main event). */
  atmosphere?: number;
  /** The crowd's taste (defaults to workrate). */
  style?: MatchStyle;
  /** Override the style's crowd share (Ratings Lab experiments). */
  crowdWeight?: number;
  /** The match that ends its feud, and whether it's on a special. */
  blowoff?: { special: boolean };
  /** The approach the workers take. */
  aim?: MatchAim;
}

/**
 * What a blowoff adds to a match: a hot feud pays off big, a cold one disappoints.
 * Full on a special, half on weekly TV.
 */
export function blowoffBonus(heat: number, special: boolean): number {
  const b = Math.max(-8, Math.min(12, (heat - 45) / 4));
  return round1(special ? b : b / 2);
}

/** A short verdict on a blowoff before it happens. */
export function blowoffOutlook(heat: number): string {
  if (heat >= 70) return 'The crowd is desperate to see this end.';
  if (heat >= 55) return 'Hot enough to pay off well.';
  if (heat >= 45) return 'It will do the job, nothing more.';
  return 'Too cold: the payoff will feel flat. Build it more first.';
}

/** Most rating points lost when the same match runs again a week later. */
export const REPEAT_PENALTY = 3;

/**
 * How much a rematch is held against a match, 0-1: full a week later, fading
 * to nothing at three weeks; halved when a feud or a title gives it a reason.
 */
export function repeatWeight(daysSince: number | undefined, hasStory: boolean): number {
  if (daysSince === undefined || daysSince >= 21) return 0;
  const w = Math.min(1, (21 - daysSince) / 14);
  return w * (hasStory ? 0.5 : 1);
}

export const CLASSIC_CHANCE = 0.2;
export const CLASSIC_BONUS = 7;

/** Kept for older callers: label + crowd share per style. */
export const MATCH_STYLES = STYLE_PROFILES;

/** The match-rating style a promotion uses. */
export function matchStyleOf(world: { promotions: Record<string, { matchStyle?: MatchStyle }>; settings?: { matchStyle: MatchStyle } }, promotionId: string): MatchStyle {
  return world.promotions[promotionId]?.matchStyle ?? world.settings?.matchStyle ?? 'workrate';
}

/** Atmosphere bonus by event size and card position. */
export function atmosphereFor(kind: 'weekly_tv' | 'special' | 'house_show', flagship: boolean | undefined, isMain: boolean): number {
  if (flagship) return isMain ? 15 : 5;
  if (kind === 'special') return isMain ? 8 : 3;
  return 0;
}

export interface MatchRating {
  rating: number;
  breakdown: {
    performance: number;
    crowd: number;
    styleFit: number;
    chemistry: number;
    styleClash: number;
    finish: number;
    noise: number;
    classic: number;
    heat: number;
    raw: number;
    cap: number;
  };
  notes: string[];
}

/** Extra weight a match type puts on specific skills (blended with in-ring). */
const TYPE_SKILL: Partial<Record<MatchType, { weight: number; skill: (w: Wrestler) => number; riskBonus: number }>> = {
  singles: { weight: 0, skill: () => 0, riskBonus: 0 },
  tag: { weight: 0.1, skill: (w) => (w.attrs.psychology + w.attrs.selling) / 2, riskBonus: 0 },
  triple_threat: { weight: 0.1, skill: (w) => (w.attrs.agility + w.attrs.aerial) / 2, riskBonus: 1 },
  fatal_four_way: { weight: 0.15, skill: (w) => (w.attrs.agility + w.attrs.aerial) / 2, riskBonus: 1 },
  no_dq: { weight: 0.25, skill: (w) => (w.attrs.brawling + w.attrs.toughness) / 2, riskBonus: 2 },
  ladder: { weight: 0.3, skill: (w) => (w.attrs.aerial + w.attrs.toughness + w.attrs.agility) / 3, riskBonus: 4 },
  cage: { weight: 0.2, skill: (w) => (w.attrs.brawling + w.attrs.psychology) / 2, riskBonus: 3 },
  submission: { weight: 0.3, skill: (w) => (w.attrs.technical + w.attrs.selling) / 2, riskBonus: 0 },
  battle_royal: { weight: 0.1, skill: (w) => (w.attrs.charisma + w.attrs.brawling) / 2, riskBonus: -3 },
  six_man: { weight: 0.15, skill: (w) => (w.attrs.agility + w.attrs.selling + w.attrs.psychology) / 3, riskBonus: 1 },
  triple_threat_tag: { weight: 0.15, skill: (w) => (w.attrs.agility + w.attrs.psychology) / 2, riskBonus: 1 },
  fatal_four_way_tag: { weight: 0.15, skill: (w) => (w.attrs.agility + w.attrs.aerial) / 2, riskBonus: 1 },
  street_fight: { weight: 0.25, skill: (w) => (w.attrs.brawling + w.attrs.toughness + w.attrs.charisma) / 3, riskBonus: 2 },
  tables: { weight: 0.2, skill: (w) => (w.attrs.brawling + w.attrs.strength + w.attrs.toughness) / 3, riskBonus: 3 },
  last_man_standing: { weight: 0.3, skill: (w) => (w.attrs.toughness + w.attrs.selling + w.attrs.psychology) / 3, riskBonus: 3 },
  falls_count_anywhere: { weight: 0.25, skill: (w) => (w.attrs.brawling + w.attrs.charisma) / 2, riskBonus: 2 },
  i_quit: { weight: 0.3, skill: (w) => (w.attrs.selling + w.attrs.psychology + w.attrs.charisma) / 3, riskBonus: 2 },
  iron_man: { weight: 0.35, skill: (w) => (w.attrs.stamina + w.attrs.psychology + w.attrs.technical) / 3, riskBonus: 0 },
  tlc: { weight: 0.35, skill: (w) => (w.attrs.aerial + w.attrs.toughness + w.attrs.agility) / 3, riskBonus: 5 },
};

/** Style clash bonus, symmetric. Classic pairings (big vs small, flyer vs flyer) work. */
const STYLE_CLASH: Partial<Record<`${Style}|${Style}`, number>> = {
  'highflyer|powerhouse': 4,
  'highflyer|highflyer': 3,
  'technician|technician': 3,
  'brawler|brawler': 2,
  'hardcore|hardcore': 2,
  'brawler|hardcore': 2,
  'technician|highflyer': 1,
  'technician|brawler': 1,
  'entertainer|technician': -2,
  'entertainer|highflyer': -1,
  'powerhouse|powerhouse': -2,
  'hardcore|technician': -2,
};

/** Matches each crowd judges new rules by: a hardcore crowd treats barbed wire like a street fight. */
const VIBE_EXEMPLAR: Record<string, MatchType | undefined> = { hardcore: 'street_fight', brawl: 'last_man_standing', spectacle: 'ladder', technical: 'submission', gimmick: 'battle_royal', normal: undefined };
const FORMAT_EXEMPLAR: Partial<Record<MatchFormat, MatchType>> = { tag: 'tag', trios: 'six_man', eight_man: 'six_man', ten_man: 'six_man', triple_threat: 'triple_threat', four_way: 'fatal_four_way', five_way: 'fatal_four_way', six_way: 'fatal_four_way', three_way_tag: 'triple_threat_tag', four_way_tag: 'fatal_four_way_tag', battle_royal: 'battle_royal' };

function typeFit(prefs: Partial<Record<MatchType, number>>, k: MatchType, format?: MatchFormat): number {
  const r = RULES[k];
  const own = prefs[k] ?? (r ? prefs[VIBE_EXEMPLAR[r.vibe] as MatchType] ?? 0 : 0) * (prefs[k] === undefined && r ? 0.8 : 1);
  const shape = format && FORMATS[format] && FORMAT_EXEMPLAR[format] && FORMAT_EXEMPLAR[format] !== k ? (prefs[FORMAT_EXEMPLAR[format]!] ?? 0) * 0.5 : 0;
  return own + shape;
}

/** Skill profile for rules only described in the catalogue. */
function ruleSkill(k: MatchType): { weight: number; skill: (w: Wrestler) => number; riskBonus: number } {
  const r = RULES[k] ?? RULES.standard;
  return { weight: r.weight, riskBonus: r.riskBonus, skill: (w) => (r.skill.length ? r.skill.reduce((a, s) => a + w.attrs[s], 0) / r.skill.length : 0) };
}

export function styleClash(a: Style, b: Style): number {
  return STYLE_CLASH[`${a}|${b}`] ?? STYLE_CLASH[`${b}|${a}`] ?? 0;
}

const FINISH_MOD: Record<Finish, number> = {
  clean: 0,
  squash: 0,
  cheating: -1.5,
  interference: -3,
  dq: -6,
  countout: -6,
  no_contest: -8,
  draw: -2,
};

/** Ceiling by match length: 3 min → 53, 10 → 86, 15 → 96, 20 → 100, 30 → 104. */
/** The top of the scale ratings bend toward, and how early they start bending. */
export const TOP = 104;
export const TOP_KNEE = 12;

export function durationCap(minutes: number): number {
  return 25 + 80 * (1 - Math.exp(-minutes / 7));
}

/**
 * Soft ceiling: ratings well under the cap are untouched; near it they bend and
 * approach it asymptotically, so great matches spread over 4½-4¾★ instead of
 * piling up at the cap.
 */
export function softCap(raw: number, cap: number, knee = 8): number {
  if (raw <= cap - knee) return raw;
  return cap - knee * Math.exp(-(raw - (cap - knee)) / knee);
}

/** Minutes a worker can go before the match drags (stamina-driven). */
export function goodLength(w: Wrestler): number {
  return 6 + w.attrs.stamina * 0.25;
}

/** Hidden pair chemistry in -10..10, deterministic per pair. */
export function defaultChemistry(a: Wrestler, b: Wrestler, seed = ''): number {
  const key = [a.id, b.id].sort().join('|') + seed;
  const h = hashString(key);
  // Sum of two uniforms → triangular distribution centred on 0: most pairs are neutral.
  const u1 = (h & 0xffff) / 0xffff;
  const u2 = ((h >>> 16) & 0xffff) / 0xffff;
  return round1((u1 + u2 - 1) * 10);
}

function alignmentDynamic(sides: Wrestler[][]): number {
  const sideAlign = sides.map((s) => s[0]?.alignment ?? 'face') as Alignment[];
  const hasFace = sideAlign.includes('face');
  const hasHeel = sideAlign.includes('heel');
  if (hasFace && hasHeel) return 75;
  if (sideAlign.includes('tweener')) return 62;
  return 50;
}

export function rateMatch(input: MatchInput, rng: Rng): MatchRating {
  const { sides, matchType, minutes, finish } = input;
  const all = sides.flat();
  const notes: string[] = [];
  const type = TYPE_SKILL[matchType] ?? ruleSkill(matchType);
  const prof = STYLE_PROFILES[input.style ?? 'workrate'];
  const styleId = input.style ?? 'workrate';

  // --- Performance -------------------------------------------------------
  const perf = all.map((w) => {
    const base = inRingRating(w.attrs) * (1 - type.weight) + type.skill(w) * type.weight + prof.focusWeight * styleFit(w.attrs, styleId);
    return base * (0.7 + 0.3 * (w.condition / 100)) + moraleEffect(w.morale);
  });
  const sulking = all.filter((w) => moraleEffect(w.morale) <= -2);
  if (sulking.length) notes.push(`${sulking.map((w) => w.name).join(' and ')} didn't look motivated.`);
  const avg = mean(perf);
  const best = Math.max(...perf);
  const worst = Math.min(...perf);
  // The best worker carries the others part of the way.
  let performance = avg + 0.3 * (best - avg);
  // ...but a very weak link drags everyone down (botches, can't keep pace).
  if (worst < 45) {
    performance -= (45 - worst) * 0.6;
    notes.push('One participant struggled to keep up.');
  }
  // Ring psychology matters more the longer the match goes.
  const bestPsych = Math.max(...all.map((w) => w.attrs.psychology));
  performance += (bestPsych - 60) * 0.12 * prof.psychology * Math.min(1, minutes / 15);
  // Going longer than the workers can handle.
  const avgGood = mean(all.map(goodLength));
  if (minutes > avgGood) {
    const over = minutes - avgGood;
    performance -= over * 1.2;
    notes.push(`The match went ${Math.round(over)} min longer than the workers could carry.`);
  }
  performance += type.riskBonus;
  // Big-match feel: workers rise to the occasion on the biggest stages.
  performance += (input.atmosphere ?? 0) * 0.45;

  // --- Crowd ------------------------------------------------------------
  const pops = all.map((w) => popularityIn(w, input.region)).sort((a, b) => b - a);
  // The two biggest names drive interest.
  const popTerm = pops.length > 1 ? 0.65 * pops[0] + 0.35 * pops[1] : pops[0];
  const star = Math.max(...all.map((w) => starPowerRating(w.attrs)));
  const heat = input.feudHeat ?? 25;
  const title = input.titlePrestige ?? 0;
  const mix = prof.crowdMix;
  // Something on the line: the crowd leans in, more with a hot feud behind it.
  const stake = input.stakes ? STAKES[input.stakes].interest * (0.7 + heat / 120) : 0;
  if (stake >= 6) notes.push('With so much on the line, the crowd hung on every near fall.');
  const crowd = clamp(
    mix.pop * popTerm + mix.star * star + mix.heat * heat + mix.align * alignmentDynamic(sides) + mix.title * title + (input.atmosphere ?? 0) + stake,
  );

  // --- What this crowd came to see --------------------------------------
  let fit = mean(all.map((w) => prof.wrestlerStyles[w.style] ?? 0)) + typeFit(prof.matchTypes, matchType, input.format);
  if (prof.longMatch && minutes > 20) fit += Math.min(3, (minutes - 20) * prof.longMatch * 2);
  fit = round1(fit);
  if (fit >= 2.5) notes.push(`Right up this ${prof.short.toLowerCase()} crowd's alley.`);
  if (fit <= -2.5) notes.push(`Not what this ${prof.short.toLowerCase()} crowd came to see.`);

  // --- Chemistry (opponents only) ---------------------------------------
  const chemFn = input.chemistry ?? ((a: Wrestler, b: Wrestler) => defaultChemistry(a, b, input.seed));
  const chems: number[] = [];
  for (let i = 0; i < sides.length; i++)
    for (let j = i + 1; j < sides.length; j++)
      for (const a of sides[i]) for (const b of sides[j]) chems.push(chemFn(a, b));
  const chemistry = mean(chems) * 0.8;
  if (chemistry >= 4) notes.push('Great chemistry between the opponents.');
  if (chemistry <= -4) notes.push('They never clicked; poor chemistry.');

  // --- Style clash (between lead wrestlers of first two sides) ----------
  const clash = sides.length >= 2 ? styleClash(sides[0][0].style, sides[1][0].style) : 0;

  // --- Finish -----------------------------------------------------------
  const repeat = input.repeat === true ? 1 : input.repeat || 0;
  const finishMod = round1(FINISH_MOD[finish] * prof.finishScale + (prof.finishes?.[finish] ?? 0) - REPEAT_PENALTY * repeat);
  if (repeat >= 0.35) notes.push('The crowd has seen this match too recently: nothing new, so they barely cared.');
  if (finishMod <= -6) notes.push('The crowd hated the non-finish.');

  // --- Noise: inconsistent workers are less predictable ------------------
  const consistency = mean(all.map((w) => w.hidden.consistency));
  const sd = 1.5 + (100 - consistency) / 20;
  const noise = rng.normal(0, sd);

  // Instant classic: elite workers + hot feud + big stage + time = a chance at something special.
  let classic = 0;
  const rings = all.map((w) => inRingRating(w.attrs));
  const eligible = (input.atmosphere ?? 0) >= 8 && mean(rings) >= 72 && Math.min(...rings) >= 60 && heat >= 40 && minutes >= 20;
  if (eligible && rng.chance(CLASSIC_CHANCE)) {
    classic = CLASSIC_BONUS;
    notes.push('An instant classic. The crowd will talk about this one for years.');
  }

  const cw = input.crowdWeight ?? prof.crowdWeight;
  const teamwork = input.teamwork ?? 0;
  if (teamwork >= 3) notes.push('The teams worked like they had done it a hundred times.');
  else if (teamwork <= -1) notes.push('Thrown-together teams never quite got in sync.');
  // A blowoff pays off the feud's heat, and it needs a clear winner.
  let blowoff = 0;
  if (input.blowoff) {
    blowoff = blowoffBonus(heat, input.blowoff.special);
    if (finish !== 'clean' && finish !== 'squash') { blowoff -= 4; notes.push('A blowoff needs a clear finish. This one left fans cold.'); }
    if (blowoff >= 5) notes.push('The blowoff delivered. Years of fans will remember this one.');
    else if (blowoff < 0) notes.push('The feud was not hot enough. The blowoff fell flat.');
  }
  const aim = aimEffect(input.aim, all, styleId, minutes, heat);
  if (aim.note) notes.push(aim.note);
  const raw = (1 - cw) * performance + cw * crowd + chemistry + teamwork + clash + fit + prof.offset + finishMod + noise + classic + blowoff + aim.value;
  const cap = durationCap(minutes);
  if (raw > cap) notes.push('Not enough time to build to something special.');
  // Two ceilings: time (a short match can't be great) and the top of the scale, which bends
  // so the very best matches spread over 4¾-5★ and a perfect 100 stays out of reach.
  const rating = clamp(softCap(softCap(raw, cap), TOP, TOP_KNEE));

  return {
    rating: round1(rating),
    breakdown: {
      performance: round1(performance),
      crowd: round1(crowd),
      styleFit: fit,
      chemistry: round1(chemistry),
      styleClash: clash,
      finish: finishMod,
      noise: round1(noise),
      classic,
      ...(input.blowoff ? { blowoff: round1(blowoff) } : {}),
      ...(input.aim && input.aim !== 'balanced' ? { aim: aim.value } : {}),
      heat,
      raw: round1(raw),
      cap: round1(cap),
    },
    notes,
  };
}

/** How much a crowd of this style likes these rules in this format (about -4 to +4). */
export function matchTypeFit(style: MatchStyle, matchType: MatchType, format?: MatchFormat): number {
  return round1(typeFit(STYLE_PROFILES[style].matchTypes, matchType, format));
}
