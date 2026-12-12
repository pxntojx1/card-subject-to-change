import { describe, expect, it } from 'vitest';
import { Rng, aimEffect, bestAim, createGame, rateMatch } from '../src/engine';

describe('match aim', () => {
  it('rewards workers who suit it and punishes a slow burn with no time', () => {
    const w = createGame({ seed: 3 });
    const ws = Object.values(w.wrestlers).filter((x) => x.contract).slice(0, 40);
    const flyer = [...ws].sort((a, b) => b.attrs.aerial - a.attrs.aerial)[0];
    const brute = [...ws].sort((a, b) => a.attrs.aerial - b.attrs.aerial)[0];
    expect(aimEffect('high_spots', [flyer], 'spotfest', 15, 25).value).toBeGreaterThan(aimEffect('high_spots', [brute], 'spotfest', 15, 25).value);
    expect(aimEffect('slow_burn', [flyer, brute], 'workrate', 8, 25).value).toBeLessThan(aimEffect('slow_burn', [flyer, brute], 'workrate', 25, 25).value);
    expect(aimEffect('balanced', [flyer], 'workrate', 10, 25).value).toBe(0);
  });

  it('shows up in the rating breakdown, and the best aim is never worse than balanced', () => {
    const w = createGame({ seed: 3 });
    const [a, b] = Object.values(w.wrestlers).filter((x) => x.contract);
    const aim = bestAim([a, b], 'workrate', 15, 25);
    expect(aimEffect(aim, [a, b], 'workrate', 15, 25).value).toBeGreaterThanOrEqual(0);
    const r = rateMatch({ sides: [[a], [b]], matchType: 'singles', minutes: 15, finish: 'clean', aim: 'hardcore' }, new Rng(1));
    expect((r.breakdown as Record<string, number>).aim).toBeDefined();
  });
});
