import { describe, expect, it } from 'vitest';
import {
  advanceDays, ageOf, potentialRating, attrTrend, campCost, campProblem, createGame, overallRating, sendToCamp, setTraining, trainingBill, youthRoom,
  type World, type Wrestler,
} from '../src/engine';

const mineOf = (w: World) => Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired);
const notChamp = (w: World, x: Wrestler) => !Object.values(w.titles).some((t) => t.holderIds.includes(x.id));

describe('potential', () => {
  it('leaves the young far more room to grow than veterans', () => {
    for (const r of [0, 0.5, 0.99]) {
      expect(youthRoom(19, r)).toBeGreaterThan(youthRoom(28, r));
      expect(youthRoom(24, r)).toBeGreaterThan(youthRoom(33, r));
    }
    expect(youthRoom(19, 0)).toBeGreaterThanOrEqual(14);
  });

  it('gives young wrestlers in the default world real headroom', () => {
    const w = createGame({ seed: 3 });
    const young = Object.values(w.wrestlers).filter((x) => ageOf(x, w.day) <= 23);
    const room = young.map((x) => potentialRating(x) - overallRating(x.attrs)).sort((a, b) => a - b);
    expect(room[Math.floor(room.length / 2)]).toBeGreaterThan(10);
  });
});

describe('progress arrows', () => {
  it('compares against a snapshot from a month or more ago', () => {
    const w = createGame({ seed: 3 });
    const x = mineOf(w)[0];
    x.attrHistory = [{ day: w.day - 30, attrs: { ...x.attrs, technical: x.attrs.technical - 3, mic: x.attrs.mic + 2 } }];
    const t = attrTrend(w, x);
    expect(t.attrs.technical).toBe(3);
    expect(t.attrs.mic).toBe(-2);
    expect(t.attrs.brawling).toBeUndefined();
  });
});

describe('training', () => {
  it('charges each week and makes them better than not training', () => {
    const w = createGame({ seed: 4 });
    const pool = mineOf(w).filter((x) => ageOf(x, w.day) <= 26 && potentialRating(x) - overallRating(x.attrs) > 8);
    expect(pool.length).toBeGreaterThan(1);
    const [a] = pool;
    const before = a.attrs.mic + a.attrs.charisma + a.attrs.acting;
    a.injuredUntil = w.day + 999; // keep matches out of the comparison
    expect(setTraining(w, a, 'mic')).toBe('');
    expect(trainingBill(w)).toBeGreaterThan(0);
    advanceDays(w, 84, { autoBookPlayer: true });
    expect(a.attrs.mic + a.attrs.charisma + a.attrs.acting).toBeGreaterThan(before);
  });

  it('refuses training for someone else\'s wrestler', () => {
    const w = createGame({ seed: 4 });
    const other = Object.values(w.wrestlers).find((x) => x.contract && x.contract.promotionId !== w.playerPromotionId)!;
    expect(setTraining(w, other, 'mic')).not.toBe('');
  });

  it('sends a wrestler to camp, takes them off cards, and brings them back better', () => {
    const w = createGame({ seed: 5 });
    const me = w.promotions[w.playerPromotionId];
    me.money += 1_000_000;
    const x = mineOf(w).find((y) => notChamp(w, y) && ageOf(y, w.day) <= 25 && potentialRating(y) - overallRating(y.attrs) > 8)!;
    expect(campProblem(w, x)).toBe('');
    const money = me.money;
    const ovr = overallRating(x.attrs);
    expect(sendToCamp(w, x, 4, 'in_ring')).toBe('');
    expect(me.money).toBe(money - campCost(me, 4));
    expect(campProblem(w, x)).toMatch(/Already/);
    advanceDays(w, 29, { autoBookPlayer: true });
    expect(x.camp).toBeUndefined();
    expect(x.outReason === 'training' && (x.injuredUntil ?? 0) > w.day).toBe(false);
    expect(overallRating(x.attrs)).toBeGreaterThan(ovr);
    expect(w.inbox.some((m) => m.title.includes('back from training camp'))).toBe(true);
  });

  it('keeps champions home', () => {
    const w = createGame({ seed: 5 });
    const t = Object.values(w.titles).find((y) => y.promotionId === w.playerPromotionId && y.holderIds.length)!;
    expect(campProblem(w, w.wrestlers[t.holderIds[0]])).toMatch(/Champion/);
  });
});
