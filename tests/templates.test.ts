import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_TEMPLATES, Rng, applyTemplate, cardIssues, createGame, deleteTemplate, fillCard, formatOf, isEmptySegment, runEvent, saveTemplate, slotsOf, templatesFor,
} from '../src/engine';

const setup = (seed = 4) => {
  const w = createGame({ seed });
  const ev = Object.values(w.events).filter((e) => e.promotionId === w.playerPromotionId && !e.result).sort((a, b) => a.day - b.day)[0];
  return { w, ev };
};

describe('card templates', () => {
  it('lays out a template as empty slots in order', () => {
    const { w, ev } = setup();
    const t = BUILT_IN_TEMPLATES.find((x) => x.id === 'tpl_flagship')!;
    const card = applyTemplate(w, ev, t);
    expect(card).toHaveLength(t.slots.length);
    expect(card.every(isEmptySegment)).toBe(true);
    expect(card.map((s) => s.kind)).toEqual(t.slots.map((s) => (s.kind === 'match' ? 'match' : s.kind)));
    expect(card.map((s) => s.minutes)).toEqual(t.slots.map((s) => s.minutes));
    const royal = card[0];
    expect(royal.kind === 'match' && royal.sides.length).toBe(12);
  });

  it('the assistant fills every slot, keeps the shape and books nobody twice', () => {
    const { w, ev } = setup();
    for (const t of BUILT_IN_TEMPLATES) {
      ev.card = applyTemplate(w, ev, t);
      // A talk slot stays a talk slot; what the segment is about is up to the assistant.
      const shape = ev.card.map((s) => (s.kind === 'match' ? formatOf(s) : 'talk'));
      const filled = fillCard(w, ev, new Rng(9));
      expect(filled.map((s) => (s.kind === 'match' ? formatOf(s) : 'talk'))).toEqual(shape);
      const ids = filled.flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants));
      expect(new Set(ids).size).toBe(ids.length);
      for (const s of filled) if (s.kind === 'match' && !isEmptySegment(s)) expect(s.sides.map((x) => x.length)).toEqual(slotsOf(s).length === s.sides.length ? slotsOf(s) : s.sides.map(() => 1));
      const emptyLeft = filled.filter(isEmptySegment).length;
      expect(emptyLeft).toBe(0);
      expect(filled.some((s) => s.kind === 'match' && s.wantsTitle)).toBe(false);
      ev.card = filled;
      expect(cardIssues(w, ev, filled).filter((i) => i.level === 'error' && /empty|nobody|needs/i.test(i.text))).toEqual([]);
    }
  });

  it('keeps what the player already booked', () => {
    const { w, ev } = setup();
    ev.card = applyTemplate(w, ev, BUILT_IN_TEMPLATES[0]);
    const filledFirst = fillCard(w, ev, new Rng(1));
    const keep = filledFirst[filledFirst.length - 1];
    ev.card = applyTemplate(w, ev, BUILT_IN_TEMPLATES[0]);
    ev.card[ev.card.length - 1] = keep;
    const again = fillCard(w, ev, new Rng(2));
    expect(again[again.length - 1]).toEqual(keep);
  });

  it('saves a card shape, refuses duplicates, deletes and clears the show default', () => {
    const { w, ev } = setup();
    ev.card = fillCard(w, { ...ev, card: [] }, new Rng(3));
    expect(saveTemplate(w, 'My Raw', ev.card)).toBe('');
    expect(saveTemplate(w, 'my raw', ev.card)).toMatch(/already/);
    expect(saveTemplate(w, 'Empty', [])).toMatch(/empty/);
    const mine = templatesFor(w).find((t) => t.name === 'My Raw')!;
    expect(mine.slots).toHaveLength(ev.card.length);
    const again = applyTemplate(w, ev, mine);
    expect(again.map((s) => s.kind)).toEqual(ev.card.map((s) => s.kind));
    const show = w.promotions[w.playerPromotionId].shows[0];
    show.cardTemplateId = mine.id;
    deleteTemplate(w, mine.id);
    expect(show.cardTemplateId).toBeUndefined();
    expect(templatesFor(w).some((t) => t.id === mine.id)).toBe(false);
  });

  it('a show that runs with empty slots gets them filled', () => {
    const { w, ev } = setup();
    ev.card = applyTemplate(w, ev, BUILT_IN_TEMPLATES[0]);
    w.day = ev.day;
    const rng = new Rng(5);
    runEvent(w, ev, rng);
    expect(ev.card!.some(isEmptySegment)).toBe(false);
    expect(ev.result!.rating).toBeGreaterThan(0);
  });
});
