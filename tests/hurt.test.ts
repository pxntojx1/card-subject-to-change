import { describe, expect, it } from 'vitest';
import {
  Rng, afterHurtMatch, aggravationChance, autoBook, canWorkHurt, cardIssues, createGame, hurtCopy, hurtPenalty, injurySeverity, inRingRating, runEvent,
  type MatchSegment, type TalkSegment,
} from '../src/engine';

const setup = (seed = 4) => {
  const w = createGame({ seed });
  const ev = Object.values(w.events).filter((e) => e.promotionId === w.playerPromotionId && !e.result).sort((a, b) => a.day - b.day)[0];
  w.day = ev.day;
  ev.card = autoBook(w, ev, new Rng(3));
  const match = ev.card.find((s): s is MatchSegment => s.kind === 'match')!;
  const hurtId = match.sides[0][0];
  return { w, ev, match, hurt: w.wrestlers[hurtId] };
};

describe('working hurt', () => {
  it('grades the injury by time left', () => {
    const { w, hurt } = setup();
    hurt.outReason = 'injury';
    hurt.injuredUntil = w.day + 10;
    expect(injurySeverity(hurt, w.day)).toBe('minor');
    hurt.injuredUntil = w.day + 30;
    expect(injurySeverity(hurt, w.day)).toBe('moderate');
    expect(canWorkHurt(hurt, w.day)).toBe(true);
    hurt.injuredUntil = w.day + 90;
    expect(injurySeverity(hurt, w.day)).toBe('severe');
    expect(canWorkHurt(hurt, w.day)).toBe(false);
    hurt.outReason = 'suspension';
    expect(injurySeverity(hurt, w.day)).toBeUndefined();
  });

  it('a minor injury is a warning on the card, a severe one an error, and promos are fine', () => {
    const { w, ev, match, hurt } = setup();
    hurt.outReason = 'injury';
    hurt.injuredUntil = w.day + 10;
    const mine = (lvl: string) => cardIssues(w, ev, ev.card!).filter((i) => i.segmentId === match.id && i.level === lvl && i.text.includes(hurt.name));
    expect(mine('error')).toEqual([]);
    expect(mine('warning').some((i) => /work hurt/.test(i.text))).toBe(true);
    hurt.injuredUntil = w.day + 90;
    expect(mine('error').length).toBe(1);
    const promo: TalkSegment = { id: 'promo_x', kind: 'promo', participants: [hurt.id], minutes: 5 } as TalkSegment;
    const issues = cardIssues(w, ev, [promo]).filter((i) => i.text.includes(hurt.name));
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('hurts the performance, more in long matches, less when protected', () => {
    const { hurt } = setup();
    expect(hurtPenalty('moderate', 30, false)).toBeGreaterThan(hurtPenalty('moderate', 10, false));
    expect(hurtPenalty('moderate', 30, true)).toBeLessThan(hurtPenalty('moderate', 30, false));
    expect(inRingRating(hurtCopy(hurt, hurtPenalty('moderate', 15, false)).attrs)).toBeLessThan(inRingRating(hurt.attrs));
  });

  it('protecting them cuts the chance it gets worse', () => {
    const { w, hurt } = setup();
    hurt.outReason = 'injury';
    hurt.injuredUntil = w.day + 30;
    const open = aggravationChance(hurt, w.day, 15, 1, false);
    const safe = aggravationChance(hurt, w.day, 15, 1, true);
    expect(safe).toBeLessThan(open / 2);
    expect(aggravationChance(hurt, w.day, 25, 1, false)).toBeGreaterThan(open);
  });

  it('an aggravated injury lasts longer and tells the player', () => {
    const { w, match, hurt } = setup();
    let worse = 0;
    for (let i = 0; i < 200; i++) {
      hurt.outReason = 'injury';
      hurt.injuredUntil = w.day + 30;
      const note = afterHurtMatch(w, hurt, match, 2, 50, 'Test Show', new Rng(i), true);
      if (note) { worse++; expect(hurt.injuredUntil).toBeGreaterThan(w.day + 30); }
      else expect(hurt.injuredUntil).toBe(w.day + 30);
    }
    expect(worse).toBeGreaterThan(10);
    expect(worse).toBeLessThan(190);
    expect(w.inbox.some((m) => /made the injury worse/.test(m.title))).toBe(true);
  });

  it('the show runs with someone working hurt, and they stay injured', () => {
    const { w, ev, hurt } = setup();
    hurt.outReason = 'injury';
    hurt.injuredUntil = w.day + 10;
    const res = runEvent(w, ev, new Rng(5));
    expect(res.segments.length).toBeGreaterThan(0);
    expect(hurt.injuredUntil).toBeGreaterThanOrEqual(w.day + 10);
    expect(ev.card!.some((s) => s.kind === 'match' && s.sides.flat().includes(hurt.id))).toBe(true);
  });
});
