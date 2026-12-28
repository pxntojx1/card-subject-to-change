import type { TalkSegment, TalkStyle, Wrestler } from './types';

/**
 * One-word names for talking segments. How they work (rating, heat, consequences) comes from
 * their three beats, see beats.ts; the style is what the rest of the game calls the result.
 */
export interface TalkStyleInfo {
  label: string;
  /** Talking, or something that happens. Fans talk about them differently. */
  kind: 'promo' | 'angle';
}

export const TALK_STYLES: Record<TalkStyle, TalkStyleInfo> = {
  promo: { label: 'Promo', kind: 'promo' },
  interview: { label: 'Backstage promo', kind: 'promo' },
  faceoff: { label: 'Face-off', kind: 'promo' },
  challenge: { label: 'Challenge', kind: 'promo' },
  celebration: { label: 'Title promo', kind: 'promo' },
  angle: { label: 'Backstage scene', kind: 'angle' },
  attack: { label: 'Attack', kind: 'angle' },
  signing: { label: 'Contract signing', kind: 'angle' },
  debut: { label: 'Debut or return', kind: 'angle' },
  video: { label: 'Video package', kind: 'promo' },
  open_challenge: { label: 'Open challenge', kind: 'promo' },
  brawl: { label: 'Pull-apart brawl', kind: 'angle' },
  save: { label: 'The save', kind: 'angle' },
  betrayal: { label: 'Betrayal', kind: 'angle' },
};

/** Days away that make an appearance a surprise. */
export const SURPRISE_DAYS = 60;

export const styleOf = (seg: Pick<TalkSegment, 'kind' | 'style'>): TalkStyle => seg.style ?? seg.kind;

export function isSurprise(w: Wrestler, day: number) {
  return w.lastAppearanceDay === undefined || day - w.lastAppearanceDay >= SURPRISE_DAYS;
}

/** Below this rating a segment or match flops and the feud cools. */
export const FLOP = 35;

/**
 * How much a segment moves its feud's heat. A good one builds it (more for the heated ones),
 * a flop cools it off: the crowd stops caring.
 */
export function talkHeatDelta(mult: number, rating: number): number {
  const d = rating >= FLOP ? (2 + (rating - FLOP) / 7) * mult : ((rating - FLOP) / 4) * Math.max(1, mult * 0.75);
  return Math.round(d * 10) / 10;
}

/** Feud heat a match adds: good ones more, screwy finishes demand a rematch, bad ones cool it, a stale rematch does nothing. */
export function matchHeatDelta(rating: number, decisive: boolean, stale: boolean): number {
  if (stale) return Math.min(0, (rating - FLOP) / 4);
  const d = rating >= FLOP ? 4 + Math.max(0, rating - 50) / 8 + (decisive ? 0 : 4) : (rating - FLOP) / 4;
  return Math.round(d * 10) / 10;
}
