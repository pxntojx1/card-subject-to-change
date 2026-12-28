import { describe, expect, it } from 'vitest';
import {
  advanceDays, attackCast, attackOutlook, cardIssues, castOfCard, createGame, dropFromCards, estimateSegment, findFeud, nextPlayerShow, newMatch, slotMinutes,
  type AttackKind, type MatchSegment, type PostMatchAttack, type World, type Wrestler,
} from '../src/engine';
import { setRelation } from '../src/engine/relationships';
import { applyTemplate, templateFromCard } from '../src/engine/templates';

const free = (w: World) => Object.values(w.wrestlers)
  .filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired && (x.injuredUntil ?? -1) < w.day)
  .filter((x) => !Object.values(w.titles).some((t) => t.holderIds.includes(x.id)))
  .filter((x) => !Object.values(w.teams ?? {}).some((t) => t.memberIds.includes(x.id)))
  .filter((x) => !Object.values(w.feuds).some((f) => !f.endedDay && [...f.sideA, ...f.sideB].includes(x.id)));

function setup(seed: number) {
  const w = createGame({ seed });
  const ev = nextPlayerShow(w)!;
  const [a, b, c, d] = free(w);
  const m = newMatch(w);
  m.sides = [[a.id], [b.id]];
  m.winner = 0;
  return { w, ev, m, a, b, c, d };
}
const run = (x: ReturnType<typeof setup>, card: MatchSegment[] = [x.m]) => {
  x.ev.card = card;
  advanceDays(x.w, x.ev.day - x.w.day + 1, { autoBookPlayer: true });
  return x.w.events[x.ev.id].result!.segments;
};

describe('attacks after a match', () => {
  it('follow the result: the loser goes after the winner, or the other way round', () => {
    const { w, ev, m, a, b } = setup(3);
    m.after = { kind: 'beatdown', from: 'loser' };
    expect(attackCast(w, ev, m)).toMatchObject({ by: [b.id], on: [a.id], save: [], betrayal: false });
    m.winner = 1;
    expect(attackCast(w, ev, m)).toMatchObject({ by: [a.id], on: [b.id] });
    m.after.from = 'winner';
    expect(attackCast(w, ev, m)).toMatchObject({ by: [b.id], on: [a.id] });
  });

  it('start a feud and heat it more than the match alone', () => {
    const plain = setup(5), hit = setup(5);
    run(plain);
    hit.m.after = { kind: 'beatdown', from: 'loser' };
    const [r] = run(hit);
    expect(findFeud(plain.w, [plain.a.id], [plain.b.id])).toBeUndefined();
    const f = findFeud(hit.w, [hit.a.id], [hit.b.id])!;
    expect(f).toBeDefined();
    expect(f.angles?.length).toBe(1);
    expect(r.notes.some((n) => n.startsWith('A new rivalry'))).toBe(true);
    expect(r.notes.some((n) => /^The attack after the match: feud heat \+\d+ \(now \d+\)\.$/.test(n))).toBe(true);
    expect(r.after).toEqual({ end: 'stand_tall', by: [hit.b.id], on: [hit.a.id], save: [] });
    expect(r.match!.map((x) => x.beat)).toEqual(['start', 'turn', 'finish', 'after']);
  });

  it('bring in people from outside the match, and somebody to stop them', () => {
    const x = setup(7);
    x.m.after = { kind: 'beatdown', from: 'pick', by: [x.c.id], on: [x.a.id], save: [x.d.id] };
    const [r] = run(x);
    expect(findFeud(x.w, [x.c.id], [x.a.id])).toBeDefined();
    expect(findFeud(x.w, [x.d.id], [x.c.id])).toBeDefined();
    expect(r.match!.at(-1)).toMatchObject({ beat: 'after', id: 'save', who: [x.c.id], on: [x.a.id], save: [x.d.id] });
    expect(r.popularityChanges[x.c.id]).toBeDefined();
    expect(x.c.lastAppearanceDay).toBe(x.ev.day);
  });

  it('break up a team when it is one partner on the other', () => {
    const x = setup(9);
    const team = { id: 'tt', name: 'Test Pair', kind: 'tag' as const, promotionId: x.w.playerPromotionId, memberIds: [x.a.id, x.c.id], formedDay: 0, chemistry: 50, wins: 0, losses: 0, log: [] };
    (x.w.teams ??= {}).tt = team as never;
    x.m.sides = [[x.a.id, x.c.id], [x.b.id, x.d.id]];
    x.m.after = { kind: 'sneak', from: 'pick', by: [x.c.id], on: [x.a.id] };
    expect(attackCast(x.w, x.ev, x.m)!.betrayal).toBe(true);
    const [r] = run(x);
    expect(x.w.teams!.tt.disbandedDay).toBeDefined();
    expect(r.after!.end).toBe('betray');
    expect(findFeud(x.w, [x.a.id], [x.c.id])).toBeDefined();
  });

  it('let somebody stop a betrayal, and make an enemy doing it', () => {
    const x = setup(9);
    x.w.teams = { ...x.w.teams, tt: { id: 'tt', name: 'Test Pair', kind: 'tag', promotionId: x.w.playerPromotionId, memberIds: [x.a.id, x.c.id], formedDay: 0, chemistry: 50, wins: 0, losses: 0, log: [] } as never };
    x.m.after = { kind: 'beatdown', from: 'pick', by: [x.c.id], on: [x.a.id], save: [x.d.id] };
    const [r] = run(x);
    expect(r.after).toEqual({ end: 'betray', by: [x.c.id], on: [x.a.id], save: [x.d.id] });
    expect(findFeud(x.w, [x.d.id], [x.c.id])).toBeDefined();
    expect(r.match!.at(-1)!.text).toContain(x.d.name);
  });

  it('call it a betrayal only when everyone attacking was close to them', () => {
    const { w, ev, m, a, c, d } = setup(27);
    setRelation(w, a.id, c.id, 60);
    m.after = { kind: 'beatdown', from: 'pick', by: [c.id], on: [a.id] };
    expect(attackCast(w, ev, m)!.betrayal).toBe(true);
    m.after = { kind: 'beatdown', from: 'pick', by: [c.id, d.id], on: [a.id] };
    expect(attackCast(w, ev, m)!.betrayal).toBe(false);
  });

  it('weigh the kinds: a weapon brings the most heat and the most danger', () => {
    const { w, ev, m } = setup(11);
    const see = (kind: AttackKind, more: Partial<PostMatchAttack> = {}) => attackOutlook(w, ev, { ...m, after: { kind, from: 'loser', ...more } }, 60)!;
    expect(see('weapon').heat).toBeGreaterThan(see('beatdown').heat);
    expect(see('weapon').risk).toBeGreaterThan(see('beatdown').risk);
    expect(attackOutlook(w, ev, { ...m, dark: true, after: { kind: 'beatdown', from: 'loser' } }, 60)!.heat).toBeLessThan(see('beatdown').heat);
    for (const k of ['beatdown', 'sneak', 'weapon', 'brawl'] as const) expect(Math.abs(see(k).bonus)).toBeLessThanOrEqual(4);
  });

  it('lose their punch when every match ends in one', () => {
    const { w, ev, m, c, d } = setup(13);
    const other: MatchSegment = { ...newMatch(w), sides: [[c.id], [d.id]], winner: 0, after: { kind: 'beatdown', from: 'loser' } };
    m.after = { kind: 'beatdown', from: 'loser' };
    ev.card = [m];
    const alone = attackOutlook(w, ev, m, 60)!;
    ev.card = [other, m];
    const second = attackOutlook(w, ev, m, 60)!;
    expect(second.heat).toBeLessThan(alone.heat);
    expect(second.bonus).toBeLessThan(alone.bonus);
    expect(second.why.some((x) => x.text.includes('already an attack'))).toBe(true);
  });

  it('take show time and count in the estimate', () => {
    const { w, ev, m, c } = setup(15);
    const before = slotMinutes(m);
    const bare = estimateSegment(w, ev, m, false)!.rating;
    m.after = { kind: 'beatdown', from: 'loser' };
    expect(slotMinutes(m)).toBe(before + 2);
    const bonus = attackOutlook(w, ev, m, 50)!.bonus;
    expect(estimateSegment(w, ev, m, false)!.rating - bare).toBeCloseTo(bonus, 0);
    m.after.save = [c.id];
    expect(slotMinutes(m)).toBe(before + 3);
  });

  it('warn about attacks that go nowhere', () => {
    const { w, ev, m, a, b, c } = setup(17);
    const texts = () => cardIssues(w, ev, [m]).filter((i) => i.segmentId === m.id).map((i) => i.text);
    m.after = { kind: 'beatdown', from: 'pick', by: [], on: [a.id] };
    expect(texts().some((t) => t.includes('needs somebody to do it'))).toBe(true);
    c.injuredUntil = ev.day + 20;
    m.after = { kind: 'beatdown', from: 'pick', by: [c.id], on: [a.id] };
    expect(texts().some((t) => t.includes('is hurt'))).toBe(true);
    w.feuds.fx = { id: 'fx', promotionId: w.playerPromotionId, sideA: [a.id], sideB: [b.id], heat: 60, startDay: 0 };
    m.feudId = 'fx'; m.blowoff = true; m.after = { kind: 'beatdown', from: 'loser' };
    expect(texts().some((t) => t.includes('starts it again'))).toBe(true);
  });

  it('forget people who left the company', () => {
    const { w, ev, m, a, c } = setup(19);
    m.after = { kind: 'beatdown', from: 'pick', by: [c.id], on: [a.id] };
    ev.card = [m];
    dropFromCards(w, c.id, w.playerPromotionId);
    expect(ev.card).toHaveLength(1);
    expect(m.after).toBeUndefined();
  });

  it('come before the loser packs their bags', () => {
    const x = setup(21);
    x.m.stakes = 'loser_leaves';
    x.m.after = { kind: 'beatdown', from: 'loser' };
    run(x);
    const loser: Wrestler = x.w.wrestlers[x.b.id];
    expect(loser.contract?.promotionId).not.toBe(x.w.playerPromotionId);
    expect(Object.values(x.w.feuds).some((f) => !f.endedDay && [...f.sideA, ...f.sideB].includes(loser.id))).toBe(false);
  });

  it('stay in templates when they follow the result, and only then', () => {
    const { w, ev, m, a, b, c, d } = setup(23);
    m.after = { kind: 'sneak', from: 'loser' };
    const n: MatchSegment = { ...newMatch(w), sides: [[c.id], [d.id]], winner: 0, after: { kind: 'beatdown', from: 'pick', by: [a.id], on: [c.id] } };
    ev.card = [m, n];
    const t = { ...templateFromCard(ev.card, 'Test'), id: 't1' };
    const next = applyTemplate(w, { ...ev, card: [] }, t).filter((s): s is MatchSegment => s.kind === 'match');
    expect(next[0].after).toEqual({ kind: 'sneak', from: 'loser' });
    expect(next[1].after).toBeUndefined();
    expect(b).toBeDefined();
  });

  it('happen on other companies\' shows now and then, never twice a night', () => {
    const w = createGame({ seed: 31 });
    advanceDays(w, 42, { autoBookPlayer: true });
    const shows = Object.values(w.events).filter((e) => e.result && e.card);
    const counts = shows.map((e) => e.card!.filter((s) => s.kind === 'match' && s.after).length);
    expect(Math.max(...counts)).toBe(1);
    const share = counts.filter(Boolean).length / shows.length;
    expect(share).toBeGreaterThan(0.05);
    expect(share).toBeLessThan(0.6);
    expect(shows.every((e) => castOfCard(w, e.card!).every(Boolean))).toBe(true);
  });
});
