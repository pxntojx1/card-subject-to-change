import { describe, expect, it } from 'vitest';
import { importDatabase, ownPromotionProblem, withOwnPromotion, type OwnPromotion } from '../src/engine';

const own: OwnPromotion = { name: 'Atlantic Coast Wrestling', abbr: 'ACW', size: 'regional', homeRegion: 'usa', matchStyle: 'lucha', womenOnly: false, roster: true };
const rosterOf = (w: NonNullable<ReturnType<typeof importDatabase>['world']>, id: string) =>
  Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === id);

describe('creating your own promotion', () => {
  it('adds it to the built-in world with a generated roster and belts', () => {
    const res = importDatabase(withOwnPromotion({ extends: 'default' }, own));
    expect(res.errors).toEqual([]);
    const w = res.world!;
    const me = w.promotions[w.playerPromotionId];
    expect(me.abbr).toBe('ACW');
    expect(me.matchStyle).toBe('lucha');
    expect(me.aiControlled).toBe(false);
    expect(rosterOf(w, me.id).length).toBeGreaterThanOrEqual(18);
    expect(Object.values(w.titles).filter((t) => t.promotionId === me.id).length).toBeGreaterThan(0);
    // The rest of the world is still there.
    expect(Object.keys(w.promotions).length).toBeGreaterThan(5);
  });

  it('can start with an empty roster', () => {
    const w = importDatabase(withOwnPromotion({ extends: 'default' }, { ...own, roster: false })).world!;
    expect(rosterOf(w, w.playerPromotionId)).toHaveLength(0);
  });

  it('refuses a taken abbreviation', () => {
    expect(ownPromotionProblem({ ...own, abbr: 'anw' }, [{ name: 'Alliance of National Wrestling', abbr: 'ANW' }])).toMatch(/taken/);
    expect(ownPromotionProblem(own, [])).toBe('');
  });
});
