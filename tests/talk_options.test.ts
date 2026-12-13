import { describe, expect, it } from 'vitest';
import { createGame, talkAction, talkOptions, worksFor } from '../src/engine';

describe('contextual talks', () => {
  it('offers a TV time promise to an unhappy, barely used wrestler and it lifts morale', () => {
    const world = createGame({ seed: 7 });
    const w = Object.values(world.wrestlers).find((x) => worksFor(x, world.playerPromotionId) && !x.retired)!;
    w.morale = 30;
    delete w.promise;
    w.happiness = { target: 40, factors: [{ label: 'Barely being used', value: -12 }] };
    const opts = talkOptions(world, w);
    const usage = opts.find((o) => o.id === 'promise_usage');
    expect(usage?.topical).toBe(true);
    expect(opts.some((o) => o.id === 'patience')).toBe(true);
    const r = talkAction(world, w, 'promise_usage');
    expect((w as { promise?: { kind: string } }).promise?.kind).toBe('usage');
    expect(w.morale).toBeGreaterThan(30);
    expect(r.effects.join(' ')).toMatch(/Promise made/);
    expect(talkOptions(world, w).find((o) => o.id === 'promise_usage')?.disabled).toBeTruthy();
  });

  it('listening names the main concern', () => {
    const world = createGame({ seed: 7 });
    const w = Object.values(world.wrestlers).find((x) => worksFor(x, world.playerPromotionId) && !x.retired)!;
    w.happiness = { target: 40, factors: [{ label: 'Losing too often', value: -8 }, { label: 'Well paid', value: 5 }] };
    const r = talkAction(world, w, 'listen');
    expect(r.effects.join(' ')).toMatch(/losing too often/);
    expect(talkOptions(world, w).some((o) => o.id === 'promise_wins')).toBe(true);
  });
});
