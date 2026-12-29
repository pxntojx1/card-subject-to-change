import { describe, expect, it } from 'vitest';
import { cancelShow, contractForTemplate, createGame, createShow, draftOf, updateShow, weekday, type ShowDraft } from '../src/engine';

const special: ShowDraft = { name: 'ANW Uprising', kind: 'special', frequency: 'monthly', dayOfWeek: 0, weekOfMonth: 2, month: 0, durationMinutes: 180, venueSize: 'hall', production: 2 };

describe('managing shows', () => {
  it('creates a show and puts its dates on the calendar', () => {
    const w = createGame({ seed: 2 });
    expect(createShow(w, special)).toBe('');
    const evs = Object.values(w.events).filter((e) => e.name === 'ANW Uprising');
    expect(evs.length).toBeGreaterThan(0);
    expect(evs.every((e) => weekday(w.startDate, e.day) === 0 && e.durationMinutes === 180)).toBe(true);
    expect(createShow(w, special)).toMatch(/already/);
  });

  it('renames and retimes every date still to come', () => {
    const w = createGame({ seed: 2 });
    const me = w.promotions[w.playerPromotionId];
    const t = me.shows.find((s) => s.frequency === 'weekly')!;
    const old = t.name;
    expect(updateShow(w, t.id, { ...draftOf(t), name: 'Friday Fury', durationMinutes: 90 })).toBe('');
    const evs = Object.values(w.events).filter((e) => e.templateId === t.id && e.day > w.day);
    expect(evs.every((e) => e.name === 'Friday Fury' && e.durationMinutes === 90)).toBe(true);
    expect(Object.values(w.events).some((e) => e.templateId === t.id && e.day > w.day && e.name === old)).toBe(false);
  });

  it('cancels a show whether or not it is on TV', () => {
    const w = createGame({ seed: 2 });
    createShow(w, special);
    const me = w.promotions[w.playerPromotionId];
    const t = me.shows.find((s) => s.name === 'ANW Uprising')!;
    expect(cancelShow(w, t.id)).toBe('');
    expect(Object.values(w.events).some((e) => e.templateId === t.id)).toBe(false);
    const withTv = me.shows.find((s) => contractForTemplate(w, s.id))!;
    expect(cancelShow(w, withTv.id)).toBe('');
    expect(me.shows.some((s) => s.id === withTv.id)).toBe(false);
  });
});

describe('flagship event', () => {
  it('a new yearly special can take the flagship spot', () => {
    const w = createGame({ seed: 2 });
    const me = w.promotions[w.playerPromotionId];
    expect(createShow(w, { ...special, name: 'Monthly Mania', flagship: true })).toMatch(/once a year/);
    expect(createShow(w, { ...special, name: 'Glory Night', frequency: 'yearly', month: 2, flagship: true })).toBe('');
    const flags = me.shows.filter((s) => s.flagship);
    expect(flags.map((s) => s.name)).toEqual(['Glory Night']);
    const t = flags[0];
    const evs = Object.values(w.events).filter((e) => e.templateId === t.id);
    expect(evs.every((e) => e.flagship)).toBe(true);
    expect(Object.values(w.events).some((e) => e.promotionId === me.id && e.flagship && e.templateId !== t.id && !e.result)).toBe(false);
    expect(updateShow(w, t.id, { ...draftOf(t), flagship: false })).toBe('');
    expect(me.shows.some((s) => s.flagship)).toBe(false);
  });
});
