// Working hurt: a wrestler with a minor or moderate injury can still be booked.
// They perform worse, and every match risks making the injury longer.
import type { MatchSegment, World, Wrestler } from './types';
import type { Rng } from './rng';
import { addInbox } from './inbox';
import { clamp, round1 } from './util';
import { personalityOf } from './people';

export type InjurySeverity = 'minor' | 'moderate' | 'severe';

export const INJURY_SEVERITY_LABEL: Record<InjurySeverity, string> = { minor: 'Minor injury', moderate: 'Moderate injury', severe: 'Severe injury' };

/** Out with an actual injury (not a suspension, camp, etc.) on this day. */
export function isInjured(w: Wrestler, day: number): boolean {
  return (w.outReason ?? 'injury') === 'injury' && (w.injuredUntil ?? -1) >= day;
}

/** How bad the injury is, from the time still needed to heal. */
export function injurySeverity(w: Wrestler, day: number): InjurySeverity | undefined {
  if (!isInjured(w, day)) return undefined;
  const left = w.injuredUntil! - day;
  return left <= 14 ? 'minor' : left <= 42 ? 'moderate' : 'severe';
}

/** Minor and moderate injuries can be worked through; severe ones can't. */
export function canWorkHurt(w: Wrestler, day: number): boolean {
  const s = injurySeverity(w, day);
  return s === 'minor' || s === 'moderate';
}

/** Share of performance lost. Long matches hurt more; a protected match leans on the others. */
export function hurtPenalty(severity: InjurySeverity, minutes: number, isProtected: boolean): number {
  const base = severity === 'minor' ? 0.06 : severity === 'moderate' ? 0.13 : 0.25;
  if (isProtected) return base * 0.8;
  return base * (1 + Math.max(0, minutes - 12) / 30);
}

/** Chance that working this match makes the injury worse. */
export function aggravationChance(w: Wrestler, day: number, minutes: number, risk: number, isProtected: boolean, partnerSafety = 70): number {
  const s = injurySeverity(w, day);
  if (!s) return 0;
  const base = s === 'minor' ? 0.1 : s === 'moderate' ? 0.22 : 0.45;
  const p = base * Math.pow(Math.max(1, minutes) / 12, 0.7) * risk
    * (0.6 + w.hidden.injuryProneness / 100)
    * (1 + (100 - partnerSafety) / 200)
    * (isProtected ? 0.35 : 1);
  return clamp(p, 0, 0.9);
}

/** A copy for the match rating with the injury's toll on the body. */
export function hurtCopy(w: Wrestler, penalty: number): Wrestler {
  if (penalty <= 0) return w;
  // Agility and high-flying suffer most; talking and psychology don't.
  const hit = (k: string): number => (['agility', 'aerial', 'stamina', 'strength'].includes(k) ? 1.5 : ['psychology', 'charisma', 'mic', 'acting', 'starQuality', 'selling'].includes(k) ? 0.3 : 1);
  const attrs = Object.fromEntries(Object.entries(w.attrs).map(([k, v]) => [k, typeof v === 'number' ? v * (1 - Math.min(0.6, penalty * hit(k))) : v])) as Wrestler['attrs'];
  return { ...w, attrs, condition: w.condition * (1 - penalty / 2) };
}

/** Wrestlers in this match who are working hurt. */
export function workingHurt(world: World, seg: MatchSegment, day: number): Wrestler[] {
  return seg.sides.flat().map((id) => world.wrestlers[id]).filter((w): w is Wrestler => Boolean(w) && isInjured(w, day));
}

/** After a match: did the injury get worse, and how does the wrestler feel about working through it? */
export function afterHurtMatch(world: World, w: Wrestler, seg: MatchSegment, risk: number, partnerSafety: number, showName: string, rng: Rng, mine: boolean): string | undefined {
  const isProtected = seg.protect?.includes(w.id) ?? false;
  const before = injurySeverity(w, world.day);
  if (!before) return undefined;
  const ambition = personalityOf(w).ambition;
  // Hungry workers like being trusted to go; others feel pushed.
  w.morale = round1(clamp(w.morale + (ambition >= 65 ? 2 : ambition < 40 ? -3 : 0)));
  if (!rng.chance(aggravationChance(w, world.day, seg.minutes, risk, isProtected, partnerSafety))) return undefined;
  const left = w.injuredUntil! - world.day;
  const extra = Math.round(left * (0.6 + rng.next() * 0.8) + 10 + rng.int(0, 30));
  w.injuredUntil! += extra;
  const after = injurySeverity(w, world.day)!;
  w.morale = round1(clamp(w.morale - (ambition >= 65 ? 3 : 8)));
  const weeks = Math.ceil((w.injuredUntil! - world.day) / 7);
  if (mine)
    addInbox(world, {
      category: 'injury', title: `${w.name} made the injury worse`,
      body: `Working hurt at ${showName} aggravated the injury${after !== before ? ` (now ${after})` : ''}. The doctors now expect about ${weeks} week${weeks === 1 ? '' : 's'} out.`,
    });
  return `${w.name} aggravated the injury (out ~${weeks} weeks).`;
}
