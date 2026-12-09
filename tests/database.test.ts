import { describe, expect, it } from 'vitest';
import { isDeepStrictEqual } from 'node:util';
import { ROSTER_SEED, createGame, defaultDatabase, defaultWorld, exportDatabase, generateWorld, importDatabase } from '../src/engine';
import { ensurePeople } from '../src/engine/people';

describe('world database (data/world)', () => {
  it('matches the generated roster it was exported from', () => {
    const a = generateWorld({ seed: 5, rosterSeed: ROSTER_SEED });
    const b = defaultWorld({ seed: 5 });
    ensurePeople(a);
    ensurePeople(b);
    for (const k of ['wrestlers', 'promotions', 'networks', 'tvContracts', 'titles', 'nextId', 'rngState'] as const) {
      expect(isDeepStrictEqual(a[k], b[k]), k).toBe(true);
    }
  });

  it('survives an export and re-import unchanged', () => {
    const w = defaultWorld({ seed: 9 });
    ensurePeople(w);
    const res = importDatabase(JSON.parse(JSON.stringify(exportDatabase(w))), 9);
    expect(res.errors).toEqual([]);
    ensurePeople(res.world!);
    expect(isDeepStrictEqual(res.world!.wrestlers, w.wrestlers)).toBe(true);
    expect(isDeepStrictEqual(res.world!.titles, w.titles)).toBe(true);
    expect(isDeepStrictEqual(res.world!.tvContracts, w.tvContracts)).toBe(true);
  });

  it('starts a playable game from the data files', () => {
    const w = createGame({ seed: 3 });
    expect(w.playerPromotionId).toBe('p_anw');
    expect(Object.values(w.wrestlers).filter((x) => !x.legend).length).toBe((defaultDatabase().wrestlers as unknown[]).length);
    expect(Object.keys(w.events).length).toBeGreaterThan(0);
  });
});

describe('mods (extends: default)', () => {
  it('edits, adds and removes on top of the built-in world', () => {
    const res = importDatabase({
      extends: 'default',
      remove: { promotions: ['PRWW'] },
      promotions: [{ abbr: 'ANW', name: 'Southern Thunder Wrestling', money: 2_000_000 }],
      wrestlers: [
        { id: 'w1', name: 'Renamed Star', attrs: { mic: 99 } },
        { name: 'Brand New Guy', promotion: 'ANW', level: 60, birthDate: '2001-05-05', contract: { salary: 900, ends: '2028-01-01' } },
      ],
    }, 1);
    expect(res.errors).toEqual([]);
    const w = res.world!;
    expect(w.promotions.p_prww).toBeUndefined();
    expect(w.promotions.p_anw.name).toBe('Southern Thunder Wrestling');
    expect(w.promotions.p_anw.money).toBe(2_000_000);
    expect(w.promotions.p_anw.shows.length).toBeGreaterThan(0);
    expect(w.wrestlers.w1.name).toBe('Renamed Star');
    expect(w.wrestlers.w1.attrs.mic).toBe(99);
    // Other attributes keep their built-in values.
    const base = defaultWorld({ seed: 1 });
    expect(w.wrestlers.w1.attrs.aerial).toBe(base.wrestlers.w1.attrs.aerial);
    const fresh = Object.values(w.wrestlers).find((x) => x.name === 'Brand New Guy')!;
    expect(fresh.contract?.promotionId).toBe('p_anw');
    expect(fresh.contract?.amount).toBe(900);
    expect(Number(fresh.id.slice(1))).toBeGreaterThanOrEqual(base.nextId);
    // PRWW's wrestlers are free agents now.
    expect(res.warnings.some((x) => x.includes('unknown promotion "p_prww"'))).toBe(true);
  });

  it('reports bad data with its path', () => {
    const res = importDatabase({ extends: 'default', wrestlers: [{ id: 'w2', name: 'X', attrs: { mic: 140 } }] }, 1);
    expect(res.errors[0]).toMatch(/^wrestlers\.\d+\.attrs\.mic/);
  });
});
