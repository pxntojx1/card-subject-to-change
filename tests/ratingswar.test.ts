import { describe, expect, it } from 'vitest';
import {
  advanceDays, allOutCost, competition, nightStrength, contractForTemplate, createGame, goAllOut, moveProblem, moveShowNight, rivalsOn,
  type ScheduledEvent, type World,
} from '../src/engine';

function setup(seed = 11) {
  const w = createGame({ seed });
  const me = w.promotions[w.playerPromotionId];
  const show = me.shows.find((s) => s.kind === 'weekly_tv' && contractForTemplate(w, s.id))!;
  return { w, me, show };
}
const nextOf = (w: World, templateId: string): ScheduledEvent =>
  Object.values(w.events).filter((e) => e.templateId === templateId && !e.result && e.day > w.day).sort((a, b) => a.day - b.day)[0];

/** A night of the week where a rival TV show shares the player's audience. */
function contestedNight(w: World, templateId: string): number {
  const me = w.promotions[w.playerPromotionId];
  const t = me.shows.find((s) => s.id === templateId)!;
  for (let dow = 0; dow < 7; dow++) {
    if (dow === t.dayOfWeek) continue;
    const probe = { ...nextOf(w, templateId) };
    probe.day += (dow - t.dayOfWeek + 7) % 7;
    if (rivalsOn(w, probe).length) return dow;
  }
  throw new Error('no contested night');
}

describe('ratings war', () => {
  it('starts alone, and a head-to-head night costs viewers', () => {
    const { w, show } = setup();
    const ev = nextOf(w, show.id);
    expect(rivalsOn(w, ev)).toHaveLength(0);
    expect(competition(w, ev)).toBe(1);
    const dow = contestedNight(w, show.id);
    expect(moveShowNight(w, w.playerPromotionId, show.id, dow)).toBe('');
    const moved = nextOf(w, show.id);
    expect(rivalsOn(w, moved).length).toBeGreaterThan(0);
    expect(competition(w, moved)).toBeLessThan(1);
  });

  it('the stronger show keeps more of its audience', () => {
    const { w, show } = setup();
    moveShowNight(w, w.playerPromotionId, show.id, contestedNight(w, show.id));
    const ev = nextOf(w, show.id);
    const before = competition(w, ev);
    const me = w.promotions[w.playerPromotionId];
    for (const k of Object.keys(me.popularity)) me.popularity[k as keyof typeof me.popularity] = 95;
    expect(competition(w, ev)).toBeGreaterThan(before);
  });

  it('moving a night carries the booked card and has a cooldown', () => {
    const { w, me, show } = setup();
    const ev = nextOf(w, show.id);
    ev.card = [];
    (ev as ScheduledEvent & { marker?: number }).marker = 7;
    const dow = (show.dayOfWeek + 2) % 7;
    expect(moveShowNight(w, me.id, show.id, dow)).toBe('');
    const moved = nextOf(w, show.id);
    expect((moved as ScheduledEvent & { marker?: number }).marker).toBe(7);
    expect(moved.id).toBe(`e_${show.id}_${moved.day}`);
    expect(w.events[ev.id === moved.id ? '' : ev.id]).toBeUndefined();
    expect(moveProblem(w, show, (dow + 1) % 7)).toMatch(/moved recently/);
    advanceDays(w, 60, { autoBookPlayer: true });
    expect(moveProblem(w, show, (show.dayOfWeek + 1) % 7)).toBeUndefined();
  });

  it('going all out costs money and helps on a contested night', () => {
    const { w, me, show } = setup();
    moveShowNight(w, me.id, show.id, contestedNight(w, show.id));
    const ev = nextOf(w, show.id);
    const base = nightStrength(w, ev);
    const money = me.money;
    expect(goAllOut(w, ev)).toBe('');
    expect(me.money).toBe(money - allOutCost(w, ev));
    expect(goAllOut(w, ev)).toMatch(/Already/);
    expect(nightStrength(w, ev)).toBeGreaterThan(base);
  });

  it('records head-to-head nights as the season plays', () => {
    const { w, me, show } = setup();
    moveShowNight(w, me.id, show.id, contestedNight(w, show.id));
    advanceDays(w, 35, { autoBookPlayer: true });
    expect((w.ratingsWar ?? []).length).toBeGreaterThan(0);
    const n = w.ratingsWar![0];
    expect(n.mine).toBeGreaterThan(0);
    expect(n.theirs).toBeGreaterThan(0);
  });
});
