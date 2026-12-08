import { describe, expect, it } from 'vitest';
import { Rng, rateMatch, durationCap, inRingRating, overallRating, toStars, starsLabel, rateShow } from '../src/engine';
import { SCENARIOS, archetype } from '../src/engine/archetypes';
import { mean } from '../src/engine/util';

describe('match rating calibration', () => {
  for (const s of SCENARIOS) {
    it(`${s.name} averages within ${s.expect[0]}-${s.expect[1]}`, () => {
      const rng = new Rng(7);
      const ratings = Array.from({ length: 500 }, () =>
        rateMatch({ sides: [[s.a], [s.b]], matchType: 'singles', minutes: s.minutes, finish: s.finish ?? 'clean', feudHeat: s.heat, titlePrestige: s.title, chemistry: () => 0 }, rng).rating,
      );
      const avg = mean(ratings);
      expect(avg).toBeGreaterThanOrEqual(s.expect[0]);
      expect(avg).toBeLessThanOrEqual(s.expect[1]);
    });
  }

  it('better workers always produce better matches, all else equal', () => {
    const levels = [30, 45, 60, 75, 90];
    const avgs = levels.map((l) => {
      const rng = new Rng(1);
      return mean(Array.from({ length: 300 }, () =>
        rateMatch({ sides: [[archetype('a', l, { pop: 50 })], [archetype('b', l, { pop: 50, alignment: 'heel' })]], matchType: 'singles', minutes: 15, finish: 'clean', chemistry: () => 0 }, rng).rating));
    });
    for (let i = 1; i < avgs.length; i++) expect(avgs[i]).toBeGreaterThan(avgs[i - 1]);
  });

  it('duration caps short matches', () => {
    expect(durationCap(3)).toBeLessThan(50);
    expect(durationCap(30)).toBeGreaterThan(97);
  });

  it('screwy finishes cost rating', () => {
    const run = (finish: 'clean' | 'no_contest') => {
      const rng = new Rng(3);
      return mean(Array.from({ length: 300 }, () =>
        rateMatch({ sides: [[archetype('a', 70)], [archetype('b', 70, { alignment: 'heel' })]], matchType: 'singles', minutes: 15, finish, chemistry: () => 0 }, rng).rating));
    };
    expect(run('clean') - run('no_contest')).toBeGreaterThan(5);
  });

  it('chemistry is deterministic per pair', () => {
    const a = archetype('x', 60);
    const b = archetype('y', 60);
    const r1 = rateMatch({ sides: [[a], [b]], matchType: 'singles', minutes: 10, finish: 'clean', seed: 's' }, new Rng(9));
    const r2 = rateMatch({ sides: [[b], [a]], matchType: 'singles', minutes: 10, finish: 'clean', seed: 's' }, new Rng(9));
    expect(r1.breakdown.chemistry).toBe(r2.breakdown.chemistry);
  });
});

describe('wrestler ratings', () => {
  it('OVR and in-ring match the attribute level for flat archetypes', () => {
    const w = archetype('flat', 70);
    expect(inRingRating(w.attrs)).toBeCloseTo(70, 5);
    expect(overallRating(w.attrs)).toBeCloseTo(70, 5);
  });

  it('stars convert in quarter steps', () => {
    expect(toStars(100)).toBe(5);
    expect(toStars(71)).toBe(3.5);
    expect(starsLabel(0)).toBe('DUD');
    expect(starsLabel(75)).toBe('★★★¾');
  });
});

describe('show rating', () => {
  it('weights the main event and punishes talk-heavy flow', () => {
    const goodMain = rateShow([
      { kind: 'match', minutes: 10, rating: 50 }, { kind: 'match', minutes: 10, rating: 50 }, { kind: 'match', minutes: 20, rating: 90 },
    ], 60);
    const badMain = rateShow([
      { kind: 'match', minutes: 20, rating: 90 }, { kind: 'match', minutes: 10, rating: 50 }, { kind: 'match', minutes: 10, rating: 50 },
    ], 60);
    expect(goodMain.rating).toBeGreaterThan(badMain.rating);
    const talky = rateShow([
      { kind: 'promo', minutes: 5, rating: 60 }, { kind: 'promo', minutes: 5, rating: 60 }, { kind: 'promo', minutes: 5, rating: 60 },
      { kind: 'match', minutes: 30, rating: 60 },
    ], 60);
    expect(talky.notes).toContain('Too many talking segments in a row.');
  });
});
