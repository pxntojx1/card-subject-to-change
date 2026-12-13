import { describe, expect, it } from 'vitest';
import {
  advanceDays, canPoach, createGame, demands, entranceMinutes, estimateCard, expiringElsewhere, negotiate, release, slotMinutes,
  type World, type Wrestler,
} from '../src/engine';

function endingSoon(w: World, days = 20): Wrestler {
  const x = Object.values(w.wrestlers).find((y) => y.contract && y.contract.exclusive && y.contract.promotionId !== w.playerPromotionId && !Object.values(w.titles).some((t) => t.holderIds.includes(y.id)))!;
  x.contract!.endDay = w.day + days;
  x.morale = 40;
  return x;
}

describe('pre-contracts', () => {
  it('only lets you talk in the last four weeks of a deal', () => {
    const w = createGame({ seed: 6 });
    const x = endingSoon(w, 90);
    expect(canPoach(w, x, w.playerPromotionId)).toBe(false);
    expect(negotiate(w, x.id, w.playerPromotionId, { type: 'written', amount: 99999, weeks: 52 }).status).toBe('refused');
    x.contract!.endDay = w.day + 20;
    expect(canPoach(w, x, w.playerPromotionId)).toBe(true);
    expect(expiringElsewhere(w).map((y) => y.id)).toContain(x.id);
  });

  it('agrees terms now and moves them over when the deal ends', () => {
    const w = createGame({ seed: 6 });
    const me = w.playerPromotionId;
    const x = endingSoon(w, 10);
    const old = x.contract!.promotionId;
    const offer = { ...demands(w, x, me, 'written', 52) };
    offer.amount *= 2;
    const r = negotiate(w, x.id, me, offer);
    expect(r.status).toBe('accepted');
    expect(x.contract!.promotionId).toBe(old);
    expect(x.preContract?.promotionId).toBe(me);
    advanceDays(w, 18, { autoBookPlayer: true });
    expect(x.contract?.promotionId).toBe(me);
    expect(x.preContract).toBeUndefined();
    expect(w.inbox.some((m) => m.title === `${x.name} has joined ${w.promotions[me].name}`)).toBe(true);
  });

  it('joins at once if their old promotion lets them go', () => {
    const w = createGame({ seed: 6 });
    const me = w.playerPromotionId;
    const x = endingSoon(w, 20);
    const offer = { ...demands(w, x, me, 'written', 52) };
    offer.amount *= 2;
    negotiate(w, x.id, me, offer);
    release(w, x.id);
    expect(x.contract?.promotionId).toBe(me);
  });
});

describe('entrances', () => {
  it('adds a minute per wrestler, at least two, to every match', () => {
    expect(entranceMinutes({ kind: 'match', sides: [['a'], ['b']] })).toBe(2);
    expect(entranceMinutes({ kind: 'match', sides: [['a', 'b'], ['c', 'd']] })).toBe(4);
    expect(entranceMinutes({ kind: 'match', sides: [Array.from({ length: 20 }, (_, i) => `w${i}`)] })).toBe(8);
    expect(entranceMinutes({ kind: 'promo' })).toBe(0);
    expect(slotMinutes({ kind: 'match', minutes: 10, sides: [['a'], ['b']] })).toBe(12);
  });

  it('counts entrances in the time a card uses', () => {
    const w = createGame({ seed: 6 });
    const ev = Object.values(w.events).find((e) => e.promotionId === w.playerPromotionId && !e.result)!;
    const ids = Object.values(w.wrestlers).filter((y) => y.contract?.promotionId === w.playerPromotionId).map((y) => y.id);
    const card = [{ kind: 'match' as const, id: 's1', sides: [[ids[0]], [ids[1]]], matchType: 'singles' as const, minutes: 10, winner: 0, finish: 'clean' as const }];
    expect(estimateCard(w, ev, card).used).toBe(12);
  });
});

describe('contract expiry', () => {
  it('ends deals on the day they run out, not at the weekend', () => {
    const w = createGame({ seed: 6 });
    const x = Object.values(w.wrestlers).find((y) => y.contract && y.contract.promotionId !== w.playerPromotionId && !Object.values(w.titles).some((t) => t.holderIds.includes(y.id)))!;
    const end = w.day + 2;
    x.contract!.endDay = end;
    advanceDays(w, 3, { autoBookPlayer: true });
    // Either renewed from today or let go: never still on the old, finished deal.
    expect(!x.contract || x.contract.endDay > end).toBe(true);
  });
});
