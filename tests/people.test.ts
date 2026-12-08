import { describe, expect, it } from 'vitest';
import { advanceDays, answerInbox, createGame, overallRating, personalityFor, postsAfterShow } from '../src/engine';

describe('people: personality, happiness, development', () => {
  it('personality is stable for a wrestler', () => {
    const w = createGame({ seed: 5, playerPromotionId: 'p_stw' });
    const x = Object.values(w.wrestlers)[0];
    expect(personalityFor(x)).toEqual(personalityFor(x));
    expect(x.personality).toEqual(personalityFor(x));
  });

  it('young wrestlers who work improve; records are kept', () => {
    const w = createGame({ seed: 9, playerPromotionId: 'p_stw' });
    const before = Object.fromEntries(Object.values(w.wrestlers).map((x) => [x.id, overallRating(x.attrs)]));
    advanceDays(w, 200, { autoBookPlayer: true });
    const young = Object.values(w.wrestlers).filter((x) => (w.day - x.birthDay) / 365.25 < 26 && (x.stats?.matches ?? 0) >= 15);
    expect(young.length).toBeGreaterThan(3);
    const gain = young.reduce((a, x) => a + overallRating(x.attrs) - before[x.id], 0) / young.length;
    expect(gain).toBeGreaterThan(0.5);
    const busy = Object.values(w.wrestlers).sort((a, b) => (b.stats?.matches ?? 0) - (a.stats?.matches ?? 0))[0];
    const s = busy.stats!;
    expect(s.wins + s.losses + s.draws).toBe(s.matches);
    expect(s.history.length).toBeGreaterThan(3);
  });

  it('unused wrestlers get unhappy and complain; replies change morale', () => {
    const w = createGame({ seed: 21, playerPromotionId: 'p_stw' });
    advanceDays(w, 150, { autoBookPlayer: true });
    const asks = w.inbox.filter((m) => m.actions?.some((a) => a.id.startsWith('promise_')));
    expect(asks.length).toBeGreaterThan(0);
    const m = asks[0];
    const who = w.wrestlers[m.ref!.id];
    const before = who.morale;
    expect(answerInbox(w, m.id, m.actions![0].id)).not.toBe('');
    expect(m.answered).toBe(m.actions![0].id);
    expect(who.morale).toBeGreaterThan(before);
    expect(answerInbox(w, m.id, m.actions![0].id)).toBe('');
  });

  it('shows get reactions after they end', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_stw' });
    advanceDays(w, 30, { autoBookPlayer: true });
    const shows = Object.values(w.events).filter((e) => e.result && e.promotionId === w.playerPromotionId);
    expect(shows.some((e) => postsAfterShow(w, e.id).length >= 2)).toBe(true);
  });
});
