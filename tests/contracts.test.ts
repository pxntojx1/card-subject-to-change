import { describe, expect, it } from 'vitest';
import { Rng, advanceDays, autoBook, createGame, demands, freeAgents, negotiate, participantsOf, release } from '../src/engine';

describe('contracts', () => {
  it('signs a free agent who gets what they ask for, and counters a lowball', () => {
    const w = createGame({ seed: 4, playerPromotionId: 'p_anw' });
    const fa = freeAgents(w).find((x) => demands(w, x, 'p_anw').interest >= 30)!;
    const want = demands(w, fa, 'p_anw');
    const low = negotiate(w, fa.id, 'p_anw', { type: 'written', amount: Math.round(want.amount * 0.85), weeks: want.weeks });
    expect(low.status).toBe('counter');
    if (low.status !== 'counter') return;
    const ok = negotiate(w, fa.id, 'p_anw', low.counter);
    expect(ok.status).toBe('accepted');
    expect(fa.contract?.promotionId).toBe('p_anw');
    expect(fa.contract?.endDay).toBe(w.day + want.weeks * 7);
  });

  it('renewals extend from the current end date; releases free the wrestler', () => {
    const w = createGame({ seed: 4, playerPromotionId: 'p_anw' });
    const x = Object.values(w.wrestlers).find((y) => y.contract?.promotionId === 'p_anw')!;
    const end = x.contract!.endDay;
    const want = demands(w, x, 'p_anw', x.contract!.type, 52);
    if (want.interest >= 15) {
      expect(negotiate(w, x.id, 'p_anw', want).status).toBe('accepted');
      expect(x.contract!.endDay).toBe(end + 52 * 7);
    }
    release(w, x.id);
    expect(x.contract).toBeUndefined();
  });

  it('unrenewed deals run out and wrestlers leave', () => {
    const w = createGame({ seed: 4, playerPromotionId: 'p_anw' });
    const mine = () => Object.values(w.wrestlers).filter((y) => y.contract?.promotionId === 'p_anw').length;
    const before = mine();
    advanceDays(w, 200, { autoBookPlayer: true });
    expect(mine()).toBeLessThan(before);
    expect(w.inbox.some((m) => /free agent|has left/.test(m.title))).toBe(true);
  });

  it('a released wrestler comes off every card they were booked on', () => {
    const w = createGame({ seed: 4, playerPromotionId: 'p_anw' });
    const ev = Object.values(w.events).find((e) => e.promotionId === 'p_anw' && !e.result)!;
    ev.card = autoBook(w, ev, new Rng(1));
    const x = ev.card.flatMap(participantsOf)[0];
    expect(x).toBeDefined();
    release(w, x);
    expect(ev.card.flatMap(participantsOf)).not.toContain(x);
    expect(ev.card.every((s) => s.kind !== 'match' || s.sides.filter((y) => y.length).length >= 2 || s.tournament)).toBe(true);
    expect(w.inbox.some((m) => /off the .* card/.test(m.title))).toBe(true);
  });
});
