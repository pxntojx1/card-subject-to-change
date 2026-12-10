import type { Attributes, Finish, MatchStyle, MatchType, Style } from '../types';

/**
 * MATCH STYLES
 * ============
 * Each promotion's crowd judges a match by its own taste. A style changes:
 *   - crowdWeight: share of the rating that comes from the crowd (rest = performance)
 *   - focus: attributes this crowd values. A worker gains when they are better at
 *     these than at wrestling in general, and loses when they are worse, so the
 *     average match lands in the same place under every style.
 *   - psychology: how much slow-built ring psychology is rewarded
 *   - crowdMix: what makes the crowd care (popularity, aura, feud heat, face/heel, title)
 *   - wrestlerStyles / matchTypes: bonuses for the kind of worker and match they love
 *   - finishScale: how much a non-finish hurts (comedy crowds barely mind)
 */
export interface StyleProfile {
  label: string;
  short: string;
  blurb: string;
  crowdWeight: number;
  focus: Partial<Record<keyof Attributes, number>>;
  focusWeight: number;
  psychology: number;
  crowdMix: { pop: number; star: number; heat: number; align: number; title: number };
  wrestlerStyles: Partial<Record<Style, number>>;
  matchTypes: Partial<Record<MatchType, number>>;
  finishScale: number;
  /** Bonus for long matches (20+ min) per minute over 20, capped at 3. */
  longMatch?: number;
  /** Extra penalty for these finishes on top of the base one. */
  finishes?: Partial<Record<Finish, number>>;
  /** Calibration: keeps an average match at the same rating under every style. */
  offset: number;
}

const MIX = { pop: 0.45, star: 0.15, heat: 0.2, align: 0.1, title: 0.1 };

export const STYLE_PROFILES: Record<MatchStyle, StyleProfile> = {
  workrate: {
    offset: 0,
    label: 'Workrate',
    short: 'Workrate',
    blurb: 'Match quality first: psychology, selling and conditioning. 70% wrestling, 30% crowd.',
    crowdWeight: 0.3,
    focus: { psychology: 0.35, selling: 0.2, technical: 0.2, stamina: 0.25 },
    focusWeight: 0.1,
    psychology: 1,
    crowdMix: MIX,
    wrestlerStyles: {},
    matchTypes: { battle_royal: -2 },
    finishScale: 1,
    longMatch: 0.1,
  },
  strong_style: {
    offset: 1.5,
    label: 'Strong Style',
    short: 'Strong Style',
    blurb: 'Hard strikes, fighting spirit and long main events. Toughness and strength count; screwy finishes are hated.',
    crowdWeight: 0.3,
    focus: { strength: 0.25, toughness: 0.3, brawling: 0.2, technical: 0.1, stamina: 0.15 },
    focusWeight: 0.3,
    psychology: 1.1,
    crowdMix: { pop: 0.4, star: 0.1, heat: 0.2, align: 0.05, title: 0.25 },
    wrestlerStyles: { powerhouse: 2, brawler: 1.5, technician: 1, allrounder: 0.5, highflyer: -1, entertainer: -3 },
    matchTypes: { submission: 1, battle_royal: -3, ladder: -2 },
    finishScale: 1.4,
    longMatch: 0.15,
  },
  lucha: {
    offset: 0.3,
    label: 'Lucha Libre',
    short: 'Lucha',
    blurb: 'Speed, dives and técnicos against rudos. Aerial skill and agility shine; trios and multi-man matches are a treat.',
    crowdWeight: 0.35,
    focus: { aerial: 0.35, agility: 0.35, selling: 0.15, charisma: 0.15 },
    focusWeight: 0.3,
    psychology: 0.8,
    crowdMix: { pop: 0.4, star: 0.15, heat: 0.15, align: 0.2, title: 0.1 },
    wrestlerStyles: { highflyer: 3, allrounder: 0.5, powerhouse: -1, hardcore: -1 },
    matchTypes: { tag: 2, triple_threat: 2, fatal_four_way: 2, six_man: 4, triple_threat_tag: 2, submission: -2, iron_man: -2 },
    finishScale: 1,
  },
  entertainment: {
    offset: 1,
    label: 'Sports Entertainment',
    short: 'Entertainment',
    blurb: 'Stars, stories and big moments. Charisma and star power matter more; screwy finishes are forgiven. 60% wrestling, 40% crowd.',
    crowdWeight: 0.4,
    focus: { charisma: 0.35, starQuality: 0.25, mic: 0.15, psychology: 0.25 },
    focusWeight: 0.15,
    psychology: 1,
    crowdMix: { pop: 0.45, star: 0.25, heat: 0.15, align: 0.1, title: 0.05 },
    wrestlerStyles: { entertainer: 2, powerhouse: 1 },
    matchTypes: { cage: 1, ladder: 1, submission: -2 },
    finishScale: 0.6,
  },
  comedy: {
    offset: 2.5,
    label: 'Comedy',
    short: 'Comedy',
    blurb: 'Laughs over holds. Acting, charisma and timing carry a match; nobody minds a silly finish.',
    crowdWeight: 0.45,
    focus: { acting: 0.35, charisma: 0.3, selling: 0.2, agility: 0.15 },
    focusWeight: 0.35,
    psychology: 0.6,
    crowdMix: { pop: 0.4, star: 0.3, heat: 0.1, align: 0.1, title: 0.1 },
    wrestlerStyles: { entertainer: 3, highflyer: 0.5, technician: -1, hardcore: -1 },
    matchTypes: { battle_royal: 3, tag: 1, submission: -2, cage: -1 },
    finishScale: 0.3,
  },
  hardcore: {
    offset: 1.5,
    label: 'Hardcore',
    short: 'Hardcore',
    blurb: 'Weapons, blood and big bumps. Brawling and toughness rule; no-DQ, cage and ladder matches pop the crowd, a count-out gets the chairs thrown.',
    crowdWeight: 0.35,
    focus: { brawling: 0.35, toughness: 0.4, selling: 0.25 },
    focusWeight: 0.3,
    psychology: 0.8,
    crowdMix: { pop: 0.4, star: 0.1, heat: 0.3, align: 0.1, title: 0.1 },
    wrestlerStyles: { hardcore: 3, brawler: 2, powerhouse: 0.5, technician: -1, highflyer: -1, entertainer: -1 },
    matchTypes: { no_dq: 4, cage: 2, ladder: 2, street_fight: 4, tables: 3, falls_count_anywhere: 3, last_man_standing: 2, i_quit: 2, tlc: 3, singles: -1, submission: -3, iron_man: -2 },
    finishScale: 1,
    finishes: { dq: -4, countout: -4 },
  },
  technical: {
    offset: -2,
    label: 'Catch / Technical',
    short: 'Technical',
    blurb: 'Holds, counters and chain wrestling. Technique and psychology above everything; stunts and gimmick matches fall flat.',
    crowdWeight: 0.25,
    focus: { technical: 0.45, psychology: 0.3, selling: 0.1, stamina: 0.15 },
    focusWeight: 0.3,
    psychology: 1.4,
    crowdMix: { pop: 0.45, star: 0.1, heat: 0.2, align: 0.1, title: 0.15 },
    wrestlerStyles: { technician: 3, allrounder: 1, highflyer: -1, entertainer: -2, hardcore: -2 },
    matchTypes: { submission: 3, iron_man: 4, ladder: -2, no_dq: -2, battle_royal: -2, tables: -2, tlc: -3 },
    finishScale: 1.2,
    longMatch: 0.1,
  },
  old_school: {
    offset: 0.8,
    label: 'Old School / Territory',
    short: 'Old School',
    blurb: 'Good guys, bad guys and a feud worth paying for. Heat and selling sell tickets; flips don\'t.',
    crowdWeight: 0.4,
    focus: { psychology: 0.35, selling: 0.3, brawling: 0.2, mic: 0.15 },
    focusWeight: 0.25,
    psychology: 1.3,
    crowdMix: { pop: 0.35, star: 0.1, heat: 0.3, align: 0.15, title: 0.1 },
    wrestlerStyles: { brawler: 2, entertainer: 1, allrounder: 0.5, highflyer: -2 },
    matchTypes: { cage: 2, tag: 1, last_man_standing: 2, i_quit: 2, street_fight: 1, ladder: -2, fatal_four_way: -1, tlc: -2 },
    finishScale: 0.8,
  },
  spotfest: {
    offset: 3.5,
    label: 'Indie Spotfest',
    short: 'Spotfest',
    blurb: 'Big spots, flips and "this is awesome" chants. Athleticism over story; psychology barely matters.',
    crowdWeight: 0.35,
    focus: { aerial: 0.3, agility: 0.3, toughness: 0.2, safety: 0.2 },
    focusWeight: 0.3,
    psychology: 0.4,
    crowdMix: { pop: 0.45, star: 0.15, heat: 0.1, align: 0.05, title: 0.25 },
    wrestlerStyles: { highflyer: 2.5, hardcore: 1, allrounder: 0.5, powerhouse: -1, entertainer: -1 },
    matchTypes: { ladder: 3, tlc: 4, triple_threat: 2, fatal_four_way: 3, fatal_four_way_tag: 3, triple_threat_tag: 2, tables: 2, no_dq: 1, submission: -2, iron_man: -1 },
    finishScale: 1,
  },
};

export const MATCH_STYLE_IDS = Object.keys(STYLE_PROFILES) as MatchStyle[];

const ATTR_KEYS: (keyof Attributes)[] = [
  'technical', 'brawling', 'aerial', 'psychology', 'selling', 'safety', 'stamina',
  'strength', 'agility', 'toughness', 'charisma', 'mic', 'acting', 'starQuality',
];

/** How well a worker fits a style, relative to their own average: + means it plays to their strengths. */
export function styleFit(a: Attributes, style: MatchStyle): number {
  const p = STYLE_PROFILES[style];
  let focus = 0;
  let total = 0;
  for (const [k, w] of Object.entries(p.focus) as [keyof Attributes, number][]) {
    focus += a[k] * w;
    total += w;
  }
  const avg = ATTR_KEYS.reduce((s, k) => s + a[k], 0) / ATTR_KEYS.length;
  return focus / total - avg;
}
