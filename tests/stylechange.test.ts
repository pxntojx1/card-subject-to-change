import { describe, expect, it } from 'vitest';
import { changeMatchStyle, createGame, styleChangePreview, styleChangeSeverity, styleShiftEffect, STYLE_CHANGE_COOLDOWN } from '../src/engine';

describe('changing the product', () => {
  it('rates distance between crowd styles', () => {
    expect(styleChangeSeverity('workrate', 'workrate')).toBe(0);
    expect(styleChangeSeverity('workrate', 'technical')).toBe(1);
    expect(styleChangeSeverity('workrate', 'old_school')).toBe(2);
    expect(styleChangeSeverity('technical', 'comedy')).toBe(3);
  });

  it('costs fans, slows growth for a while and has a cooldown', () => {
    const w = createGame({ seed: 5 });
    const p = w.promotions[w.playerPromotionId];
    const from = p.matchStyle!;
    const to = (['comedy', 'hardcore', 'technical'] as const).find((s) => styleChangeSeverity(from, s) === 3)!;
    const pop = p.popularity[p.homeRegion];
    const conf = w.board!.confidence;
    expect(changeMatchStyle(w, to)).toBe(true);
    expect(p.matchStyle).toBe(to);
    expect(w.settings?.matchStyle).toBe(to);
    expect(p.popularity[p.homeRegion]).toBeLessThan(pop);
    expect(w.board!.confidence).toBeLessThan(conf);
    const e = styleShiftEffect(p, w.day);
    expect(e.growth).toBeLessThan(0.5);
    expect(e.attendance).toBeLessThan(1);
    expect(styleShiftEffect(p, p.styleShift!.until)).toEqual({ growth: 1, attendance: 1 });
    expect(styleChangePreview(w, from).blocked).toBeTruthy();
    expect(changeMatchStyle(w, from)).toBe(false);
    w.day += STYLE_CHANGE_COOLDOWN;
    expect(styleChangePreview(w, from).blocked).toBeUndefined();
  });
});
