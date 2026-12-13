import { describe, expect, it } from 'vitest';
import { createGame, MATCH_STYLE_IDS, rateMatch, Rng } from '../src/engine';

describe('fixed roster and match styles', () => {
  it('every save starts with the same wrestlers', () => {
    const a = createGame({ seed: 1, playerPromotionId: 'p_anw' });
    const b = createGame({ seed: 999, playerPromotionId: 'p_nnw' });
    const names = (w: typeof a) => Object.values(w.wrestlers).map((x) => `${x.name}:${x.contract?.promotionId}:${x.attrs.technical}`);
    expect(names(a)).toEqual(names(b));
    expect(a.rngState).not.toBe(b.rngState);
  });

  it('a style rewards the workers it values', () => {
    const w = createGame({ seed: 1 });
    const ws = Object.values(w.wrestlers);
    const flyer = ws.filter((x) => x.style === 'highflyer').sort((x, y) => y.attrs.aerial - x.attrs.aerial)[0];
    const rate = (style: (typeof MATCH_STYLE_IDS)[number]) =>
      rateMatch({ sides: [[flyer], [flyer]], matchType: 'singles', minutes: 12, finish: 'clean', chemistry: () => 0, style }, new Rng(1)).rating;
    expect(rate('lucha')).toBeGreaterThan(rate('technical'));
  });
});

import { advanceDays, answerInbox, needsAnswer } from '../src/engine';

describe('off-screen events', () => {
  it('each promotion gets roughly 2-4 a month and the player can answer them', () => {
    const w = createGame({ seed: 4, playerPromotionId: 'p_anw' });
    advanceDays(w, 120, { autoBookPlayer: true });
    // Companies that opened or closed during the run don't have a full two months.
    for (const p of Object.values(w.promotions).filter((x) => x.closed === undefined && (x.founded ?? -1e9) < w.day - 56)) {
      const recent = (p.incidentDays ?? []).filter((d) => d > w.day - 56).length;
      expect(recent).toBeGreaterThanOrEqual(2);
      expect(recent).toBeLessThanOrEqual(9);
    }
    const mine = w.inbox.filter((m) => m.topic?.startsWith('incident:'));
    expect(mine.length).toBeGreaterThan(3);
    const ask = mine.find((m) => needsAnswer(m) && m.actions![0].id !== 'open_contract');
    if (ask) expect(answerInbox(w, ask.id, ask.actions![0].id)).not.toBe('');
  });
});

import { talkTo, toggleSavedPost, isSaved } from '../src/engine';

describe('talks, reports and saved ideas', () => {
  it('praise and warn land differently by personality, and repeat praise means less', () => {
    const w = createGame({ seed: 2, playerPromotionId: 'p_anw' });
    const roster = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === 'p_anw');
    const pro = roster.sort((a, b) => b.hidden.professionalism - a.hidden.professionalism)[0];
    pro.morale = 50;
    const first = talkTo(w, pro, 'praise');
    expect(pro.morale).toBeGreaterThan(50);
    const again = talkTo(w, pro, 'praise');
    expect(again.them).not.toBe(first.them);
    const before = pro.personality!.wildness;
    talkTo(w, pro, 'warn', 'arrest');
    expect(pro.personality!.wildness).toBeLessThan(before);
  });

  it('fans post ideas that can be saved, and dirt sheets raise alerts', () => {
    const w = createGame({ seed: 8, playerPromotionId: 'p_anw' });
    advanceDays(w, 90, { autoBookPlayer: true });
    const ideas = (w.feed ?? []).filter((p) => p.idea);
    expect(ideas.length).toBeGreaterThan(5);
    expect(toggleSavedPost(w, ideas[0])).toBe(true);
    expect(isSaved(w, ideas[0].id)).toBe(true);
    expect(toggleSavedPost(w, ideas[0])).toBe(false);
    expect((w.alerts ?? []).length).toBeGreaterThan(0);
  });
});

import { segmentFromIdea, ideaBlocker } from '../src/engine';

describe('booking fan ideas', () => {
  it('dream matches and title picks become matches; outsiders are blocked', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_anw' });
    const mine = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === 'p_anw');
    const dream = segmentFromIdea(w, { kind: 'dream_match', wrestlerIds: [mine[0].id, mine[1].id] });
    expect(dream.kind).toBe('match');
    if (dream.kind === 'match') expect(dream.sides).toEqual([[mine[0].id], [mine[1].id]]);
    const t = Object.values(w.titles).find((x) => x.promotionId === 'p_anw' && x.holderIds.length === 1)!;
    const challenger = mine.find((x) => !t.holderIds.includes(x.id) && x.gender === w.wrestlers[t.holderIds[0]].gender)!;
    const tm = segmentFromIdea(w, { kind: 'title', wrestlerIds: [challenger.id], titleId: t.id });
    if (tm.kind === 'match') { expect(tm.titleId).toBe(t.id); expect(tm.sides[1]).toEqual(t.holderIds); }
    const outsider = Object.values(w.wrestlers).find((x) => x.contract && x.contract.promotionId !== 'p_anw')!;
    expect(ideaBlocker(w, { kind: 'push', wrestlerIds: [outsider.id] })).toContain("isn't on your roster");
  });
});
