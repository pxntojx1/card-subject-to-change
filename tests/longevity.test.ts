import { describe, expect, it } from 'vitest';
import { DETAIL_DAYS, advanceDays, createGame, housekeeping, titleChangeOdds } from '../src/engine';

describe('a long save stays healthy', () => {
  it('old shows lose their detail and old feuds are forgotten', () => {
    const w = createGame({ seed: 5 });
    advanceDays(w, 21, { autoBookPlayer: true });
    const ev = Object.values(w.events).find((e) => e.result && e.promotionId !== w.playerPromotionId && e.result.segments.length)!;
    const f = Object.values(w.feuds)[0];
    f.endedDay = w.day;
    w.day += Math.max(DETAIL_DAYS.others, 400);
    housekeeping(w);
    expect(ev.result!.segments.every((s) => s.notes.length === 0 && Object.keys(s.breakdown).length === 0)).toBe(true);
    expect(ev.result!.rating).toBeGreaterThan(0);
    if (f.promotionId !== w.playerPromotionId) expect(w.feuds[f.id]).toBeUndefined();
  });

  it('new champions get a run before the computer takes the belt off them', () => {
    const w = createGame({ seed: 5 });
    const t = Object.values(w.titles)[0];
    t.history[t.history.length - 1].wonDay = 0;
    const ev = { ...Object.values(w.events)[0], day: 30, flagship: false };
    const later = { ...ev, day: 500 };
    expect(titleChangeOdds(t, ev)).toBeLessThan(0.1);
    expect(titleChangeOdds(t, later)).toBeGreaterThan(0.3);
  });

  it('computer promotions form new tag teams over time', () => {
    const w = createGame({ seed: 5 });
    const before = Object.keys(w.teams ?? {}).length;
    for (const t of Object.values(w.teams ?? {})) if (t.promotionId !== w.playerPromotionId && t.kind === 'tag') t.disbandedDay = 0;
    advanceDays(w, 120, { autoBookPlayer: true });
    expect(Object.keys(w.teams ?? {}).length).toBeGreaterThan(before);
  });
});

describe('very old shows', () => {
  it('keeps every show and every match, so match histories stay complete', async () => {
    const { AI_SHOW_DAYS } = await import('../src/engine');
    const w = createGame({ seed: 5 });
    advanceDays(w, 21, { autoBookPlayer: true });
    const done = Object.values(w.events).filter((e) => e.result);
    const matches = (e: (typeof done)[number]) => (e.card ?? []).filter((s) => s.kind === 'match').map((s) => s.id);
    const before = new Map(done.map((e) => [e.id, matches(e)]));
    w.day += AI_SHOW_DAYS + 1;
    housekeeping(w);
    for (const e of done) {
      expect(w.events[e.id]).toBeDefined();
      expect(matches(e)).toEqual(before.get(e.id));
      expect(e.result!.segments.length).toBe(e.card!.length);
    }
  });
});
