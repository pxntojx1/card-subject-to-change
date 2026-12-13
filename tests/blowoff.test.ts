import { describe, expect, it } from 'vitest';
import {
  advanceDays, blowoffBonus, bookBlowoff, bookedBlowoff, cardIssues, createGame, findFeud, startFeud,
  type MatchSegment, type World,
} from '../src/engine';

const free = (w: World) => Object.values(w.wrestlers)
  .filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired && (x.injuredUntil ?? -1) < w.day)
  .filter((x) => !Object.values(w.titles).some((t) => t.holderIds.includes(x.id)) && !findFeud(w, [x.id], Object.keys(w.wrestlers)));

describe('blowoff matches', () => {
  it('pays off hot feuds and punishes cold ones, more on specials', () => {
    expect(blowoffBonus(80, true)).toBeGreaterThan(5);
    expect(blowoffBonus(30, true)).toBeLessThan(0);
    expect(blowoffBonus(80, false)).toBeLessThan(blowoffBonus(80, true));
  });

  it('books on the next special, ends the feud, and a rematch feud starts cold', () => {
    const w = createGame({ seed: 11 });
    const [a, b] = free(w);
    const f = startFeud(w, w.playerPromotionId, [a.id], [b.id]);
    f.heat = 75;
    const made = bookBlowoff(w, f)!;
    expect(made.seg.blowoff).toBe(true);
    expect(made.event.card!.at(-1)).toBe(made.seg);
    expect(bookedBlowoff(w, f)?.seg).toBe(made.seg);
    expect(bookBlowoff(w, f)!.seg).toBe(made.seg);
    expect(cardIssues(w, made.event, made.event.card!).filter((i) => i.segmentId === made.seg.id && i.level === 'error')).toEqual([]);

    advanceDays(w, made.event.day - w.day + 1, { autoBookPlayer: true });
    const ev = w.events[made.event.id];
    const r = ev.result!.segments.find((s) => s.segmentId === made.seg.id)!;
    expect(r.breakdown.blowoff).toBeGreaterThan(0);
    expect(r.notes.some((n) => n.startsWith('FEUD OVER'))).toBe(true);
    expect(w.feuds[f.id].endedDay).toBe(ev.day);
    expect(w.feuds[f.id].blowoff?.winner).toEqual((ev.card!.find((s) => s.id === made.seg.id) as MatchSegment).sides[0]);
    expect(startFeud(w, w.playerPromotionId, [a.id], [b.id]).heat).toBeLessThan(20);
  });

  it('a blowoff without a feud is an error', () => {
    const w = createGame({ seed: 12 });
    const [a, b] = free(w);
    const f = startFeud(w, w.playerPromotionId, [a.id], [b.id]);
    const made = bookBlowoff(w, f)!;
    w.feuds[f.id].endedDay = w.day;
    expect(cardIssues(w, made.event, made.event.card!).some((i) => i.segmentId === made.seg.id && i.level === 'error')).toBe(true);
  });
});
