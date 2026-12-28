import { describe, expect, it } from 'vitest';
import {
  Rng, advanceDays, bookPending, cardIssues, createGame, estimateSegment, newMatch, nextPlayerShow, postponePending, runEvent, toDoList, worksFor, type World,
} from '../src/engine';

const roster = (w: World) => Object.values(w.wrestlers).filter((x) => worksFor(x, w.playerPromotionId) && !x.retired && !x.managerOnly && x.gender === 'male' && x.injuredUntil === undefined);

function promise(w: World) {
  const [a, b] = roster(w);
  w.pendingMatches = [{ id: 'p1', promotionId: w.playerPromotionId, sides: [[a.id], [b.id]], feudId: undefined, big: false, day: w.day }];
  return { a, b };
}

describe('matches the fans were promised', () => {
  it('a postponed match is on the to-do list until it is booked, and again if it comes off the card', () => {
    const w = createGame({ seed: 7 });
    const { a, b } = promise(w);
    postponePending(w, 'p1');
    const listed = () => toDoList(w).some((t) => t.kind === 'match' && t.text.includes(a.name) && t.text.includes(b.name));
    expect(listed()).toBe(true);
    const ev = nextPlayerShow(w)!;
    bookPending(w, 'p1', ev);
    expect(ev.card!.some((s) => s.kind === 'match' && [a.id, b.id].every((id) => s.sides.flat().includes(id)))).toBe(true);
    expect(listed()).toBe(false);
    ev.card = [];
    expect(listed()).toBe(true);
  });

  it('running the match keeps the promise', () => {
    const w = createGame({ seed: 7 });
    promise(w);
    const ev = nextPlayerShow(w)!;
    bookPending(w, 'p1', ev);
    w.day = ev.day;
    runEvent(w, ev, new Rng(1));
    expect(w.pendingMatches).toEqual([]);
  });

  it('an injury buys time; an ordinary miss costs trust', () => {
    const w = createGame({ seed: 7 });
    const { a } = promise(w);
    w.pendingMatches![0].deadline = w.day;
    a.injuredUntil = w.day + 30;
    advanceDays(w, 2, { autoBookPlayer: true });
    expect(w.pendingMatches![0].deadline).toBeGreaterThan(w.day + 30);
    a.injuredUntil = undefined;
    w.pendingMatches![0].deadline = w.day - 1;
    for (const e of Object.values(w.events)) if (!e.result) e.card = [];
    advanceDays(w, 1, {});
    expect(w.pendingMatches).toEqual([]);
    expect(w.inbox.some((m) => m.title === 'The fans feel cheated')).toBe(true);
  });
});

describe('draws', () => {
  it("don't ask for a winner, and a champion who draws keeps the title with a defense", () => {
    const w = createGame({ seed: 9 });
    const ev = nextPlayerShow(w)!;
    const t = Object.values(w.titles).find((x) => x.promotionId === w.playerPromotionId && x.division !== 'tag' && x.holderIds.length === 1 && w.wrestlers[x.holderIds[0]].gender === 'male')!;
    const champ = t.holderIds[0];
    const other = roster(w).find((x) => x.id !== champ)!;
    const m = { ...newMatch(w), sides: [[champ], [other.id]], titleId: t.id, finish: 'draw' as const, winner: null };
    ev.card = [m];
    expect(cardIssues(w, ev, [m]).some((i) => i.text.startsWith('No winner'))).toBe(false);
    const before = t.history[t.history.length - 1].defenses;
    w.day = ev.day;
    runEvent(w, ev, new Rng(2));
    expect(t.holderIds).toEqual([champ]);
    expect(t.history[t.history.length - 1].defenses).toBe(before + 1);
  });
});

describe('match estimates', () => {
  it('count a run-in', () => {
    const w = createGame({ seed: 9 });
    const ev = nextPlayerShow(w)!;
    const [a, b, c] = roster(w);
    w.promotions[w.playerPromotionId].taste!.story = 95;
    const m = { ...newMatch(w), sides: [[a.id], [b.id]], winner: 0 };
    const plain = estimateSegment(w, ev, m, false)!.rating;
    const helped = estimateSegment(w, ev, { ...m, runIns: [{ id: c.id, side: 0 }] }, false)!.rating;
    expect(helped).toBeGreaterThan(plain);
    expect(w.feuds).toEqual(createGame({ seed: 9 }).feuds);
  });
});
