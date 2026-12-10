import { describe, expect, it } from 'vitest';
import {
  createGame, advanceDay, newMatch, newTalk, retypeMatch, cardIssues, estimateCard, startFeud, upcomingEvents,
  availableRoster, type MatchSegment,
} from '../src/engine';

function setup() {
  const world = createGame({ seed: 31 });
  const ev = upcomingEvents(world, world.playerPromotionId, 14)[0];
  const roster = availableRoster(world, world.playerPromotionId).filter((w) => !Object.values(world.titles).some((t) => t.holderIds.includes(w.id)));
  return { world, ev, roster };
}

describe('booking a card', () => {
  it('flags empty and double-booked cards as errors', () => {
    const { world, ev, roster } = setup();
    expect(cardIssues(world, ev, []).some((i) => i.level === 'error')).toBe(true);
    const a = newMatch(world);
    a.sides = [[roster[0].id], [roster[1].id]];
    const b = newMatch(world);
    b.sides = [[roster[0].id], [roster[2].id]];
    const errors = cardIssues(world, ev, [a, b]).filter((i) => i.level === 'error');
    expect(errors.some((e) => e.text.includes('more than one match'))).toBe(true);
  });

  it('requires the champion in a title match', () => {
    const { world, ev, roster } = setup();
    const title = Object.values(world.titles).find((t) => t.promotionId === world.playerPromotionId)!;
    const m = newMatch(world);
    m.sides = [[roster[0].id], [roster[1].id]];
    m.titleId = title.id;
    expect(cardIssues(world, ev, [m]).some((i) => i.text.includes('is not in this match'))).toBe(true);
  });

  it('estimates segments and the show without touching the world', () => {
    const { world, ev, roster } = setup();
    const before = JSON.stringify(world);
    const m = newMatch(world);
    m.sides = [[roster[0].id], [roster[1].id]];
    m.minutes = 12;
    const p = newTalk(world, 'promo');
    p.participants = [roster[2].id];
    const afterNew = JSON.stringify(world);
    const est = estimateCard(world, ev, [p, m]);
    expect(est.segments.every((s) => s && s.rating > 0 && s.low <= s.rating && s.rating <= s.high)).toBe(true);
    expect(est.show!.rating).toBeGreaterThan(0);
    expect(est.used).toBe(19); // 12 + 2 entrance + 5 promo
    expect(JSON.stringify(world)).toBe(afterNew);
    expect(afterNew).not.toBe(before); // only newId counters moved
  });

  it('keeps wrestlers when the match type changes', () => {
    const { world, roster } = setup();
    const m: MatchSegment = { ...newMatch(world, 'fatal_four_way'), sides: roster.slice(0, 4).map((w) => [w.id]) };
    const singles = retypeMatch(m, 'singles');
    expect(singles.sides).toHaveLength(2);
    expect(singles.sides.flat().sort()).toEqual(roster.slice(0, 4).map((w) => w.id).sort());
  });

  it('runs a manually booked show and feeds the player feud', () => {
    const { world, ev, roster } = setup();
    const f = startFeud(world, world.playerPromotionId, [roster[0].id], [roster[1].id]);
    const promo = newTalk(world, 'promo');
    promo.participants = [roster[0].id];
    promo.feudId = f.id;
    const m = newMatch(world);
    m.sides = [[roster[2].id], [roster[3].id]];
    m.minutes = 15;
    ev.card = [promo, m];
    let guard = 0;
    while (!ev.result && guard++ < 14) advanceDay(world);
    expect(ev.result).toBeDefined();
    expect(world.feuds[f.id].heat).toBeGreaterThan(20);
  });
});
