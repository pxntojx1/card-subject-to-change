import { describe, expect, it } from 'vitest';
import { createGame, MATCH_STYLE_IDS, rateMatch, Rng } from '../src/engine';

describe('fixed roster and match styles', () => {
  it('every save starts with the same wrestlers', () => {
    const a = createGame({ seed: 1, playerPromotionId: 'p_stw' });
    const b = createGame({ seed: 999, playerPromotionId: 'p_rsp' });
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
    const w = createGame({ seed: 4, playerPromotionId: 'p_stw' });
    advanceDays(w, 120, { autoBookPlayer: true });
    for (const p of Object.values(w.promotions)) {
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
