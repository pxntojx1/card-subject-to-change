// The product: what a company's crowd comes to see.
//
// Match style (ratings/styles.ts) says how a crowd judges a match. Taste says what they
// want from the whole show: how much talking and story, how much violence, how much
// comedy, how much they care about the women's division. Every company starts with a
// taste that fits its style; each region adds its own flavour (touring shows feel it
// more); and over time the crowd comes to want what you keep giving them.

import { eventsOf } from './eventindex';
import { activePromotions } from './deals';
import { ruleInfo } from './matchrules';
import type { MatchSegment, MatchStyle, Promotion, RegionId, ScheduledEvent, Segment, World, Wrestler } from './types';
import { clamp, round1 } from './util';

export interface CrowdTaste {
  /** Talking, angles and storylines (0 = just wrestle, 100 = soap opera). */
  story: number;
  /** Weapons, blood and hardcore matches. */
  violence: number;
  /** Comedy and showmen. */
  comedy: number;
  /** Interest in the women's division. */
  women: number;
}

export type TasteKey = keyof CrowdTaste;
export const TASTE_KEYS: TasteKey[] = ['story', 'violence', 'comedy', 'women'];
export const TASTE_LABELS: Record<TasteKey, { label: string; low: string; high: string }> = {
  story: { label: 'Story and talking', low: 'Just wrestle', high: 'Story first' },
  violence: { label: 'Violence', low: 'Family friendly', high: 'Blood and weapons' },
  comedy: { label: 'Comedy', low: 'Serious', high: 'Laughs welcome' },
  women: { label: "Women's wrestling", low: 'Little interest', high: 'Big draw' },
};

const BY_STYLE: Record<MatchStyle, Omit<CrowdTaste, 'women'>> = {
  workrate: { story: 30, violence: 30, comedy: 25 },
  strong_style: { story: 20, violence: 45, comedy: 10 },
  lucha: { story: 35, violence: 30, comedy: 45 },
  entertainment: { story: 70, violence: 25, comedy: 45 },
  comedy: { story: 55, violence: 15, comedy: 85 },
  hardcore: { story: 35, violence: 85, comedy: 25 },
  technical: { story: 20, violence: 20, comedy: 15 },
  old_school: { story: 50, violence: 35, comedy: 20 },
  spotfest: { story: 20, violence: 40, comedy: 30 },
};

/** How each region's fans lean, on top of the company's own crowd. */
export const REGION_TASTE: Record<RegionId, Partial<CrowdTaste>> = {
  usa: { story: 12, violence: 3 },
  canada: { story: 6 },
  mexico: { comedy: 12, story: 5, violence: -4 },
  latam: { comedy: 8, story: 4 },
  uk: { comedy: 10, story: -4 },
  europe: { story: -8, comedy: 2 },
  japan: { story: -15, violence: 8, comedy: -8, women: 6 },
  oceania: { violence: 3 },
};

export function defaultTaste(p: Promotion): CrowdTaste {
  const base = BY_STYLE[p.matchStyle ?? 'workrate'] ?? BY_STYLE.workrate;
  const r = REGION_TASTE[p.homeRegion] ?? {};
  return {
    story: clamp(base.story + (r.story ?? 0) / 2),
    violence: clamp(base.violence + (r.violence ?? 0) / 2),
    comedy: clamp(base.comedy + (r.comedy ?? 0) / 2),
    women: p.womenOnly ? 85 : clamp(45 + (r.women ?? 0)),
  };
}

export function ensureTaste(world: World) {
  for (const p of Object.values(world.promotions)) p.taste ??= defaultTaste(p);
}

export const tasteOf = (world: World, pid: string): CrowdTaste => world.promotions[pid].taste ?? defaultTaste(world.promotions[pid]);

/** The crowd in the building: the company's fans, coloured by where the show is. */
export function tasteAt(world: World, ev: Pick<ScheduledEvent, 'promotionId' | 'region'>): CrowdTaste {
  const p = world.promotions[ev.promotionId];
  const t = tasteOf(world, p.id);
  const r = REGION_TASTE[ev.region] ?? {};
  // At home the local flavour is already part of the crowd; on tour it hits full force.
  const k = ev.region === p.homeRegion ? 0 : 0.8;
  const out = { ...t };
  for (const key of TASTE_KEYS) out[key] = clamp(t[key] + (r[key] ?? 0) * k);
  return out;
}

// ------------------------------------------------------------------ segment effects

const isEntertainer = (w: Wrestler) => w.style === 'entertainer' || w.gimmick?.kind === 'comedy' || w.gimmick?.kind === 'showoff';
export const isViolent = (m: MatchSegment) => Boolean(ruleInfo(m).hardcore) || m.aim === 'hardcore';
export const isWomens = (world: World, m: MatchSegment) => m.sides.flat().every((id) => world.wrestlers[id]?.gender === 'female');

/** Rating points the crowd's taste adds to (or takes from) a segment, with a reason. */
export function tasteBonus(world: World, ev: ScheduledEvent, seg: Segment, taste = tasteAt(world, ev)): { bonus: number; why?: string } {
  const p = world.promotions[ev.promotionId];
  if (seg.kind !== 'match') {
    let b = (taste.story - 50) / 10;
    const ps = seg.participants.map((id) => world.wrestlers[id]).filter(Boolean);
    if (ps.some(isEntertainer)) b += (taste.comedy - 50) / 15;
    const bonus = round1(b);
    return { bonus, why: bonus >= 1.5 ? 'This crowd loves its storylines.' : bonus <= -1.5 ? 'This crowd came to see wrestling, not talking.' : undefined };
  }
  let b = 0;
  let why: string | undefined;
  if (isViolent(seg)) {
    const v = (taste.violence - 50) / 10;
    b += v;
    if (v >= 1.5) why = 'The crowd wanted blood, and got it.';
    else if (v <= -1.5) why = 'Too violent for this crowd.';
  }
  if (!p.womenOnly && isWomens(world, seg)) b += (taste.women - 50) / 15;
  const ps = seg.sides.flat().map((id) => world.wrestlers[id]).filter(Boolean);
  if (ps.some(isEntertainer)) b += (taste.comedy - 50) / 20;
  return { bonus: round1(b), why };
}

/** Share of a show's segment time this crowd wants spent talking. A special is where the talking pays off, so less of it. */
export const wantedTalkShare = (t: CrowdTaste, special = false) => (0.05 + (t.story / 100) * 0.24) * (special ? 0.4 : 1);

/** Does the show's mix of wrestling and talking suit the crowd? */
export function mixVerdict(taste: CrowdTaste, card: { kind: string; minutes: number }[], special = false): { bonus: number; note?: string; share: number; wanted: number } {
  const total = card.reduce((s, x) => s + x.minutes, 0);
  const talk = card.filter((x) => x.kind !== 'match').reduce((s, x) => s + x.minutes, 0);
  const share = total ? talk / total : 0;
  const wanted = wantedTalkShare(taste, special);
  const gap = share - wanted;
  if (Math.abs(gap) <= 0.07) return { bonus: 1, note: 'The mix of wrestling and talking was just what this crowd likes.', share, wanted };
  const penalty = round1(Math.min(5, (Math.abs(gap) - 0.07) * 30));
  return { bonus: -penalty, note: gap > 0 ? 'The crowd wanted more wrestling.' : 'The crowd wanted more story and talking.', share, wanted };
}

// ------------------------------------------------------------------ drift

/** What a company's recent shows have actually been, on the same 0-100 scales. */
export function recentProduct(world: World, pid: string, days = 56): CrowdTaste | undefined {
  const evs = eventsOf(world, pid).filter((e) => e.result && e.card && world.day - e.day <= days && e.kind !== 'house_show');
  if (evs.length < 2) return undefined;
  const segs = evs.flatMap((e) => e.card!.filter((s) => !(s.kind === 'match' && s.dark)));
  const matches = segs.filter((s): s is MatchSegment => s.kind === 'match');
  const mins = segs.reduce((t, s) => t + s.minutes, 0) || 1;
  // Specials are nearly all wrestling whoever runs them, so the talking is judged on the regular shows.
  const weekly = evs.filter((e) => e.kind !== 'special').flatMap((e) => e.card!);
  const tvMins = weekly.reduce((t, s) => t + s.minutes, 0);
  const talkShare = (tvMins ? weekly : segs).filter((s) => s.kind !== 'match').reduce((t, s) => t + s.minutes, 0) / (tvMins || mins);
  const people = segs.flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants)).map((id) => world.wrestlers[id]).filter(Boolean);
  return {
    story: clamp(((talkShare - 0.05) / 0.24) * 100),
    violence: clamp((matches.filter(isViolent).length / Math.max(1, matches.length)) * 250),
    comedy: clamp((people.filter(isEntertainer).length / Math.max(1, people.length)) * 300),
    women: world.promotions[pid].womenOnly ? 85 : clamp((matches.filter((m) => isWomens(world, m)).length / Math.max(1, matches.length)) * 150),
  };
}

/** Weekly: every crowd moves a little toward what it has been watching. */
export function weeklyTaste(world: World) {
  ensureTaste(world);
  for (const p of activePromotions(world)) {
    const seen = recentProduct(world, p.id);
    if (!seen || !p.taste) continue;
    // Fans come round to what they're shown, but a company's roots pull them back a little.
    const roots = defaultTaste(p);
    for (const k of TASTE_KEYS) p.taste[k] = round1(clamp(p.taste[k] + (seen[k] - p.taste[k]) * 0.008 + (roots[k] - p.taste[k]) * 0.004));
  }
}

/** A word for a taste value. */
export function tasteWord(v: number): string {
  return v >= 75 ? 'Loves it' : v >= 58 ? 'Likes it' : v >= 42 ? 'Neutral' : v >= 25 ? 'Not keen' : 'Dislikes it';
}
