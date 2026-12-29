import { describe, expect, it } from 'vitest';
import {
  createGame, advanceDay, advanceDays, weekday, eventsOn, acceptTvOffer, dealOf, importDatabase, startWorld,
} from '../src/engine';

describe('calendar and schedule', () => {
  const world = createGame({ seed: 11 });

  it('schedules weekly TV on its weekday', () => {
    const p = world.promotions.p_wes;
    const monday = p.shows.find((s) => s.name === 'WES Monday Mayhem')!;
    const evs = Object.values(world.events).filter((e) => e.templateId === monday.id);
    expect(evs.length).toBeGreaterThanOrEqual(7);
    for (const e of evs) expect(weekday(world.startDate, e.day)).toBe(1);
  });

  it('puts monthly specials on the last chosen weekday of the month', () => {
    const specials = Object.values(world.events).filter((e) => e.templateId === 'p_wes_special');
    expect(specials.length).toBeGreaterThan(0);
    for (const e of specials) {
      expect(weekday(world.startDate, e.day)).toBe(0);
      expect(weekday(world.startDate, e.day + 7)).toBe(0);
      const d = new Date(Date.parse(`${world.startDate}T00:00:00Z`) + (e.day + 7) * 86400000);
      expect(d.getUTCDate()).toBeLessThanOrEqual(7); // next Sunday is in the next month
    }
  });

  it('flagship replaces the monthly special that month', () => {
    const w = createGame({ seed: 12 });
    advanceDays(w, 120, { autoBookPlayer: true });
    const flag = Object.values(w.events).find((e) => e.templateId === 'p_wes_flagship')!;
    expect(flag).toBeDefined();
    expect(eventsOn(w, flag.day).filter((e) => e.promotionId === 'p_wes')).toHaveLength(1);
  });
});

describe('day loop', () => {
  it('stops when the player has an unbooked show today', () => {
    const w = createGame({ seed: 5 });
    let res = advanceDay(w);
    let guard = 0;
    while (res.status === 'advanced' && guard++ < 14) res = advanceDay(w);
    expect(res.status).toBe('needs_booking');
    if (res.status === 'needs_booking') expect(w.events[res.eventId].promotionId).toBe(w.playerPromotionId);
  });

  it('is deterministic for a given seed', () => {
    const a = createGame({ seed: 99 });
    const b = createGame({ seed: 99 });
    advanceDays(a, 60, { autoBookPlayer: true });
    advanceDays(b, 60, { autoBookPlayer: true });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('pays TV fees, records ratings and produces renewal offers', () => {
    const w = createGame({ seed: 21 });
    const contract = Object.values(w.tvContracts).find((c) => c.promotionId === w.playerPromotionId)!;
    advanceDays(w, contract.endDay - 20, { autoBookPlayer: true });
    expect(contract.history.length).toBeGreaterThan(0);
    const offer = Object.values(w.tvOffers).find((o) => o.promotionId === contract.promotionId && o.covers === contract.covers);
    if (offer) {
      acceptTvOffer(w, offer.id);
      advanceDays(w, 30, { autoBookPlayer: true });
      expect(dealOf(w, contract.promotionId, contract.covers)).toBeDefined();
    } else {
      expect(w.inbox.some((m) => m.title.includes('will not renew'))).toBe(true);
    }
  });
});

describe('storylines', () => {
  it('feuds come from the storyline planner, build on TV and end on specials', () => {
    const w = createGame({ seed: 8 });
    advanceDays(w, 40, { autoBookPlayer: true });
    const feuds = Object.values(w.feuds).filter((f) => f.promotionId === 'p_wes');
    // No feud explosion: a handful per month, not one per match.
    expect(feuds.length).toBeLessThan(20);
    const special = Object.values(w.events).find((e) => e.templateId === 'p_wes_special' && e.result)!;
    const blowoffs = feuds.filter((f) => f.endedDay === special.day);
    expect(blowoffs.length).toBeGreaterThan(0);
    expect(Math.max(...blowoffs.map((f) => f.heat))).toBeGreaterThan(50);
  });
});

describe('custom database import', () => {
  it('builds a playable world from a tiny file', () => {
    const res = importDatabase({
      promotions: [
        { name: 'Test Pro', abbr: 'TP', size: 'regional', homeRegion: 'mexico', popularity: 40,
          shows: [{ name: 'TP Weekly', day: 'friday', network: 'Canal Estrella', feePerEpisode: 20000 },
                  { name: 'TP Big One', kind: 'special', day: 'sunday' }],
          titles: [{ name: 'TP Title', holder: 'El Test' }] },
      ],
      wrestlers: [
        { name: 'El Test', promotion: 'TP', level: 70, popularity: 60, style: 'highflyer' },
        ...Array.from({ length: 11 }, (_, i) => ({ name: `Worker ${i}`, promotion: 'TP' })),
      ],
    });
    expect(res.errors).toEqual([]);
    const w = startWorld(res.world!);
    expect(Object.values(w.titles)[0].holderIds).toHaveLength(1);
    advanceDays(w, 30, { autoBookPlayer: true });
    expect(Object.values(w.events).some((e) => e.result)).toBe(true);
  });

  it('loads the bundled example database', async () => {
    const { readFileSync } = await import('node:fs');
    const res = importDatabase(JSON.parse(readFileSync('examples/custom-database.json', 'utf8')));
    expect(res.errors).toEqual([]);
    expect(res.world!.promotions[res.world!.playerPromotionId].abbr).toBe('IWL');
  });

  it('reports readable errors', () => {
    const res = importDatabase({ promotions: [] });
    expect(res.errors[0]).toMatch(/promotions/);
  });
});
