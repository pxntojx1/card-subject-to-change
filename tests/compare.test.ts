import { describe, expect, it } from 'vitest';
import { createGame, headToHead } from '../src/engine';

describe('wrestler comparison', () => {
  it('rates every pair once, better workers score higher, and the result is stable', () => {
    const w = createGame({ seed: 3 });
    const roster = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId);
    const ids = roster.slice(0, 4).map((x) => x.id);
    const pairs = headToHead(w, ids, { runs: 100 });
    expect(pairs).toHaveLength(6);
    for (const p of pairs) { expect(p.low).toBeLessThanOrEqual(p.avg); expect(p.avg).toBeLessThanOrEqual(p.high); }
    expect(headToHead(w, ids, { runs: 100 })).toEqual(pairs);
    const [good, bad] = [...roster].sort((a, b) => b.attrs.psychology - a.attrs.psychology);
    const strong = { ...good, id: 'x1', attrs: { ...good.attrs, technical: 95, psychology: 95, selling: 95, safety: 95, stamina: 95 } };
    const weak = { ...bad, id: 'x2', attrs: { ...bad.attrs, technical: 20, psychology: 20, selling: 20, safety: 20, stamina: 20 } };
    w.wrestlers.x1 = strong; w.wrestlers.x2 = weak; w.wrestlers.x3 = { ...strong, id: 'x3' };
    const [top] = headToHead(w, ['x1', 'x3'], { runs: 100 });
    const [low] = headToHead(w, ['x2', 'x3'], { runs: 100 });
    expect(top.avg).toBeGreaterThan(low.avg);
  });
});
