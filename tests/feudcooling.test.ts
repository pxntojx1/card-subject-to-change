import { describe, expect, it } from 'vitest';
import { advanceDay, createGame, daysLeft, type World } from '../src/engine';
import { eventsOf, removeEvent } from '../src/engine/eventindex';
import { startStoryline, storyIdeas, type Storyline } from '../src/engine/storylines';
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
