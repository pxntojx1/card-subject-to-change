import { describe, expect, it } from 'vitest';
import { Rng, advanceDays, cardIssues, createGame, drawWinner, newMatch, nextPlayerShow, randomWinnerOdds, type MatchSegment } from '../src/engine';

describe('random winner', () => {
  it('odds add up to one and favour the bigger star', () => {
    const w = createGame({ seed: 21 });
    const region = w.promotions[w.playerPromotionId].homeRegion;
    const ws = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired)
      .sort((a, b) => b.popularity[region] - a.popularity[region]);
    const m = newMatch(w);
    m.sides = [[ws[0].id], [ws[ws.length - 1].id]];
    const odds = randomWinnerOdds(w, m, region);
    expect(odds[0] + odds[1]).toBeCloseTo(1);
    expect(odds[0]).toBeGreaterThan(odds[1]);
    const rng = new Rng(3);
    const wins = Array.from({ length: 400 }, () => drawWinner(w, m, region, rng)).filter((x) => x === 1).length;
    expect(wins).toBeGreaterThan(0);
    expect(wins).toBeLessThan(200);
  });

  it('the show draws the winner and the card needs no winner picked', () => {
    const w = createGame({ seed: 22 });
    const ev = nextPlayerShow(w)!;
    const ws = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired && (x.injuredUntil ?? -1) < w.day);
    const m = newMatch(w);
    m.sides = [[ws[0].id], [ws[1].id]];
    m.randomWinner = true;
    m.winner = null;
    m.finish = 'clean';
    ev.card = [m];
    expect(cardIssues(w, ev, ev.card).some((i) => i.segmentId === m.id && i.level === 'error')).toBe(false);
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    const played = w.events[ev.id].card!.find((s) => s.id === m.id) as MatchSegment;
    expect([0, 1]).toContain(played.winner);
  });
});
