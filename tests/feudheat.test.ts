import { describe, expect, it } from 'vitest';
import { advanceDays, createGame, findFeud, newMatch, nextPlayerShow, type World } from '../src/engine';

const free = (w: World) => Object.values(w.wrestlers)
  .filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired && (x.injuredUntil ?? -1) < w.day)
  .filter((x) => !Object.values(w.titles).some((t) => t.holderIds.includes(x.id)))
  .filter((x) => !Object.values(w.feuds).some((f) => !f.endedDay && [...f.sideA, ...f.sideB].includes(x.id)));

function setup(seed: number) {
  const w = createGame({ seed });
  const ev = nextPlayerShow(w)!;
  const [a, b, c, d, e] = free(w);
  return { w, ev, a, b, c, d, e };
}

describe('more feud heat', () => {
  it('a run-in on a rival heats their feud', () => {
    const { w, ev, a, b, c } = setup(11);
    const f = { id: 'fx', promotionId: w.playerPromotionId, sideA: [c.id], sideB: [b.id], heat: 30, startDay: w.day };
    w.feuds.fx = f;
    const m = newMatch(w);
    m.sides = [[a.id], [b.id]];
    m.winner = 0;
    m.runIns = [{ id: c.id, side: 0 }];
    ev.card = [m];
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    // At most one week of cooling (x0.9) can have run on top of the run-in's +7.
    expect(w.feuds.fx.heat).toBeGreaterThanOrEqual((30 + 7) * 0.9 - 0.2);
    const res = w.events[ev.id].result!.segments[0];
    expect(res.notes.some((n) => n.includes('heats up'))).toBe(true);
  });

  it('a run-in with no feud starts one', () => {
    const { w, ev, a, b, c } = setup(12);
    const m = newMatch(w);
    m.sides = [[a.id], [b.id]];
    m.winner = 1;
    m.runIns = [{ id: c.id, side: 1 }];
    ev.card = [m];
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    expect(findFeud(w, [c.id], [a.id])).toBeTruthy();
  });

  it('rivals in the same match heat their feud, even as partners', () => {
    const { w, ev, a, b, c, d } = setup(13);
    w.feuds.fx = { id: 'fx', promotionId: w.playerPromotionId, sideA: [a.id], sideB: [b.id], heat: 30, startDay: w.day };
    const m = newMatch(w);
    m.matchType = 'tag';
    m.sides = [[a.id, b.id], [c.id, d.id]];
    m.winner = 0;
    ev.card = [m];
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    const res = w.events[ev.id].result!.segments[0];
    expect(res.notes.some((n) => n.includes('team up'))).toBe(true);
  });
});
