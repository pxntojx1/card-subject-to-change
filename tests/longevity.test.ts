import { describe, expect, it } from 'vitest';
import { DETAIL_DAYS, Rng, activePromotions, advanceDays, ageOf, changeOwner, createGame, housekeeping, titleChangeOdds, weeklyRetirements, worksFor } from '../src/engine';
import { addEvent, eventsOf, onDay, removeEvent } from '../src/engine/eventindex';
import { letGoChance, weeklyPushes } from '../src/engine/renewal';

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
  it('keeps every match for two years, so match histories stay complete', async () => {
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

  it('forgets rival TV after three years, but never your shows, specials or title changes', async () => {
    const { AI_SHOW_GONE_DAYS } = await import('../src/engine');
    const w = createGame({ seed: 5 });
    advanceDays(w, 28, { autoBookPlayer: true });
    const done = Object.values(w.events).filter((e) => e.result);
    const historic = new Set(Object.values(w.titles).flatMap((t) => t.history.flatMap((h) => [h.wonAt?.eventId, h.lostAt?.eventId])));
    w.day += AI_SHOW_GONE_DAYS + 1;
    housekeeping(w);
    const kept = (e: (typeof done)[number]) => e.promotionId === w.playerPromotionId || e.kind === 'special' || historic.has(e.id);
    expect(done.some(kept)).toBe(true);
    expect(done.some((e) => !kept(e))).toBe(true);
    for (const e of done) expect(Boolean(w.events[e.id]), e.name).toBe(kept(e));
  });
});

describe('rosters renew themselves', () => {
  const aged = (seed = 5) => { const w = createGame({ seed }); return w; };

  it('lets fading low-card veterans go far more often than young prospects', () => {
    const w = aged();
    const p = Object.values(w.promotions).find((x) => x.id !== w.playerPromotionId && x.size === 'global')!;
    const x = Object.values(w.wrestlers).find((y) => y.contract?.promotionId === p.id)!;
    x.cardPosition = 'lower';
    x.birthDay = w.day - Math.round(42 * 365.25);
    const vet = letGoChance(w, x, p);
    x.birthDay = w.day - Math.round(22 * 365.25);
    x.hidden.potential = 95;
    const kid = letGoChance(w, x, p);
    expect(vet).toBeGreaterThan(kid * 4);
    expect(kid).toBeLessThan(0.1);
  });

  it('every other company pushes a few young wrestlers it has signed', () => {
    const w = aged();
    weeklyPushes(w);
    expect(w.promotions[w.playerPromotionId].pushes).toBeUndefined();
    for (const p of activePromotions(w)) {
      if (p.id === w.playerPromotionId) continue;
      expect(p.pushes!.length, p.name).toBeGreaterThan(0);
      for (const x of p.pushes!) {
        expect(worksFor(w.wrestlers[x.id], p.id)).toBe(true);
        expect(ageOf(w.wrestlers[x.id], w.day)).toBeLessThanOrEqual(31);
      }
    }
  });

  it('free agents nobody books for a year start to leave the business', () => {
    const w = aged();
    const idle = Object.values(w.wrestlers).filter((x) => !x.contract && !x.retired);
    for (const x of idle) x.idleSince = w.day - 400;
    for (let i = 0; i < 20; i++) { w.day += 7; weeklyRetirements(w); }
    expect(idle.filter((x) => x.retired).length).toBeGreaterThan(idle.length * 0.1);
  });

  it('a new owner brings money that fits the company', () => {
    const w = aged();
    const p = Object.values(w.promotions).find((x) => x.size === 'global' && x.id !== w.playerPromotionId)!;
    p.money = 60_000_000;
    changeOwner(w, p, new Rng(1), 'in a test');
    expect(p.money).toBeGreaterThan(60_000_000);
    expect(p.money).toBeLessThan(140_000_000);
    p.money = -20_000_000;
    changeOwner(w, p, new Rng(2), 'in a test');
    expect(p.money).toBeGreaterThan(0);
  });
});

describe('the event index', () => {
  it('always agrees with a full scan, through adds, removals and direct edits', () => {
    const w = createGame({ seed: 5 });
    const same = () => {
      const all = Object.values(w.events);
      for (const p of Object.values(w.promotions)) expect(eventsOf(w, p.id).map((e) => e.id).sort()).toEqual(all.filter((e) => e.promotionId === p.id).map((e) => e.id).sort());
      for (const d of new Set(all.map((e) => e.day))) expect(onDay(w, d).map((e) => e.id).sort()).toEqual(all.filter((e) => e.day === d).map((e) => e.id).sort());
    };
    same();
    const e = Object.values(w.events)[0];
    removeEvent(w, e); same();
    addEvent(w, e); same();
    advanceDays(w, 10, { autoBookPlayer: true });
    same();
    delete w.events[Object.keys(w.events)[0]];
    w.day++;
    same();
  });
});
