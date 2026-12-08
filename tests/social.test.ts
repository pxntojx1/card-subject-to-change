import { describe, expect, it } from 'vitest';
import { advanceDays, createGame } from '../src/engine';

describe('social feed', () => {
  const run = () => {
    const w = createGame({ seed: 777, playerPromotionId: 'p_stw' });
    advanceDays(w, 45, { autoBookPlayer: true });
    return w;
  };

  it('posts about shows, with every placeholder filled', () => {
    const w = run();
    const feed = w.feed ?? [];
    expect(feed.length).toBeGreaterThan(40);
    expect(feed.some((p) => p.promotionId === w.playerPromotionId && p.segmentId)).toBe(true);
    for (const p of feed) expect(p.text).not.toMatch(/\{|undefined|NaN/);
  });

  it('mixes moods and authors', () => {
    const feed = run().feed ?? [];
    const moods = new Set(feed.map((p) => p.mood));
    const kinds = new Set(feed.map((p) => p.author.kind));
    expect(moods.size).toBeGreaterThanOrEqual(3);
    expect(kinds.has('fan') && kinds.has('wrestler')).toBe(true);
  });

  it('does not change simulation results', () => {
    const a = run();
    const b = createGame({ seed: 777, playerPromotionId: 'p_stw' });
    b.feed = undefined;
    advanceDays(b, 45, { autoBookPlayer: true });
    const ratings = (w: typeof a) => Object.values(w.events).filter((e) => e.result).map((e) => e.result!.rating);
    expect(ratings(b)).toEqual(ratings(a));
  });
});
