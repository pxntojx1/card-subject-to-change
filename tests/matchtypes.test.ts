import { describe, expect, it } from 'vitest';
import {
  FORMATS, MATCH_TYPES, RULES, Rng, createGame, formatOf, matchLabel, negotiate, newMatch, rateMatch, reformatMatch, retypeMatch, ruleOf, settleStakes, slotsOf, stakeProblem,
  type MatchSegment, type MatchType,
} from '../src/engine';

describe('match catalogue', () => {
  it('has a shape and a rating for every rule', () => {
    const w = createGame({ seed: 5 });
    const ws = Object.values(w.wrestlers).filter((x) => x.contract && !x.retired).slice(0, 12);
    for (const k of Object.keys(RULES) as MatchType[]) {
      expect(MATCH_TYPES[k]).toBeDefined();
      for (const f of RULES[k].formats) expect(FORMATS[f]).toBeDefined();
      const slots = FORMATS[RULES[k].formats[0]].slots;
      let i = 0;
      const sides = slots.map((n) => ws.slice(i, (i += n)));
      const r = rateMatch({ sides, matchType: k, minutes: RULES[k].minutes, finish: 'clean' }, new Rng(2));
      expect(Number.isFinite(r.rating)).toBe(true);
    }
  });

  it('keeps old combined keys working and changes format without losing anyone', () => {
    const w = createGame({ seed: 5 });
    const tag = newMatch(w, 'tag');
    expect(ruleOf(tag)).toBe('standard');
    expect(formatOf(tag)).toBe('tag');
    const ladder = retypeMatch({ ...tag, sides: [['a', 'b'], ['c', 'd']] }, 'ladder');
    expect(ladder.matchType).toBe('ladder');
    expect(formatOf(ladder)).toBe('tag');
    expect(matchLabel(ladder)).toBe('Ladder, tag team');
    const handicap = reformatMatch(ladder, 'one_on_one');
    expect(handicap.sides.flat().sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(slotsOf(reformatMatch(newMatch(w), 'handicap_3v1'))).toEqual([1, 3]);
    // Standard rules in a shape with an old key go back to that key.
    expect(retypeMatch(ladder, 'standard').matchType).toBe('tag');
  });
});

describe('stakes', () => {
  const setup = () => {
    const w = createGame({ seed: 6 });
    const ev = Object.values(w.events).find((e) => e.promotionId === w.playerPromotionId && !e.result)!;
    const [a, b] = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired);
    const m: MatchSegment = { ...newMatch(w), sides: [[a.id], [b.id]], winner: 0 };
    return { w, ev, a, b, m };
  };

  it('a lost mask is gone for good and the winner gets the rub', () => {
    const { w, ev, a, b, m } = setup();
    a.masked = true; b.masked = true;
    m.stakes = 'mask';
    expect(stakeProblem(m, 'mask', w.wrestlers)).toBeUndefined();
    const before = a.momentum;
    settleStakes(w, ev, m, true, []);
    expect(b.masked).toBe(false);
    expect(b.unmasked?.by).toEqual([a.id]);
    expect(a.momentum).toBeGreaterThan(before);
    expect(stakeProblem(m, 'mask', w.wrestlers)).toBeDefined();
  });

  it('a disqualification leaves the bet standing', () => {
    const { w, ev, a, b, m } = setup();
    a.masked = true; b.masked = true;
    m.stakes = 'mask';
    settleStakes(w, ev, m, false, []);
    expect(b.masked).toBe(true);
  });

  it('career matches retire the loser; loser leaves town bars them from coming back', () => {
    const one = setup();
    one.m.stakes = 'career';
    settleStakes(one.w, one.ev, one.m, true, []);
    expect(one.b.retired).toBe(true);

    const two = setup();
    two.m.stakes = 'loser_leaves';
    settleStakes(two.w, two.ev, two.m, true, []);
    expect(two.b.contract).toBeUndefined();
    expect(two.b.barred?.promotionId).toBe(two.w.playerPromotionId);
    const res = negotiate(two.w, two.b.id, two.w.playerPromotionId, { type: 'written', amount: 1e6, weeks: 52 });
    expect(res.status).toBe('refused');
  });
});

describe('stakes match rate', () => {
  it('lucha companies wait half a year to two years, others four to eight', async () => {
    const { stakeGap } = await import('../src/engine/booking');
    const { Rng } = await import('../src/engine/rng');
    const r = new Rng(7);
    for (let i = 0; i < 200; i++) {
      const a = stakeGap(true, r); expect(a).toBeGreaterThanOrEqual(365); expect(a).toBeLessThanOrEqual(730);
      const b = stakeGap(false, r); expect(b).toBeGreaterThanOrEqual(1460); expect(b).toBeLessThanOrEqual(3042);
    }
  });
});
