import type { Attributes, TalkSegment, TalkStyle, World, Wrestler } from './types';
import { clamp } from './util';

/**
 * Non-wrestling segments. Each style rates a different mix of skills, has its
 * own ideal length, and leaves different marks on the show: some make feuds
 * hotter, some decide who has the upper hand, some book a match or hurt someone.
 */
export interface TalkStyleInfo {
  label: string;
  /** Talking segments lean on the mic, action segments on acting. */
  kind: 'promo' | 'angle';
  blurb: string;
  /** Two sides (who does it, and to whom). */
  twoSided?: { actors: string; targets: string };
  /** Ideal length in minutes. */
  ideal: [number, number];
  skill: (a: Attributes) => number;
  /** How much the crowd's interest counts against the performers' skill. */
  crowd: number;
  /** Multiplier on the heat a feud gets from this segment. */
  heat: number;
  /** What happens because of it, shown when booking. */
  effect: string;
}

const promoSkill = (a: Attributes) => 0.45 * a.mic + 0.35 * a.charisma + 0.2 * a.acting;

export const TALK_STYLES: Record<TalkStyle, TalkStyleInfo> = {
  promo: {
    label: 'Promo', kind: 'promo', blurb: 'Someone grabs the mic and talks to the crowd.', ideal: [3, 8],
    skill: promoSkill, crowd: 0.4, heat: 1, effect: 'Builds popularity and feud heat.',
  },
  interview: {
    label: 'Interview', kind: 'promo', blurb: 'A short backstage word. Cheap filler that keeps people on TV.', ideal: [2, 4],
    skill: (a) => 0.5 * a.mic + 0.3 * a.charisma + 0.2 * a.acting, crowd: 0.3, heat: 0.7, effect: 'Small, safe gains. Fills a gap.',
  },
  faceoff: {
    label: 'Face-off', kind: 'promo', blurb: 'Two rivals go nose to nose in the ring.', ideal: [4, 8],
    twoSided: { actors: 'One side', targets: 'The other side' },
    skill: promoSkill, crowd: 0.45, heat: 1.6, effect: 'Big feud heat. The better talker gets the upper hand. Starts a feud if there is none.',
  },
  challenge: {
    label: 'Challenge', kind: 'promo', blurb: 'Someone calls out a rival for a match.', ideal: [3, 6],
    twoSided: { actors: 'Challenger', targets: 'Called out' },
    skill: promoSkill, crowd: 0.4, heat: 1.2, effect: 'Books the match on your next show.',
  },
  celebration: {
    label: 'Celebration', kind: 'promo', blurb: 'A champion shows off the gold.', ideal: [3, 6],
    skill: (a) => 0.45 * a.charisma + 0.3 * a.mic + 0.25 * a.starQuality, crowd: 0.45, heat: 0.6,
    effect: 'Momentum for champions. Falls flat without a title.',
  },
  angle: {
    label: 'Angle', kind: 'angle', blurb: 'A scripted scene backstage or in the ring.', ideal: [3, 8],
    skill: (a) => 0.5 * a.acting + 0.3 * a.charisma + 0.2 * a.mic, crowd: 0.4, heat: 1.1, effect: 'Builds popularity and feud heat.',
  },
  attack: {
    label: 'Sneak attack', kind: 'angle', blurb: 'A jump from behind. Short and violent.', ideal: [1, 4],
    twoSided: { actors: 'Attackers', targets: 'Victims' },
    skill: (a) => 0.4 * a.acting + 0.4 * a.brawling + 0.2 * a.charisma, crowd: 0.45, heat: 2,
    effect: 'Huge feud heat, attackers get the upper hand. The victim can get hurt.',
  },
  signing: {
    label: 'Contract signing', kind: 'angle', blurb: 'Both sides sign for a big match. It rarely ends calmly.', ideal: [6, 10],
    twoSided: { actors: 'One side', targets: 'The other side' },
    skill: (a) => 0.4 * a.mic + 0.4 * a.acting + 0.2 * a.charisma, crowd: 0.45, heat: 1.8,
    effect: 'Books the match on your next special (or next show).',
  },
  debut: {
    label: 'Debut or return', kind: 'angle', blurb: 'A new face, or someone back after a long time away.', ideal: [2, 5],
    skill: (a) => 0.4 * a.charisma + 0.4 * a.starQuality + 0.2 * a.acting, crowd: 0.4, heat: 0.8,
    effect: 'A big pop and momentum for anyone not seen in 60 days.',
  },
};

export const TALK_GROUPS: [string, TalkStyle[]][] = [
  ['Talking', ['promo', 'interview', 'faceoff', 'challenge', 'celebration']],
  ['Action', ['angle', 'attack', 'signing', 'debut']],
];

/** Days away that make an appearance a surprise. */
export const SURPRISE_DAYS = 60;

export const styleOf = (seg: Pick<TalkSegment, 'kind' | 'style'>): TalkStyle => seg.style ?? seg.kind;

/** Who does it and to whom, for two-sided styles. */
export function talkSides(seg: TalkSegment): [string[], string[]] {
  const targets = (seg.targets ?? []).filter((id) => seg.participants.includes(id));
  return [seg.participants.filter((id) => !targets.includes(id)), targets];
}

/** Switch style, keeping everyone. */
export function restyleTalk(seg: TalkSegment, style: TalkStyle): TalkSegment {
  const info = TALK_STYLES[style];
  const minutes = Math.min(Math.max(seg.minutes, info.ideal[0]), info.ideal[1]);
  return { ...seg, style, kind: info.kind, targets: info.twoSided ? seg.targets ?? [] : undefined, minutes };
}

export function isSurprise(w: Wrestler, day: number) {
  return w.lastAppearanceDay === undefined || day - w.lastAppearanceDay >= SURPRISE_DAYS;
}

/** What the rating needs to know about the people in it, beyond their skills. */
export function talkContext(world: World, seg: TalkSegment, day: number) {
  const style = styleOf(seg);
  const ps = seg.participants.map((id) => world.wrestlers[id]).filter(Boolean);
  const [a, b] = talkSides(seg);
  const align = (ids: string[]) => new Set(ids.map((id) => world.wrestlers[id]?.alignment));
  const sa = align(a); const sb = align(b);
  return {
    style,
    champions: ps.filter((w) => Object.values(world.titles).some((t) => t.holderIds.includes(w.id))).length,
    surprises: style === 'debut' ? ps.filter((w) => isSurprise(w, day)).length : 0,
    contrast: (sa.has('face') && sb.has('heel')) || (sa.has('heel') && sb.has('face')),
    sidesReady: !TALK_STYLES[style].twoSided || (a.length > 0 && b.length > 0),
  };
}

export type TalkContext = ReturnType<typeof talkContext>;

/** Style bonus or penalty on the rating, with the reason. */
export function styleModifier(ctx: TalkContext): { bonus: number; note?: string } {
  switch (ctx.style) {
    case 'celebration':
      return ctx.champions ? { bonus: 4 } : { bonus: -10, note: 'Nobody in it holds a title. What was there to celebrate?' };
    case 'debut':
      return ctx.surprises ? { bonus: clamp(6 + 3 * ctx.surprises, 0, 14), note: 'The crowd did not see that coming.' } : { bonus: -6, note: 'Everyone in it was on TV recently. No surprise at all.' };
    case 'faceoff': case 'challenge': case 'signing': case 'attack':
      if (!ctx.sidesReady) return { bonus: -8, note: 'It needs someone on both sides.' };
      return ctx.contrast ? { bonus: 3 } : { bonus: 0 };
    case 'interview':
      // A quick word backstage only goes so far, however good the talker.
      return { bonus: -4 };
    default:
      return { bonus: 0 };
  }
}
