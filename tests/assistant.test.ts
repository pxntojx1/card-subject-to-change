import { describe, expect, it } from 'vitest';
import { createGame, goOnHoliday, setDuty, standingDuties, advanceDays, contractForTemplate } from '../src/engine';

const mine = (w: ReturnType<typeof createGame>) => Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired);

describe('assistant', () => {
  it('re-signs wrestlers whose deals run out while you are on holiday', () => {
    const world = createGame({ seed: 11 });
    const roster = mine(world);
    // Every deal ends in ten days.
    for (const w of roster) w.contract!.endDay = world.day + 10;
    goOnHoliday(world, world.day + 28);
    expect(mine(world).length).toBeGreaterThanOrEqual(roster.length - Math.ceil(roster.length * 0.2));
    expect(world.inbox.find((m) => m.title === 'Back from holiday')!.body).toContain('Re-signed');
  });

  it('finds a network for a show that lost its TV deal', () => {
    const world = createGame({ seed: 12 });
    const p = world.promotions[world.playerPromotionId];
    const show = p.shows.find((s) => s.kind === 'weekly_tv' && contractForTemplate(world, s.id))!;
    const c = contractForTemplate(world, show.id)!;
    c.endDay = world.day; // the deal is over
    goOnHoliday(world, world.day + 21);
    expect(contractForTemplate(world, show.id)).toBeDefined();
  });

  it('only does the jobs handed over in Settings', () => {
    const world = createGame({ seed: 13 });
    expect(standingDuties(world).size).toBe(0);
    setDuty(world, 'contracts', true);
    const w = mine(world)[0];
    w.contract!.endDay = world.day + 10;
    advanceDays(world, 3, { autoBookPlayer: true });
    expect(w.contract?.endDay).toBeGreaterThan(world.day + 300);
    expect(world.inbox.some((m) => m.title === `Assistant re-signed ${w.name}`)).toBe(true);
  });
});
