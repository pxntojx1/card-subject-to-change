import { describe, expect, it } from 'vitest';
import { createGame, weeklyGrowth, EXPANSION, TROUBLE_WEEKS, weeklyCosts } from '../src/engine';

const ai = (w: ReturnType<typeof createGame>, size: string) => Object.values(w.promotions).find((p) => p.id !== w.playerPromotionId && p.size === size)!;

describe('company growth', () => {
  it('an AI company that meets the bar pays to expand and moves up', () => {
    const w = createGame({ seed: 31 });
    const p = ai(w, 'regional');
    p.popularity[p.homeRegion] = 60;
    for (const r of Object.keys(p.popularity) as (keyof typeof p.popularity)[]) if (r !== p.homeRegion) p.popularity[r] = Math.max(p.popularity[r], 25);
    p.money = 50_000_000;
    const venues = p.shows.map((s) => s.venueSize);
    weeklyGrowth(w);
    expect(p.size).toBe('national');
    expect(p.money).toBeLessThanOrEqual(50_000_000 - EXPANSION.national);
    expect(p.shows.map((s) => s.venueSize)).not.toEqual(venues);
  });

  it('half a year without fans or money and a company shrinks', () => {
    const w = createGame({ seed: 32 });
    const p = ai(w, 'national');
    for (let i = 0; i < TROUBLE_WEEKS; i++) { p.money = -1000; weeklyGrowth(w); }
    expect(p.size).toBe('regional');
  });

  it('owners take out money above a year of running costs, and popularity wears off', () => {
    const w = createGame({ seed: 33 });
    const p = ai(w, 'global');
    p.money = weeklyCosts(w, p) * 52 + 100_000_000;
    const pop = p.popularity[p.homeRegion];
    weeklyGrowth(w);
    expect(p.money).toBeLessThan(weeklyCosts(w, p) * 52 + 100_000_000 - 1_000_000);
    expect(p.popularity[p.homeRegion]).toBeLessThan(pop);
  });
});
