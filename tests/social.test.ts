import { describe, expect, it } from 'vitest';
import { advanceDays, createGame } from '../src/engine';

describe('social feed', () => {
  const run = () => {
    const w = createGame({ seed: 777, playerPromotionId: 'p_anw' });
    advanceDays(w, 45, { autoBookPlayer: true });
    return w;
  };

  it('posts about shows, with every placeholder filled', () => {
    const w = run();
    const feed = w.feed ?? [];
    expect(feed.length).toBeGreaterThan(40);
    expect(feed.some((p) => p.promotionId === w.playerPromotionId && p.segmentId)).toBe(true);
    for (const p of feed) expect(p.text).not.toMatch(/\{|undefined|NaN/);
  });

  it('mixes moods and authors', () => {
    const feed = run().feed ?? [];
    const moods = new Set(feed.map((p) => p.mood));
    const kinds = new Set(feed.map((p) => p.author.kind));
    expect(moods.size).toBeGreaterThanOrEqual(3);
    expect(kinds.has('fan') && kinds.has('wrestler')).toBe(true);
  });

  it('does not change simulation results', () => {
    const a = run();
    const b = createGame({ seed: 777, playerPromotionId: 'p_anw' });
    b.feed = undefined;
    advanceDays(b, 45, { autoBookPlayer: true });
    const ratings = (w: typeof a) => Object.values(w.events).filter((e) => e.result).map((e) => e.result!.rating);
    expect(ratings(b)).toEqual(ratings(a));
  });
});

describe('long bad matches', () => {
  it('get the confess-to-crimes post from a fan, word for word', async () => {
    const { createGame, advanceDay, newMatch, upcomingEvents, availableRoster, overallRating } = await import('../src/engine');
    const world = createGame({ seed: 31 });
    world.onboarded = true;
    const ev = upcomingEvents(world, world.playerPromotionId, 14)[0];
    // The two worst workers, left out there for half an hour.
    const worst = availableRoster(world, world.playerPromotionId).sort((a, b) => overallRating(a.attrs) - overallRating(b.attrs));
    const m = newMatch(world);
    m.sides = [[worst[0].id], [worst[1].id]];
    m.minutes = 30;
    ev.card = [m];
    for (let i = 0; i < 14 && !ev.result; i++) advanceDay(world, { autoBookPlayer: true });
    const rating = ev.result!.segments[0].rating;
    expect(rating).toBeLessThan(45);
    const posts = (world.feed ?? []).filter((p) => p.text.includes('confess to crimes'));
    expect(posts).toHaveLength(1);
    expect(posts[0].author.kind).toBe('fan');
    expect(posts[0].text).toBe("I was ready to confess to crimes if they'd end this Chinese water torture match eight minutes ago.");
  });
});

describe('after the show feed', () => {
  it('leaves out the countdown posts from before the show', async () => {
    const { createGame, advanceDays, postsAfterShow } = await import('../src/engine');
    const w = createGame({ seed: 4 });
    advanceDays(w, 40, { autoBookPlayer: true });
    const done = Object.values(w.events).filter((e) => e.promotionId === w.playerPromotionId && e.result);
    expect(done.length).toBeGreaterThan(0);
    for (const e of done) expect(postsAfterShow(w, e.id).every((p) => p.day >= e.day)).toBe(true);
    const hyped = done.some((e) => (w.feed ?? []).some((p) => p.eventId === e.id && p.day < e.day));
    expect(hyped).toBe(true);
  });
});
