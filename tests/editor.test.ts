import { describe, expect, it } from 'vitest';
import {
  activePromotions, advanceDays, ageOf, contractsOf, createGame, editorClosePromotion, editorFoundPromotion, editorRelease, editorRetire,
  editorSetAge, editorSetChampion, editorSign, editorUnretire, worksFor,
} from '../src/engine';

describe('editor', () => {
  it('signs, releases, retires and ages a wrestler and the world keeps running', () => {
    const w = createGame({ seed: 51 });
    const other = activePromotions(w).find((p) => p.id !== w.playerPromotionId)!;
    const x = Object.values(w.wrestlers).find((v) => worksFor(v, w.playerPromotionId))!;
    editorSign(w, x, { promotionId: other.id, type: 'written', amount: 900, weeks: 10, exclusive: true });
    expect(contractsOf(x).map((c) => c.promotionId)).toEqual([other.id]);
    editorRelease(w, x);
    expect(contractsOf(x).length).toBe(0);
    editorSetAge(w, x, 41);
    expect(ageOf(x, w.day)).toBe(41);
    editorRetire(w, x);
    expect(x.retired).toBe(true);
    editorUnretire(x);
    expect(x.retired).toBeFalsy();
    advanceDays(w, 21, { autoBookPlayer: true });
  });

  it('crowns and vacates champions', () => {
    const w = createGame({ seed: 52 });
    const t = Object.values(w.titles).find((x) => x.promotionId === w.playerPromotionId && x.division === 'world')!;
    const x = Object.values(w.wrestlers).find((v) => worksFor(v, w.playerPromotionId) && !t.holderIds.includes(v.id) && v.gender === 'male')!;
    const reigns = t.history.length;
    editorSetChampion(w, t, [x.id]);
    expect(t.holderIds).toEqual([x.id]);
    expect(t.history.length).toBe(reigns + 1);
    editorSetChampion(w, t, []);
    expect(t.holderIds).toEqual([]);
  });

  it('opens and closes companies', () => {
    const w = createGame({ seed: 53 });
    const before = activePromotions(w).length;
    const err = editorFoundPromotion(w, { name: 'Harbor Wrestling Club', abbr: 'hwc', region: 'usa', size: 'regional' });
    expect(err).toBeUndefined();
    const p = activePromotions(w).find((x) => x.name === 'Harbor Wrestling Club')!;
    expect(p.abbr).toBe('HWC');
    expect(p.size).toBe('regional');
    expect(activePromotions(w).length).toBe(before + 1);
    expect(editorClosePromotion(w, w.playerPromotionId)).toBeTruthy();
    expect(editorClosePromotion(w, p.id)).toBeUndefined();
    expect(activePromotions(w).length).toBe(before);
    advanceDays(w, 14, { autoBookPlayer: true });
  });
});
