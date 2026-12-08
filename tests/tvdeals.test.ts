import { describe, expect, it } from 'vitest';
import { acceptTvTerms, advanceDays, contractForTemplate, counterTv, createGame, networkInterest, pitchShow } from '../src/engine';

describe('TV negotiation', () => {
  it('a local promotion can land its first TV deal and get paid', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_scw' });
    const show = w.promotions.p_scw.shows.find((s) => s.kind === 'weekly_tv')!;
    const r = pitchShow(w, 'net_southern', show.id);
    expect(r.talks).toBeDefined();
    const c = acceptTvTerms(w, r.talks!.id)!;
    expect(c.clauses).toContain('star_power');
    advanceDays(w, 21, { autoBookPlayer: true });
    expect(contractForTemplate(w, show.id)?.history.length).toBeGreaterThan(0);
  });

  it('asking for too much makes the network walk away', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_scw' });
    const show = w.promotions.p_scw.shows.find((s) => s.kind === 'weekly_tv')!;
    const t = pitchShow(w, 'net_southern', show.id).talks!;
    let last = '';
    for (let i = 0; i < 6; i++) {
      const r = counterTv(w, t.id, { ...t.offer, fee: t.maxFee * 3 });
      last = r.status;
      if (r.status !== 'counter') break;
    }
    expect(last).toBe('walked');
    expect(networkInterest(w, w.networks.net_southern, show).label).toBe('Not taking calls');
  });

  it('a fair counter gets accepted', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_scw' });
    const show = w.promotions.p_scw.shows.find((s) => s.kind === 'weekly_tv')!;
    const t = pitchShow(w, 'net_southern', show.id).talks!;
    expect(counterTv(w, t.id, { ...t.offer, fee: t.maxFee }).status).toBe('accepted');
  });

  it('streaming rights for a special replace PPV money', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_stw' });
    const sp = w.promotions.p_stw.shows.find((s) => s.kind === 'special')!;
    const t = pitchShow(w, 'net_ringside', sp.id).talks!;
    acceptTvTerms(w, t.id);
    advanceDays(w, 70, { autoBookPlayer: true });
    const ev = Object.values(w.events).find((e) => e.templateId === sp.id && e.result);
    if (!ev) return;
    expect(ev.result!.ppvBuys).toBeUndefined();
    expect(ev.result!.tvRevenue).toBe(t.offer.fee);
  });

  it('breaking a clause three times gets the show cancelled', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_scw' });
    const show = w.promotions.p_scw.shows.find((s) => s.kind === 'weekly_tv')!;
    const c = acceptTvTerms(w, pitchShow(w, 'net_southern', show.id).talks!.id)!;
    c.clauses = ['family'];
    // Book a cage match every week.
    for (let i = 0; i < 40 && c.cancelledDay === undefined; i++) {
      const ev = Object.values(w.events).find((e) => e.templateId === show.id && !e.result && e.day >= w.day && e.day <= w.day + 7);
      if (ev) {
        advanceDays(w, ev.day - w.day, { autoBookPlayer: true });
        const ids = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === 'p_scw' && (x.injuredUntil ?? -1) <= w.day).slice(0, 2).map((x) => x.id);
        ev.card = [{ kind: 'match', id: 'm1', sides: [[ids[0]], [ids[1]]], matchType: 'cage', minutes: 12, winner: 0, finish: 'clean' }];
        advanceDays(w, 1, { autoBookPlayer: true });
      } else advanceDays(w, 1, { autoBookPlayer: true });
    }
    expect(c.strikes).toBeGreaterThanOrEqual(3);
    expect(c.cancelledDay).toBeDefined();
  });
});
