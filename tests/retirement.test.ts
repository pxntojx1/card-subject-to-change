import { describe, expect, it } from 'vitest';
import {
  HOF_CLASS_SIZE, advanceDays, announceRetirement, answerInbox, createGame, farewellDraft, hofCandidates, hofClass, induct,
  nextPlayerShow, retireWrestler, retirementRisk, teamsIn,
} from '../src/engine';

describe('retirements', () => {
  it('older, struggling wrestlers are more likely to retire; the young never are', () => {
    const w = createGame({ seed: 4 });
    const x = Object.values(w.wrestlers).find((y) => !y.retired && y.contract)!;
    x.birthDay = w.day - 25 * 365;
    expect(retirementRisk(w, x).chance).toBe(0);
    x.birthDay = w.day - 44 * 365;
    const base = retirementRisk(w, x).chance;
    x.morale = 10;
    expect(retirementRisk(w, x).chance).toBeGreaterThan(base);
  });

  it('retiring clears titles, teams, contract and future cards, and someone new debuts', () => {
    const w = createGame({ seed: 4 });
    const t = teamsIn(w, w.playerPromotionId, 'tag')[0];
    const x = w.wrestlers[t.memberIds[0]];
    const ev = nextPlayerShow(w)!;
    const f = farewellDraft(w, x, t.memberIds[1]);
    ev.card = [f];
    const count = Object.keys(w.wrestlers).length;
    retireWrestler(w, x);
    expect(x.retired).toBe(true);
    expect(x.contract).toBeUndefined();
    expect(t.memberIds).not.toContain(x.id);
    expect(ev.card).toHaveLength(0);
    expect(Object.values(w.titles).some((tt) => tt.holderIds.includes(x.id))).toBe(false);
    expect(Object.keys(w.wrestlers).length).toBe(count + 1);
  });

  it('a farewell match rates higher and retires them after the show', () => {
    const w = createGame({ seed: 4 });
    const [x, y] = Object.values(w.wrestlers).filter((z) => z.contract?.promotionId === w.playerPromotionId && !z.injuredUntil);
    announceRetirement(w, x);
    const ev = nextPlayerShow(w)!;
    const seg = farewellDraft(w, x, y.id);
    ev.card = [seg];
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    const r = w.events[ev.id].result!.segments.find((s) => s.segmentId === seg.id)!;
    expect(r.breakdown.Farewell).toBeGreaterThan(0);
    expect(x.retired).toBe(true);
    expect(x.retiredFrom).toBe(w.playerPromotionId);
  });

  it('the player is asked before their wrestlers retire', () => {
    const w = createGame({ seed: 4 });
    const x = Object.values(w.wrestlers).find((z) => z.contract?.promotionId === w.playerPromotionId)!;
    w.inbox.push({ id: 'r1', day: w.day, title: 'x', body: '', category: 'roster', read: false, topic: `retire:${x.id}`, ref: { type: 'wrestler', id: x.id },
      actions: [{ id: 'ret_now', label: 'now' }] });
    answerInbox(w, 'r1', 'ret_now');
    expect(x.retired).toBe(true);
  });
});

describe('hall of fame', () => {
  it('starts with legends to induct, a few per year', () => {
    const w = createGame({ seed: 4 });
    const c = hofCandidates(w);
    expect(c.length).toBeGreaterThanOrEqual(HOF_CLASS_SIZE + 1);
    const pop = w.promotions[w.playerPromotionId].popularity[w.promotions[w.playerPromotionId].homeRegion];
    for (const { w: x } of c.slice(0, HOF_CLASS_SIZE)) expect(induct(w, x)).toBe('');
    expect(hofClass(w)).toHaveLength(HOF_CLASS_SIZE);
    expect(induct(w, c[HOF_CLASS_SIZE].w)).toMatch(/full/);
    expect(w.promotions[w.playerPromotionId].popularity[w.promotions[w.playerPromotionId].homeRegion]).toBeGreaterThan(pop);
    const active = Object.values(w.wrestlers).find((x) => !x.retired)!;
    expect(induct(w, active)).toMatch(/retired/);
  });
});
