import { describe, expect, it } from 'vitest';
import { Rng, rateMatch, durationCap, softCap, inRingRating, overallRating, toStars, starsLabel, rateShow, REPEAT_PENALTY, MATCH_STYLES } from '../src/engine';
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

  it('duration caps short matches, softly', () => {
    expect(durationCap(3)).toBeLessThan(55);
    expect(durationCap(30)).toBeGreaterThan(100);
    // Untouched well below the cap, never reaches it, monotonic.
    expect(softCap(60, 90)).toBe(60);
    expect(softCap(200, 90)).toBeLessThan(90);
    expect(softCap(88, 90)).toBeGreaterThan(softCap(86, 90));
  });

  it('repeating a match within 3 weeks costs rating', () => {
    const base = { sides: [[archetype('a', 70)], [archetype('b', 70, { alignment: 'heel' })]], matchType: 'singles' as const, minutes: 15, finish: 'clean' as const, chemistry: () => 0 };
    const fresh = mean(Array.from({ length: 200 }, (_, i) => rateMatch(base, new Rng(i)).rating));
    const again = mean(Array.from({ length: 200 }, (_, i) => rateMatch({ ...base, repeat: true }, new Rng(i)).rating));
    expect(fresh - again).toBeCloseTo(REPEAT_PENALTY, 0);
  });

  it('big stages lift matches and only they can produce instant classics', () => {
    const s = SCENARIOS[0];
    const run = (atmosphere: number) => Array.from({ length: 400 }, (_, i) =>
      rateMatch({ sides: [[s.a], [s.b]], matchType: 'singles', minutes: 25, finish: 'clean', feudHeat: 80, atmosphere, chemistry: () => 0 }, new Rng(i)));
    const tv = run(0);
    const flagship = run(15);
    expect(mean(flagship.map((r) => r.rating))).toBeGreaterThan(mean(tv.map((r) => r.rating)));
    expect(tv.some((r) => r.breakdown.classic > 0)).toBe(false);
    expect(flagship.some((r) => r.breakdown.classic > 0)).toBe(true);
  });

  it('sports entertainment style weights the crowd more', () => {
    const base = { sides: [[archetype('a', 45, { pop: 90 })], [archetype('b', 45, { pop: 90, alignment: 'heel' })]], matchType: 'singles' as const, minutes: 15, finish: 'clean' as const, feudHeat: 70, chemistry: () => 0 };
    const wr = rateMatch(base, new Rng(1)).rating;
    const se = rateMatch({ ...base, crowdWeight: MATCH_STYLES.entertainment.crowdWeight }, new Rng(1)).rating;
    expect(se).toBeGreaterThan(wr);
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

describe('rematches', () => {
  it('hurt less as time passes and less when there is a story', async () => {
    const { repeatWeight } = await import('../src/engine');
    expect(repeatWeight(7, false)).toBe(1);
    expect(repeatWeight(14, false)).toBeCloseTo(0.5);
    expect(repeatWeight(20, false)).toBeLessThan(0.1);
    expect(repeatWeight(21, false)).toBe(0);
    expect(repeatWeight(7, true)).toBe(0.5);
    expect(repeatWeight(undefined, false)).toBe(0);
  });
});
