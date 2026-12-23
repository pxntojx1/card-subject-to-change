import { describe, expect, it } from 'vitest';
import {
  ABOUT_ORDER, END_ORDER, OPEN_ORDER, Rng, advertOf, advertStrength, applyTemplate, beatOptions, bookPending, buildUp, cardIssues, castOf, createGame,
  createTeam, declinePending, estimateSegment, fillCard, findFeud, isEmptySegment, newMatch, newTalk, nextPlayerShow, pendingToDecide, pickBeats, relation,
  runEvent, setRelation, startFeud, storyFit, styleFromBeats, tagTeamOf, templateFromCard, withBeats,
  type MatchSegment, type ScheduledEvent, type SegmentBeats, type TalkSegment, type World,
} from '../src/engine';
import { BEAT_LINES, allBeatLines } from '../src/engine/beatlines';

const mine = (w: World) => Object.values(w.wrestlers)
  .filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired && (x.injuredUntil ?? -1) < w.day && x.gender === 'male')
  .filter((x) => !Object.values(w.titles).some((t) => t.holderIds.includes(x.id)));

function stage(seed = 4) {
  const w = createGame({ seed });
  const ev = nextPlayerShow(w)!;
  const [a, b, c, d, e] = mine(w).filter((x) => !findFeud(w, [x.id], mine(w).map((y) => y.id)) && !tagTeamOf(w, x.id));
  return { w, ev, a, b, c, d, e };
}
const seg = (w: World, beats: SegmentBeats, a: string[], b: string[] = [], savers: string[] = []): TalkSegment =>
  withBeats(w, { ...newTalk(w, 'promo'), participants: [...a, ...b, ...savers], targets: b, savers }, beats);
/** Run a card with these segments (plus a filler match) right now. */
function run(w: World, ev: ScheduledEvent, talks: TalkSegment[], filler: [string, string], s = 1) {
  const m = newMatch(w);
  m.sides = [[filler[0]], [filler[1]]];
  ev.card = [...talks, m];
  w.day = ev.day;
  return runEvent(w, ev, new Rng(s));
}

describe('segments built from beats', () => {
  it('every combination has a name, fits a length and tells a line for each beat', () => {
    const { w, ev, a, b, c } = stage();
    for (const open of OPEN_ORDER) for (const about of ABOUT_ORDER) for (const end of END_ORDER) {
      const s = seg(w, { open, about, end, top: 0 }, [a.id], [b.id], end === 'save' ? [c.id] : []);
      expect(s.style, `${open} ${about} ${end}`).toBeTruthy();
      const est = estimateSegment(w, ev, s, false)!;
      expect(est.rating).toBeGreaterThan(0);
      expect(est.rating).toBeLessThanOrEqual(100);
    }
  });

  it('every line uses the same names in both languages', () => {
    const vars = (t: string) => [...new Set(t.match(/\{\w+\}/g) ?? [])].sort().join();
    for (const [en, es] of allBeatLines()) expect(vars(es), en).toBe(vars(en));
    for (const id of OPEN_ORDER) expect(BEAT_LINES[`open.${id}`]).toBeTruthy();
    for (const id of ABOUT_ORDER) expect(BEAT_LINES[`about.${id}`]).toBeTruthy();
    for (const id of END_ORDER) expect(BEAT_LINES[`end.${id}`]).toBeTruthy();
    expect(new Set(allBeatLines().map(([en]) => en)).size).toBe(allBeatLines().length);
  });

  it('a title promo needs a title, and "their last match" needs one', () => {
    const { w, ev, a, b } = stage();
    const s = seg(w, { open: 'face', about: 'title', end: 'staredown' }, [a.id], [b.id]);
    const fit = (id: string) => beatOptions(w, s, ev.promotionId, ev.day).about.find((o) => o.id === id)!.fit.bonus;
    expect(fit('title')).toBeLessThan(-4);
    expect(fit('match')).toBeLessThan(-4);
    const t = Object.values(w.titles).find((x) => x.promotionId === w.playerPromotionId)!;
    t.holderIds = [a.id];
    startFeud(w, ev.promotionId, [a.id], [b.id], t.id).lastMatchDay = ev.day - 5;
    expect(fit('title')).toBeGreaterThan(2);
    expect(fit('match')).toBeGreaterThan(2);
  });

  it('beats that need a rival are ruled out until there is one', () => {
    const { w, ev, a, b } = stage();
    const solo = beatOptions(w, seg(w, { open: 'alone', about: 'self', end: 'last_word' }, [a.id]), ev.promotionId, ev.day);
    expect(solo.end.find((o) => o.id === 'brawl')!.blocked).toBeTruthy();
    expect(solo.end.find((o) => o.id === 'challenge')!.blocked).toBeUndefined();
    const bad = seg(w, { open: 'face', about: 'self', end: 'staredown' }, [a.id]);
    expect(cardIssues(w, ev, [bad]).some((i) => i.segmentId === bad.id && i.level === 'error')).toBe(true);
    const two = beatOptions(w, seg(w, { open: 'alone', about: 'self', end: 'last_word' }, [a.id], [b.id]), ev.promotionId, ev.day);
    expect(two.end.every((o) => !o.blocked)).toBe(true);
  });

  it('a feud remembers: repeating an ending is worth less, payback and escalation more', () => {
    const { w, ev, a, b } = stage();
    const f = startFeud(w, ev.promotionId, [a.id], [b.id]);
    const angle = (end: SegmentBeats['end'], top: 0 | 1 | undefined, day: number) => ({ day, open: 'face' as const, about: 'self' as const, end, top, rating: 60, eventName: 'TV' });
    const s = (end: SegmentBeats['end'], top?: 0 | 1) => seg(w, { open: 'face', about: 'self', end, top }, [a.id], [b.id]);
    f.angles = [angle('staredown', undefined, ev.day - 7)];
    expect(storyFit(w, s('staredown'), ev.day).heat).toBeLessThan(1);
    expect(storyFit(w, s('brawl'), ev.day).heat).toBeGreaterThan(1);
    f.angles = [angle('stand_tall', 0, ev.day - 14), angle('last_word', 0, ev.day - 7)];
    expect(storyFit(w, s('sneak', 0), ev.day).bonus).toBeLessThan(0);
    expect(storyFit(w, s('sneak', 1), ev.day).bonus).toBeGreaterThan(0);
    // From the other side's chair it's the same story.
    const flipped = seg(w, { open: 'face', about: 'self', end: 'sneak', top: 0 }, [b.id], [a.id]);
    expect(storyFit(w, flipped, ev.day).bonus).toBeGreaterThan(0);
  });

  it('a good build pays off in the blowoff, more so for whoever was beaten down', () => {
    const { w, ev, a, b } = stage();
    const f = startFeud(w, ev.promotionId, [a.id], [b.id]);
    expect(buildUp(f, 0).bonus).toBe(0);
    const angle = (end: SegmentBeats['end'], top?: 0 | 1) => ({ day: 1, open: 'face' as const, about: 'self' as const, end, top, rating: 65, eventName: 'TV' });
    f.angles = [angle('staredown'), angle('stand_tall', 0), angle('sneak', 0), angle('brawl')];
    expect(buildUp(f, 1).bonus).toBeGreaterThan(buildUp(f, 0).bonus);
    expect(buildUp(f, 0).bonus).toBeGreaterThan(2);
  });
});

describe('what a segment leaves behind', () => {
  it('an attack starts a feud, decides who stands tall and is remembered by the feud', () => {
    const { w, ev, a, b, c, d } = stage();
    const s = seg(w, { open: 'ambush', about: 'self', end: 'stand_tall', top: 0 }, [a.id], [b.id]);
    const before = [a.momentum, b.momentum];
    const r = run(w, ev, [s], [c.id, d.id]).segments[0];
    const f = findFeud(w, [a.id], [b.id])!;
    expect(r.upperHand).toBe(0);
    expect(a.momentum).toBeGreaterThan(before[0]);
    expect(b.momentum).toBeLessThan(before[1]);
    expect(f.angles).toHaveLength(1);
    expect(f.angles![0]).toMatchObject({ end: 'stand_tall', top: f.sideA.includes(a.id) ? 0 : 1 });
  });

  it('whoever makes the save gets the momentum and an enemy', () => {
    const { w, ev, a, b, c, d, e } = stage();
    const s = seg(w, { open: 'ambush', about: 'self', end: 'save', top: 0 }, [a.id], [b.id], [c.id]);
    expect(castOf(s)).toEqual({ a: [a.id], b: [b.id], savers: [c.id] });
    const m = c.momentum;
    run(w, ev, [s], [d.id, e.id]);
    expect(c.momentum).toBeGreaterThan(m + 5);
    expect(findFeud(w, [c.id], [a.id])).toBeTruthy();
    expect(findFeud(w, [a.id], [b.id])).toBeTruthy();
    expect(findFeud(w, [c.id], [b.id])).toBeUndefined();
  });

  it('a betrayal ends the team and the friendship', () => {
    const { w, ev, a, b, c, d } = stage();
    const t = createTeam(w, ev.promotionId, { name: 'The Pair', kind: 'tag', memberIds: [a.id, b.id] });
    setRelation(w, a.id, b.id, 60);
    const s = seg(w, { open: 'face', about: 'respect', end: 'betray', top: 0 }, [a.id], [b.id]);
    const fit = beatOptions(w, s, ev.promotionId, ev.day);
    expect(fit.end.find((o) => o.id === 'betray')!.fit.bonus).toBeGreaterThan(5);
    run(w, ev, [s], [c.id, d.id]);
    expect(t.disbandedDay).toBeDefined();
    expect(relation(w, a.id, b.id)).toBeLessThan(20);
    expect(findFeud(w, [a.id], [b.id])).toBeTruthy();
  });

  it('respect does not start a feud', () => {
    const { w, ev, a, b, c, d } = stage();
    run(w, ev, [seg(w, { open: 'face', about: 'respect', end: 'last_word', top: 0 }, [a.id], [b.id])], [c.id, d.id]);
    expect(findFeud(w, [a.id], [b.id])).toBeUndefined();
  });

  it('selling a booked match works like advertising', () => {
    const { w, ev, a, b, c, d } = stage();
    for (const x of [a, b]) Object.assign(x.attrs, { mic: 80, charisma: 80, acting: 80 });
    const later = Object.values(w.events).filter((e) => e.promotionId === ev.promotionId && e.day > ev.day).sort((x, y) => x.day - y.day)[1];
    const m: MatchSegment = { ...newMatch(w), sides: [[a.id], [b.id]] };
    later.card = [m];
    const s = seg(w, { open: 'face', about: 'hype', end: 'staredown' }, [a.id], [b.id]);
    run(w, ev, [s], [c.id, d.id]);
    const ad = advertOf(later, m.id)!;
    expect(ad.announced?.eventId).toBe(ev.id);
    expect(advertStrength(w, later, m, ad)).toBeGreaterThan(0);
  });

  it('an open challenge can be answered, and turning it down costs nothing', () => {
    const { w, ev, a, c, d } = stage();
    Object.assign(a.attrs, { mic: 85, charisma: 85, acting: 80 });
    run(w, ev, [seg(w, { open: 'alone', about: 'self', end: 'challenge' }, [a.id])], [c.id, d.id]);
    const p = pendingToDecide(w)[0];
    expect(p.answer).toBe(true);
    expect(p.sides[0]).toEqual([a.id]);
    const copy = structuredClone(w);
    declinePending(copy, p.id);
    expect(pendingToDecide(copy)).toHaveLength(0);
    bookPending(w, p.id, 'show');
    expect(pendingToDecide(w)).toHaveLength(0);
  });
});

describe('beats and the rest of the game', () => {
  it('segments saved before beats existed still run', () => {
    for (const style of ['promo', 'interview', 'faceoff', 'attack', 'save', 'signing', 'betrayal', 'debut', 'video', 'celebration', 'angle'] as const) {
      const { w, ev, a, b, c, d } = stage();
      const old = { kind: 'promo', style, id: `old_${style}`, participants: [a.id, b.id], targets: [b.id], minutes: 5 } as TalkSegment;
      const r = run(w, ev, [old], [c.id, d.id]).segments[0];
      expect(r.rating, style).toBeGreaterThan(0);
      expect(r.beats!.length, style).toBeGreaterThan(1);
    }
    const { w, ev, a, c, d } = stage();
    const bare = { kind: 'angle', id: 'bare', participants: [a.id], minutes: 5 } as TalkSegment;
    expect(run(w, ev, [bare], [c.id, d.id]).segments[0].rating).toBeGreaterThan(0);
  });

  it('the assistant writes segments that make sense for the people in them', () => {
    const { w, ev, a, b } = stage();
    startFeud(w, ev.promotionId, [a.id], [b.id]).heat = 50;
    for (let i = 0; i < 60; i++) {
      const s = { ...newTalk(w, 'promo'), participants: [a.id, b.id], targets: [b.id], beats: undefined } as TalkSegment;
      const beats = pickBeats(w, s, ev.promotionId, ev.day, new Rng(i));
      const o = beatOptions(w, { ...s, beats }, ev.promotionId, ev.day);
      expect(o.open.find((x) => x.id === beats.open)!.blocked).toBeUndefined();
      expect(o.end.find((x) => x.id === beats.end)!.blocked).toBeUndefined();
      expect(['challenge', 'signing', 'betray', 'save']).not.toContain(beats.end);
    }
  });

  it('templates keep the shape of a segment, and filling them never leaves a rival missing', () => {
    const { w, ev, a, b } = stage();
    const s = seg(w, { open: 'interrupted', about: 'personal', end: 'brawl' }, [a.id], [b.id]);
    const t = { id: 't', ...templateFromCard([s, newMatch(w)], 'Mine') };
    ev.card = applyTemplate(w, ev, t);
    expect((ev.card[0] as TalkSegment).beats).toEqual(s.beats);
    for (let i = 0; i < 8; i++) {
      const card = fillCard(w, ev, new Rng(i));
      expect(card.some(isEmptySegment)).toBe(false);
      expect(cardIssues(w, ev, card).filter((x) => x.level === 'error' && card.find((c) => c.id === x.segmentId)?.kind !== 'match')).toEqual([]);
    }
  });

  it('names what the beats add up to', () => {
    expect(styleFromBeats({ open: 'ambush', about: 'self', end: 'stand_tall' }, true)).toBe('attack');
    expect(styleFromBeats({ open: 'face', about: 'title', end: 'signing' }, true)).toBe('signing');
    expect(styleFromBeats({ open: 'alone', about: 'title', end: 'last_word' }, false, true)).toBe('celebration');
    expect(styleFromBeats({ open: 'alone', about: 'self', end: 'last_word' }, false)).toBe('promo');
  });
});
