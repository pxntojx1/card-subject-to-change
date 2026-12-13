import { describe, expect, it } from 'vitest';
import { advanceDays, createGame, createTournament, forfeitMatch, nextPlayerShow, readyMatches, seedOrder, tournamentSegment, type Tournament } from '../src/engine';

describe('tournaments', () => {
  it('seeds so the top two can only meet in the final', () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it('runs a bracket over shows and crowns a winner', () => {
    const w = createGame({ seed: 9 });
    const roster = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.injuredUntil).slice(0, 4);
    const t = createTournament(w, { name: 'Cup', matchType: 'singles', entrants: roster.map((x) => [x.id]), seeded: true }) as Tournament;
    expect(typeof t).toBe('object');
    expect(readyMatches(w, w.playerPromotionId)).toHaveLength(2);
    // Book both semifinals on the next show, the first one's winner as side 0.
    const ev = nextPlayerShow(w)!;
    ev.card = readyMatches(w, w.playerPromotionId).map(({ round, slot }) => tournamentSegment(w, t, round, slot));
    expect(readyMatches(w, w.playerPromotionId)).toHaveLength(0);
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    expect(t.rounds[0].every((m) => m.winner === 0)).toBe(true);
    expect(t.rounds[1][0].sides.every((s) => s)).toBe(true);
    // The final: someone can't make it.
    expect(forfeitMatch(w, t.id, 1, 0, 1)).toBe('');
    expect(t.winner).toEqual(t.rounds[1][0].sides[1]);
    expect(t.endedDay).toBe(w.day);
  });

  it('refuses a bracket of the wrong size', () => {
    const w = createGame({ seed: 9 });
    const ids = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId).slice(0, 5).map((x) => [x.id]);
    expect(createTournament(w, { name: 'Cup', matchType: 'singles', entrants: ids, seeded: true })).toMatch(/4, 8, 16/);
  });
});
