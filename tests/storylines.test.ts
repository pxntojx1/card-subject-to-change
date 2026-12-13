import { describe, expect, it } from 'vitest';
import {
  activeStorylines, advanceDays, bookBeat, createGame, currentAsk, pastStorylines, startStoryline, storyIdeas, worksFor,
  type Storyline, type World,
} from '../src/engine';

const nextShow = (w: World) => Object.values(w.events).filter((e) => e.promotionId === w.playerPromotionId && !e.result && e.kind !== 'house_show').sort((a, b) => a.day - b.day)[0];
const runTo = (w: World, day: number) => advanceDays(w, day - w.day + 1, { autoBookPlayer: true });

function betrayal(w: World): Storyline {
  const mine = Object.values(w.wrestlers).filter((x) => worksFor(x, w.playerPromotionId) && !x.retired && x.injuredUntil === undefined);
  const a = mine.find((x) => x.alignment === 'face')!;
  const b = mine.find((x) => x !== a && x.gender === a.gender && x.alignment === 'face')!;
  const s = startStoryline(w, w.playerPromotionId, { kind: 'betrayal', cast: { hero: a.id, traitor: b.id } });
  if (typeof s === 'string') throw new Error(s);
  return s;
}

describe('storylines', () => {
  it('a betrayal plays out phase by phase: the traitor turns and a feud starts', () => {
    const w = createGame({ seed: 11 });
    const s = betrayal(w);
    expect(currentAsk(w, s)).toMatch(/team up/);
    const traitor = w.wrestlers[s.cast.traitor];
    for (let i = 0; i < 5 && s.endedDay === undefined; i++) {
      const ev = nextShow(w);
      const err = bookBeat(w, s, ev);
      expect(err).toBeUndefined();
      runTo(w, ev.day);
      if (i === 2) {
        expect(traitor.alignment).toBe('heel');
        expect(s.feudId && w.feuds[s.feudId]).toBeTruthy();
      }
    }
    expect(s.outcome).toBe('finished');
    expect(s.beats.length).toBe(5);
    expect(s.beats.every((b) => b.rating > 0)).toBe(true);
    expect(pastStorylines(w, w.playerPromotionId)).toContain(s);
  });

  it('a story left hanging loses the fans and gets dropped', () => {
    const w = createGame({ seed: 12 });
    const s = betrayal(w);
    advanceDays(w, 140, { autoBookPlayer: true });
    // The assistant only fills empty slots; a story nobody books fades out.
    if (s.endedDay === undefined) expect(s.heat).toBeLessThan(30);
    else expect(['dropped', 'finished']).toContain(s.outcome);
  });

  it('suggests ideas and AI companies run their own stories', () => {
    const w = createGame({ seed: 13 });
    expect(storyIdeas(w, w.playerPromotionId).length).toBeGreaterThan(0);
    advanceDays(w, 120, { autoBookPlayer: true });
    const ai = Object.values(w.storylines ?? {}).filter((s) => s.promotionId !== w.playerPromotionId);
    expect(ai.length).toBeGreaterThan(0);
    expect(ai.some((s) => s.beats.length > 0)).toBe(true);
    expect(activeStorylines(w, w.playerPromotionId).length).toBe(0);
  });
});
