import { inRingRating } from './wrestler';
import type { Attributes, MatchAim, MatchStyle, Wrestler } from '../types';
import { clamp, mean, round1 } from '../util';

/**
 * MATCH AIM
 * =========
 * What the booker tells the workers to go out and do. An aim rewards the workers who are
 * good at it (and exposes the ones who aren't), suits some crowds more than others, and
 * changes how much the match takes out of them.
 */
export interface AimProfile {
  label: string;
  blurb: string;
  /** Attributes the aim leans on. */
  attrs: (keyof Attributes)[];
  /** How each crowd style takes it, in rating points. */
  crowd: Partial<Record<MatchStyle, number>>;
  /** Wear and injury risk multiplier. */
  risk: number;
  /** Fewer minutes than this and the aim can't be pulled off. */
  minMinutes?: number;
}

export const MATCH_AIMS: Record<MatchAim, AimProfile> = {
  balanced: {
    label: 'Balanced', blurb: 'A bit of everything. No risk, no special reward.',
    attrs: [], crowd: {}, risk: 1,
  },
  storytelling: {
    label: 'Storytelling', blurb: 'Selling, psychology and a clear story. A hot feud pays off more.',
    attrs: ['psychology', 'selling', 'charisma'],
    crowd: { workrate: 1.5, technical: 1, old_school: 1.5, entertainment: 1, spotfest: -1.5 },
    risk: 0.9,
  },
  hardcore: {
    label: 'Hardcore', blurb: 'Weapons, brawling all over the building. Tough workers shine; it hurts.',
    attrs: ['brawling', 'toughness', 'strength'],
    crowd: { hardcore: 3, strong_style: 1, comedy: -2, technical: -2, entertainment: -0.5 },
    risk: 1.8,
  },
  slow_burn: {
    label: 'Slow burn', blurb: 'A long build to a big finish. Needs time and conditioning.',
    attrs: ['psychology', 'stamina', 'technical'],
    crowd: { workrate: 1.5, strong_style: 1.5, technical: 1, spotfest: -2, entertainment: -1 },
    risk: 1, minMinutes: 18,
  },
  high_spots: {
    label: 'High spots', blurb: 'Big dives and crazy moves. Flyers shine; the crowd pops, bodies pay.',
    attrs: ['aerial', 'agility', 'selling'],
    crowd: { spotfest: 3, lucha: 2, old_school: -2, strong_style: -0.5 },
    risk: 1.6,
  },
};

export const AIM_ORDER: MatchAim[] = ['balanced', 'storytelling', 'hardcore', 'slow_burn', 'high_spots'];

/** How well these workers can pull the aim off, before the crowd: -5..+4. */
export function aimSkill(aim: MatchAim, workers: Wrestler[]): number {
  const a = MATCH_AIMS[aim];
  if (!a.attrs.length || !workers.length) return 0;
  const diff = mean(workers.map((w) => mean(a.attrs.map((k) => w.attrs[k])) - inRingRating(w.attrs)));
  return clamp(diff * 0.25, -5, 4);
}

/** Everything the aim adds to a match rating, with a note when it matters. */
export function aimEffect(aim: MatchAim | undefined, workers: Wrestler[], style: MatchStyle, minutes: number, heat: number): { value: number; note?: string } {
  if (!aim || aim === 'balanced') return { value: 0 };
  const a = MATCH_AIMS[aim];
  let v = aimSkill(aim, workers) + (a.crowd[style] ?? 0);
  if (aim === 'storytelling') v += Math.max(0, heat - 40) / 30;
  if (aim === 'high_spots') v += 1;
  if (a.minMinutes && minutes < a.minMinutes) v -= (a.minMinutes - minutes) * 0.6;
  else if (aim === 'slow_burn') v += Math.min(2, Math.max(0, minutes - 22) * 0.25);
  v = round1(v);
  const note = a.minMinutes && minutes < a.minMinutes ? `No time for a ${a.label.toLowerCase()}: it never got going.`
    : v >= 3 ? `The ${a.label.toLowerCase()} approach played to their strengths.`
      : v <= -3 ? `The ${a.label.toLowerCase()} approach didn't suit them.` : undefined;
  return { value: v, note };
}

/** The aim that gets the most out of these workers for this crowd. */
export function bestAim(workers: Wrestler[], style: MatchStyle, minutes: number, heat: number): MatchAim {
  return AIM_ORDER.reduce((best, a) => (aimEffect(a, workers, style, minutes, heat).value > aimEffect(best, workers, style, minutes, heat).value ? a : best), 'balanced' as MatchAim);
}
