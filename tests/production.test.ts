import { describe, expect, it } from 'vitest';
import { createGame, advanceDays, importDatabase, withOwnPromotion, ROSTER_SEED, startWorld, showCosts, GLORY_MONEY, productionOf, DEBT_WEEKS } from '../src/engine';

describe('production budget', () => {
  it('a bigger production costs more and the show report says where the money went', () => {
    const w = createGame({ seed: 21 });
    const p = w.promotions[w.playerPromotionId];
    const t = p.shows[0];
    const cheap = showCosts(p, { ...t, production: 1 }, true);
    const big = showCosts(p, { ...t, production: 5 }, true);
    expect(big.crew + big.tv).toBeGreaterThan((cheap.crew + cheap.tv) * 50);
    t.production = 1;
    advanceDays(w, 8, { autoBookPlayer: true });
    const ran = Object.values(w.events).find((e) => e.templateId === t.id && e.result)!;
    expect(ran.result!.production).toBe(1);
    expect(ran.result!.costs!.crew).toBe(showCosts(p, t, false).crew);
  });

  it('Road to Glory starts local and broke, and only debt ends it', () => {
    const res = importDatabase(withOwnPromotion({ extends: 'default' }, { name: 'Garage Wrestling', abbr: 'GW', size: 'national', homeRegion: 'usa', matchStyle: 'workrate', womenOnly: false, roster: true, glory: true }), ROSTER_SEED);
    const w = startWorld(res.world!);
    w.board!.selfOwned = true;
    const p = w.promotions[w.playerPromotionId];
    expect(p.size).toBe('local');
    expect(p.money).toBe(GLORY_MONEY);
    expect(p.shows.every((s) => s.venueSize === 'bar' && productionOf(p, s) === 1)).toBe(true);
    w.board!.confidence = 5;
    advanceDays(w, 14, { autoBookPlayer: true });
    expect(w.gameOver).toBeUndefined();
    p.money = -1_000_000;
    advanceDays(w, 7 * (DEBT_WEEKS + 1), { autoBookPlayer: true });
    expect(w.gameOver?.reason).toContain('bank');
  });
});

describe('AI production', () => {
  it('companies cut production when broke and spend more when rich', async () => {
    const { aiProduction, productionOf, createGame: make } = await import('../src/engine');
    const w = make({ seed: 22 });
    const ai = Object.values(w.promotions).filter((p) => p.id !== w.playerPromotionId);
    const poor = ai.find((p) => p.size === 'national')!;
    const rich = ai.find((p) => p.size === 'regional')!;
    const before = (p: typeof poor) => p.shows.map((t) => productionOf(p, t));
    const poorBefore = before(poor), richBefore = before(rich);
    poor.money = 1_000;
    rich.money = 1e10;
    // Monthly review falls on a Saturday every fourth week.
    while (!(new Date(Date.parse(w.startDate) + w.day * 864e5).getUTCDay() === 6 && Math.floor(w.day / 7) % 4 === 0)) w.day++;
    aiProduction(w);
    expect(before(poor).every((l, i) => l <= poorBefore[i])).toBe(true);
    expect(before(poor).some((l, i) => l < poorBefore[i])).toBe(true);
    expect(before(rich).some((l, i) => l > richBefore[i])).toBe(true);
  });
});
