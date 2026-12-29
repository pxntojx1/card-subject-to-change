import { describe, expect, it } from 'vitest';
import { advanceDay, createGame, daysLeft, type World } from '../src/engine';
import { eventsOf, removeEvent } from '../src/engine/eventindex';
import { startStoryline, storyIdeas, type Storyline } from '../src/engine/storylines';
import { coolFeuds } from '../src/engine/feudheat';
import { postponePending } from '../src/engine/segments';

/** Two of the player's wrestlers in a feud nothing else touches. */
function setup(seed: number) {
  const w = createGame({ seed });
  const pid = w.playerPromotionId;
  const [a, b] = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === pid && !x.retired);
  w.feuds = { fx: { id: 'fx', promotionId: pid, sideA: [a.id], sideB: [b.id], heat: 50, startDay: w.day } };
  return { w, pid, a, b };
}
/** Days pass with every show of the player's cancelled. */
function idle(w: World, days: number) {
  for (let i = 0; i < days; i++) {
    for (const e of [...eventsOf(w, w.playerPromotionId)]) if (!e.result && e.day <= w.day + 1) removeEvent(w, e);
    advanceDay(w, { autoBookPlayer: true });
  }
}

describe('feuds with no show to be on', () => {
  it('keep their heat', () => {
    const { w } = setup(3);
    idle(w, 28);
    expect(w.feuds.fx.endedDay).toBeUndefined();
    expect(w.feuds.fx.heat).toBe(50);
  });

  it('cool off when a show leaves them out', () => {
    const { w, pid, a, b } = setup(3);
    // Out of the building, so nobody books them.
    a.injuredUntil = b.injuredUntil = w.day + 60;
    let ran = 0;
    for (let i = 0; i < 28; i++) advanceDay(w, { autoBookPlayer: true });
    ran = eventsOf(w, pid).filter((e) => e.result).length;
    expect(ran).toBeGreaterThan(0);
    expect(w.feuds.fx.heat).toBeLessThan(50);
  });

  it('never lose heat on a day without a show, whatever ran that week', () => {
    const { w, pid, a, b } = setup(3);
    a.injuredUntil = b.injuredUntil = w.day + 200;
    let drops = 0;
    for (let i = 0; i < 90; i++) {
      // Only the monthly special is left on the calendar.
      for (const e of [...eventsOf(w, pid)]) if (!e.result && e.kind !== 'special' && e.day <= w.day + 8) removeEvent(w, e);
      const heat = w.feuds.fx.heat;
      const show = eventsOf(w, pid).some((e) => e.day === w.day);
      advanceDay(w, { autoBookPlayer: true });
      if (w.feuds.fx.heat < heat) { drops++; expect(show).toBe(true); }
    }
    expect(drops).toBe(3);
    expect(w.inbox.some((m) => /left out of the show lost heat/.test(m.body))).toBe(true);
  });

  it('keep it on a show they are part of', () => {
    const { w, pid, a, b } = setup(3);
    const ev = eventsOf(w, pid).find((e) => e.kind !== 'house_show')!;
    ev.result = { rating: 50 } as never;
    w.day = 30;
    ev.card = [{ kind: 'match', id: 'x', sides: [[a.id], ['z']], runIns: [{ id: b.id, side: 1 }] } as never];
    coolFeuds(w, ev);
    expect(w.feuds.fx.heat).toBe(50);
    w.day += 7;
    ev.card = [{ kind: 'match', id: 'x', sides: [[a.id], ['z']] } as never];
    coolFeuds(w, ev);
    expect(w.feuds.fx.heat).toBe(45);
    // A second show the same week takes nothing more.
    w.day += 3;
    coolFeuds(w, ev);
    expect(w.feuds.fx.heat).toBe(45);
  });

  it('are not hurt by a promised match with nowhere to put it', () => {
    const { w, pid, a, b } = setup(5);
    w.pendingMatches = [{ id: 'p1', promotionId: pid, sides: [[a.id], [b.id]], feudId: 'fx', big: false, day: w.day }];
    postponePending(w, 'p1');
    idle(w, 40);
    expect(w.pendingMatches).toHaveLength(1);
    expect(w.feuds.fx.heat).toBe(50);
  });

  it('nor do storylines run out of patience', () => {
    const { w, pid } = setup(7);
    const s = startStoryline(w, pid, storyIdeas(w, pid)[0]) as Storyline;
    const heat = s.heat;
    idle(w, 42);
    expect(s.endedDay).toBeUndefined();
    expect(s.heat).toBe(heat);
    expect(daysLeft(w, s)).toBeGreaterThan(0);
  });
});
