import { describe, expect, it } from 'vitest';
import {
  MOVES, changeFinisher, endsInAFall, howEffect, howItEnds, movesOf, newMatch, createGame, Rng, runEvent, startFeud, worksFor, moveFit, estimateSegment,
  type HowItEnds, type MatchSegment, type ScheduledEvent, type World, type Wrestler,
} from '../src/engine';

const top = (w: Wrestler) => Math.max(...Object.values(w.popularity));

function setup(seed: number) {
  const world = createGame({ seed });
  const me = world.playerPromotionId;
  const men = Object.values(world.wrestlers).filter((w) => worksFor(w, me) && w.gender === 'male' && w.injuredUntil === undefined)
    .sort((a, b) => top(b) - top(a));
  const ev = Object.values(world.events).filter((e) => e.promotionId === me && !e.result).sort((a, b) => a.day - b.day)[0];
  return { world, ev, a: men[0], b: men[1] };
}

const match = (world: World, a: Wrestler, b: Wrestler, how?: HowItEnds): MatchSegment => ({ ...newMatch(world), sides: [[a.id], [b.id]], winner: 0, finish: 'clean', minutes: 12, ...(how ? { how } : {}) });
const run = (world: World, ev: ScheduledEvent, seg: MatchSegment) => { ev.card = [seg]; world.day = ev.day; runEvent(world, ev, new Rng(1)); return ev.result!.segments[0]; };

describe('finishers', () => {
  it('everybody has two real moves, always the same ones, and nothing is stored until something happens', () => {
    const { world } = setup(1);
    for (const w of Object.values(world.wrestlers)) {
      const m = movesOf(world, w);
      expect(MOVES[m.finisher.move]).toBeDefined();
      expect(MOVES[m.signature.move]).toBeDefined();
      expect(m.finisher.move).not.toBe(m.signature.move);
      expect(m.finisher.name.length).toBeGreaterThan(2);
      expect(m.belief).toBeGreaterThanOrEqual(5);
      expect(m.belief).toBeLessThanOrEqual(100);
      expect(movesOf(world, w)).toEqual(m);
      expect(w.moves).toBeUndefined();
    }
  });

  it('ending matches builds belief, a kick-out spends it', () => {
    const one = setup(2);
    const before = movesOf(one.world, one.a).belief;
    run(one.world, one.ev, match(one.world, one.a, one.b));
    expect(one.a.moves!.belief).toBeGreaterThan(before);
    expect(one.a.moves!.wins).toBe(1);

    const two = setup(2);
    run(two.world, two.ev, match(two.world, two.a, two.b, 'kickout'));
    expect(two.a.moves!.belief).toBeLessThan(before);
    expect(two.a.moves!.kickouts).toBe(1);
  });

  it('a kick-out is worth more the more the crowd believes, and less against a nobody', () => {
    const { world, ev, a, b } = setup(3);
    const seg = match(world, a, b, 'kickout');
    a.moves = { ...movesOf(world, a), belief: 90 };
    const loud = howEffect(world, ev, seg, true).bonus;
    a.moves.belief = 40;
    const quiet = howEffect(world, ev, seg, true).bonus;
    expect(loud).toBeGreaterThan(quiet + 1.5);
    a.moves.belief = 90;
    for (const r of Object.keys(b.popularity)) { b.popularity[r as keyof typeof b.popularity] = 1; a.popularity[r as keyof typeof b.popularity] = 60; }
    expect(howEffect(world, ev, seg, true).bonus).toBeLessThan(loud);
  });

  it('a roll-up protects the loser and a stolen finisher heats up the feud', () => {
    const { world, ev, a, b } = setup(4);
    expect(howEffect(world, ev, match(world, a, b, 'rollup'), false).lossShare).toBeLessThan(0.5);
    const cold = howEffect(world, ev, match(world, a, b, 'stolen'), false);
    const f = startFeud(world, ev.promotionId, [a.id], [b.id]);
    f.heat = 60;
    const hot = howEffect(world, ev, { ...match(world, a, b, 'stolen'), feudId: f.id }, false);
    expect(cold.bonus).toBeLessThan(0);
    expect(hot.bonus).toBeGreaterThan(1);
    expect(hot.heat).toBeGreaterThan(0);
  });

  it('only matches that end in a fall have a choice', () => {
    const { world, a, b } = setup(5);
    const seg = match(world, a, b, 'kickout');
    expect(howItEnds(seg)).toBe('kickout');
    expect(endsInAFall({ ...seg, finish: 'dq' })).toBe(false);
    expect(endsInAFall({ ...seg, matchType: 'ladder' })).toBe(false);
    expect(endsInAFall({ ...seg, finish: 'draw', winner: null })).toBe(false);
    expect(howItEnds({ ...seg, finish: 'squash' })).toBe('finisher');
  });

  it('a new move starts over, a new name does not', () => {
    const { world, a } = setup(6);
    const m = movesOf(world, a);
    const other = Object.keys(MOVES).find((k) => k !== m.finisher.move)!;
    expect(changeFinisher(world, a, 'Closing Bell', m.finisher.move)).toBe('');
    expect(a.moves).toMatchObject({ belief: m.belief, finisher: { name: 'Closing Bell' } });
    expect(changeFinisher(world, a, '  ', other)).not.toBe('');
    expect(changeFinisher(world, a, 'Second Bell', other)).toBe('');
    expect(a.moves!.belief).toBeLessThan(m.belief);
    expect(moveFit(a, other)).toBeGreaterThan(0);
  });

  it('the estimate knows how the match ends', () => {
    const { world, ev, a, b } = setup(7);
    a.moves = { ...movesOf(world, a), belief: 90 };
    const plain = estimateSegment(world, ev, match(world, a, b, 'rollup'), true)!.rating;
    const loud = estimateSegment(world, ev, match(world, a, b, 'kickout'), true)!.rating;
    expect(loud).toBeGreaterThan(plain);
  });
});

describe('the story of a match', () => {
  it('tells what was booked, with nothing left unfilled, on every kind of ending', () => {
    const cases: Partial<MatchSegment>[] = [
      {}, { how: 'kickout' }, { how: 'rollup' }, { how: 'stolen' }, { finish: 'squash' }, { finish: 'cheating' }, { finish: 'interference' }, { finish: 'dq' }, { finish: 'countout' },
      { finish: 'draw', winner: null }, { finish: 'no_contest', winner: null }, { matchType: 'ladder' }, { matchType: 'last_man_standing' }, { matchType: 'i_quit' }, { matchType: 'tables' }, { matchType: 'casket' }, { matchType: 'street_fight' },
    ];
    cases.forEach((c, i) => {
      const { world, ev, a, b } = setup(20 + i);
      const r = run(world, ev, { ...match(world, a, b), ...c });
      expect(r.match!.length, JSON.stringify(c)).toBe(c.finish === 'squash' ? 2 : 3);
      for (const beat of r.match!) {
        expect(beat.text).not.toMatch(/[{}]|undefined| {2}|^ /);
        expect(beat.who.length && beat.on.length).toBeTruthy();
      }
      if (c.how === 'kickout') expect(['kickout', 'escape']).toContain(r.match![1].id);
      if (c.how === 'stolen') expect(r.match![2].text).toContain(movesOf(world, b).finisher.name);
      if (c.how === 'rollup') expect(r.match![2].id).toBe('rollup');
    });
  });
});
