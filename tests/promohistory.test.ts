import { describe, expect, it } from 'vitest';
import { advanceDays, createGame, popularitySeries } from '../src/engine';

describe('promotion popularity history', () => {
  it('records every promotion weekly, starting on day one', () => {
    const w = createGame({ seed: 8 });
    for (const p of Object.values(w.promotions)) expect(p.popHistory?.length).toBe(1);
    advanceDays(w, 28, { autoBookPlayer: true });
    const me = w.promotions[w.playerPromotionId];
    expect(me.popHistory!.length).toBeGreaterThanOrEqual(5);
    const s = popularitySeries(w, me, me.homeRegion);
    expect(s[s.length - 1].day).toBe(w.day);
    expect(s.every((x, i) => i === 0 || x.day > s[i - 1].day)).toBe(true);
  });
});
