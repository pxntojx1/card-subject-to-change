import { describe, expect, it } from 'vitest';
import { createGame, rosterPositions } from '../src/engine';

describe('card position', () => {
  it('follows standing inside the promotion, not a fixed popularity', () => {
    const w = createGame({ seed: 3 });
    const small = Object.values(w.promotions).sort((a, b) => a.popularity[a.homeRegion] - b.popularity[b.homeRegion])[0];
    const roster = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === small.id);
    const star = roster[0];
    // Far bigger than anyone else there, though 40 is only midcard in a global company.
    star.popularity[small.homeRegion] = 40;
    for (const x of roster.slice(1)) x.popularity[small.homeRegion] = Math.min(x.popularity[small.homeRegion], 15);
    star.cardPosition = 'lower';
    expect(rosterPositions(w, small.id).get(star.id)).toBe('main');
  });
});
