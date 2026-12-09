import { describe, expect, it } from 'vitest';
import {
  Rng, academyOf, advanceDay, autoBook, createGame, ideaBookedOn, nextIntakeDay, nextPlayerShow, setRecruit,
  type MatchSegment, type Post,
} from '../src/engine';

describe('assistant booking', () => {
  it('keeps what the player already booked and fills around it', () => {
    const w = createGame({ seed: 3 });
    const ev = nextPlayerShow(w)!;
    const rng = new Rng(5);
    const mine = autoBook(w, ev, rng).find((s): s is MatchSegment => s.kind === 'match')!;
    mine.minutes = 22;
    ev.card = [mine];
    const card = autoBook(w, ev, rng);
    expect(card).toContain(mine);
    expect(mine.minutes).toBe(22);
    expect(card.length).toBeGreaterThan(1);
    const inMatches = card.filter((s): s is MatchSegment => s.kind === 'match').flatMap((m) => m.sides.flat());
    expect(new Set(inMatches).size).toBe(inMatches.length);
  });
});

describe('fan ideas', () => {
  it('stop counting as booked once the segment leaves the card', () => {
    const w = createGame({ seed: 3 });
    const ev = nextPlayerShow(w)!;
    const seg = autoBook(w, ev, new Rng(1)).find((s): s is MatchSegment => s.kind === 'match')!;
    ev.card = [seg];
    const post = { idea: { kind: 'dream_match', wrestlerIds: seg.sides.flat() }, bookedEventId: ev.id, bookedSegmentId: seg.id } as Post;
    expect(ideaBookedOn(w, post)).toBe(ev);
    ev.card = [];
    expect(ideaBookedOn(w, post)).toBeUndefined();
  });
});

describe('academy', () => {
  it('a class arrives on the day the academy page promises', () => {
    const w = createGame({ seed: 3 });
    w.onboarded = true;
    setRecruit(w, 'school_basic');
    const due = nextIntakeDay(w)!;
    const a = academyOf(w.promotions[w.playerPromotionId]);
    while (w.day < due) {
      expect(a.trainees.length).toBe(0);
      advanceDay(w, { autoBookPlayer: true });
    }
    expect(a.trainees.length).toBeGreaterThan(0);
  });
});

describe('contract messages', () => {
  it('"Open talks" is answered once we make an offer', async () => {
    const { freeAgents, negotiate, demands, needsAnswer } = await import('../src/engine');
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const fa = freeAgents(w).find((x) => demands(w, x, me).interest >= 30)!;
    w.inbox.push({ id: 'm_test', day: w.day, category: 'news', title: 'Fans are buzzing', body: '', read: false,
      ref: { type: 'wrestler', id: fa.id }, actions: [{ id: 'open_contract', label: 'Open talks' }] } as never);
    const msg = w.inbox.find((m) => m.id === 'm_test')!;
    expect(needsAnswer(msg)).toBe(true);
    const want = demands(w, fa, me);
    negotiate(w, fa.id, me, { type: 'written', amount: Math.round(want.amount * 0.5), weeks: want.weeks });
    expect(needsAnswer(msg)).toBe(false);
  });
});
