import { describe, expect, it } from 'vitest';
import {
  acceptTvTerms, advanceDay, advanceDays, canRenegotiate, canShop, cancelShow, contractForEvent, contractForTemplate, counterTv, createGame, createShow, dealOf, draftOf,
  episodeCosts, episodesAt, episodesOf, fillCard, firstTaping, leaveTvCost, leaveTvDeal, migrateWorld, networkCeiling, networkInterest, nextDealOf, nightOf, pitchNetwork,
  recordingOf, Rng, roomFor, shopProblem, updateShow, type ShowDraft, type World,
} from '../src/engine';

describe('TV negotiation', () => {
  it('a local promotion can land its first TV deal and get paid', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_eow' });
    const show = w.promotions.p_eow.shows.find((s) => s.kind === 'weekly_tv')!;
    const r = pitchNetwork(w, 'net_dixie', 'tv');
    expect(r.talks).toBeDefined();
    const c = acceptTvTerms(w, r.talks!.id)!;
    expect(Array.isArray(c.clauses)).toBe(true);
    advanceDays(w, 21, { autoBookPlayer: true });
    expect(contractForTemplate(w, show.id)?.history.length).toBeGreaterThan(0);
  });

  it('asking for too much makes the network walk away', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_eow' });
    const t = pitchNetwork(w, 'net_dixie', 'tv').talks!;
    let last = '';
    for (let i = 0; i < 6; i++) {
      const r = counterTv(w, t.id, { ...t.offer, fee: t.maxFee * 3 });
      last = r.status;
      if (r.status !== 'counter') break;
    }
    expect(last).toBe('walked');
    expect(networkInterest(w, w.networks.net_dixie, 'tv').label).toBe('Not taking calls');
  });

  it('a fair counter gets accepted', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_eow' });
    const t = pitchNetwork(w, 'net_dixie', 'tv').talks!;
    expect(counterTv(w, t.id, { ...t.offer, fee: t.maxFee }).status).toBe('accepted');
  });

  it('streaming rights for a special replace PPV money', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_anw' });
    const sp = w.promotions.p_anw.shows.find((s) => s.kind === 'special')!;
    const t = pitchNetwork(w, 'net_ringside', 'specials').talks!;
    acceptTvTerms(w, t.id);
    advanceDays(w, 70, { autoBookPlayer: true });
    const ev = Object.values(w.events).find((e) => e.templateId === sp.id && e.result);
    if (!ev) return;
    expect(ev.result!.ppvBuys).toBeUndefined();
    expect(ev.result!.tvRevenue).toBe(t.offer.fee);
  });

  it('breaking a clause three times gets the show cancelled', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_eow' });
    const show = w.promotions.p_eow.shows.find((s) => s.kind === 'weekly_tv')!;
    const c = acceptTvTerms(w, pitchNetwork(w, 'net_dixie', 'tv').talks!.id)!;
    c.clauses = ['family'];
    // Book a cage match every week.
    for (let i = 0; i < 40 && c.cancelledDay === undefined; i++) {
      const ev = Object.values(w.events).find((e) => e.templateId === show.id && !e.result && e.day >= w.day && e.day <= w.day + 7);
      if (ev) {
        advanceDays(w, ev.day - w.day, { autoBookPlayer: true });
        const ids = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === 'p_eow' && (x.injuredUntil ?? -1) <= w.day).slice(0, 2).map((x) => x.id);
        ev.card = [{ kind: 'match', id: 'm1', sides: [[ids[0]], [ids[1]]], matchType: 'cage', minutes: 12, winner: 0, finish: 'clean' }];
        advanceDays(w, 1, { autoBookPlayer: true });
      } else advanceDays(w, 1, { autoBookPlayer: true });
    }
    expect(c.strikes).toBeGreaterThanOrEqual(3);
    expect(c.cancelledDay).toBeDefined();
  });

  it('ending a deal costs money, the network stops calling, and its shows go off the air', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_anw' });
    const p = w.promotions.p_anw;
    const show = p.shows.find((s) => s.kind === 'weekly_tv')!;
    const c = dealOf(w, p.id, 'tv')!;
    expect(contractForTemplate(w, show.id)).toBe(c);
    const cost = leaveTvCost(w, c);
    expect(cost).toBeGreaterThanOrEqual(c.feePerEpisode);
    expect(cost).toBeLessThanOrEqual(c.feePerEpisode * 8 + 500);
    const money = p.money;
    leaveTvDeal(w, c.id);
    expect(p.money).toBe(money - cost);
    expect(contractForTemplate(w, show.id)).toBeUndefined();
    expect(networkInterest(w, w.networks[c.networkId], 'tv').label).toBe('Not taking calls');
    expect(canShop(w, 'tv')).toBe(true);
    leaveTvDeal(w, c.id);
    expect(p.money).toBe(money - cost);
    advanceDays(w, 21, { autoBookPlayer: true });
    expect(Object.values(w.tvOffers).some((o) => o.networkId === c.networkId && o.status === 'pending')).toBe(false);
    expect(w.inbox.filter((m) => m.title.endsWith('is over'))).toHaveLength(0);
  });

  it('a deal the network already cancelled is free to leave, and one that has not started can be dropped', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_eow' });
    const c = acceptTvTerms(w, pitchNetwork(w, 'net_dixie', 'tv').talks!.id)!;
    expect(shopProblem(w, 'tv')).toMatch(/already signed/);
    leaveTvDeal(w, c.id);
    expect(w.tvContracts[c.id]).toBeUndefined();
    delete w.tvCooldown!.net_dixie;
    const d = acceptTvTerms(w, pitchNetwork(w, 'net_dixie', 'tv').talks!.id)!;
    advanceDays(w, 2, { autoBookPlayer: true });
    d.cancelledDay = w.day;
    d.endDay = w.day + 28;
    expect(leaveTvCost(w, d)).toBe(0);
    const before = w.board!.confidence;
    leaveTvDeal(w, d.id);
    expect(dealOf(w, 'p_eow', 'tv')).toBeUndefined();
    expect(w.board!.confidence).toBe(before);
  });
});

const tvShow = (name: string, dayOfWeek: number, more: Partial<ShowDraft> = {}): ShowDraft => ({
  name, kind: 'weekly_tv', frequency: 'weekly', dayOfWeek, weekOfMonth: -1, month: 0, durationMinutes: 60, venueSize: 'hall', production: 2, ...more,
});
/** Weeknights with none of the player's weekly shows. */
const freeNights = (w: World) => [0, 1, 2, 3, 4, 5, 6].filter((d) => !w.promotions[w.playerPromotionId].shows.some((s) => s.dayOfWeek === d));

describe('deals cover the company, not a show', () => {
  it('a new show goes on the air under the running deal while there is room', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_anw' });
    const c = dealOf(w, 'p_anw', 'tv')!;
    const [d1, d2] = freeNights(w);
    expect(createShow(w, tvShow('Second Show', d1))).toBe('');
    const [one, two] = w.promotions.p_anw.shows.filter((s) => s.kind === 'weekly_tv');
    expect(c.shows).toBe(1);
    expect(contractForTemplate(w, one.id)).toBe(c);
    expect(contractForTemplate(w, two.id)).toBeUndefined();
    // Taking the first one off TV gives its place away.
    expect(updateShow(w, one.id, { ...draftOf(one, w), offTv: true })).toBe('');
    expect(contractForTemplate(w, one.id)).toBeUndefined();
    expect(contractForTemplate(w, two.id)).toBe(c);
    expect(updateShow(w, one.id, { ...draftOf(one, w), offTv: false })).toBe('');
    // More shows than the deal takes: the network will talk, and new terms replace the old ones.
    expect(canShop(w, 'tv')).toBe(false);
    expect(canRenegotiate(w, 'tv')).toBe(true);
    const talks = pitchNetwork(w, c.networkId, 'tv').talks!;
    expect(talks.offer.shows).toBe(2);
    const next = acceptTvTerms(w, talks.id)!;
    advanceDay(w, { autoBookPlayer: true });
    expect(dealOf(w, 'p_anw', 'tv')).toBe(next);
    expect(contractForTemplate(w, one.id)).toBe(next);
    expect(contractForTemplate(w, two.id)).toBe(next);
    // The deal is the company's, so a show can go without touching it.
    expect(cancelShow(w, two.id)).toBe('');
    expect(dealOf(w, 'p_anw', 'tv')).toBe(next);
    expect(createShow(w, tvShow('Third Show', d2))).toBe('');
  });

  it('a network pays a little less for each show when it takes more', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_eow' });
    const t = pitchNetwork(w, 'net_dixie', 'tv').talks!;
    const ask = (shows: number) => networkCeiling(w, t, { ...t.offer, shows });
    expect(ask(2)).toBeLessThanOrEqual(ask(1));
    expect(ask(2) * 2).toBeGreaterThan(ask(1));
    const r = counterTv(w, t.id, { ...t.offer, shows: 9, fee: 500 });
    expect(r.status === 'accepted' && r.contract.shows).toBe(roomFor(w.networks.net_dixie, 'tv'));
  });

  it('a specials deal covers every special, as many a month as it says', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_anw' });
    const c = acceptTvTerms(w, pitchNetwork(w, 'net_ringside', 'specials').talks!.id)!;
    advanceDay(w, { autoBookPlayer: true });
    const first = Object.values(w.events).filter((e) => e.promotionId === 'p_anw' && e.kind === 'special' && !e.result).sort((a, b) => a.day - b.day)[0];
    let day = first.day + 3;
    while (Object.values(w.events).some((e) => e.promotionId === 'p_anw' && e.day === day)) day++;
    expect(createShow(w, { ...tvShow('Extra Night', 0), kind: 'special', frequency: 'once', day })).toBe('');
    const extra = Object.values(w.events).find((e) => e.name === 'Extra Night')!;
    expect(contractForEvent(w, first)).toBe(c);
    expect(contractForEvent(w, extra)).toBeUndefined();
    while (w.day <= extra.day) advanceDay(w, { autoBookPlayer: true });
    expect(first.result!.tvRevenue).toBe(c.feePerEpisode);
    expect(first.result!.ppvRevenue).toBe(0);
    expect(extra.result!.tvRevenue).toBe(0);
    expect(extra.result!.ppvRevenue).toBeGreaterThan(0);
  });

  it('a network with nothing to air gives up', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_anw' });
    const c = dealOf(w, 'p_anw', 'tv')!;
    const show = w.promotions.p_anw.shows.find((s) => s.kind === 'weekly_tv')!;
    expect(cancelShow(w, show.id)).toBe('');
    c.startDay = w.day;
    advanceDays(w, 40, { autoBookPlayer: true });
    expect(c.cancelledDay).toBeDefined();
  });

  it('saves with a deal for each show end up with one for the company, for the same money', () => {
    const w = createGame({ seed: 3, playerPromotionId: 'p_anw' });
    const old = (id: string, promotionId: string, showTemplateId: string, networkId: string, fee: number, start = -10, end = 200) =>
      ({ id, promotionId, showTemplateId, networkId, feePerEpisode: fee, startDay: start, endDay: end, targetRating: 1, history: [] }) as never;
    const p = w.promotions.p_anw;
    p.shows.push({ ...p.shows.find((s) => s.kind === 'weekly_tv')!, id: 'second', dayOfWeek: 1 }, { ...p.shows.find((s) => s.kind === 'weekly_tv')!, id: 'third', dayOfWeek: 2 });
    const [one] = p.shows;
    const sp = p.shows.find((s) => s.kind === 'special')!;
    w.tvContracts = { a: old('a', p.id, one.id, 'net_dixie', 8000), b: old('b', p.id, 'second', 'net_axis', 20000), c: old('c', p.id, sp.id, 'net_ringside', 50000), d: old('d', p.id, one.id, 'net_dixie', 9000, 201, 500), e: old('e', p.id, one.id, 'net_dixie', 1, -500, -100) };
    w.tvOffers = { o: { id: 'o', promotionId: p.id, showTemplateId: one.id, status: 'pending' } as never };
    const m = migrateWorld(structuredClone(w));
    const deal = dealOf(m, p.id, 'tv')!;
    expect(deal).toMatchObject({ networkId: 'net_axis', shows: 2, feePerEpisode: 14000, covers: 'tv' });
    expect(dealOf(m, p.id, 'specials')).toMatchObject({ networkId: 'net_ringside', shows: 1, feePerEpisode: 50000 });
    expect(nextDealOf(m, p.id, 'tv')?.startDay).toBeGreaterThan(deal.endDay);
    expect(contractForTemplate(m, one.id)).toBe(deal);
    expect(contractForTemplate(m, 'second')).toBe(deal);
    expect(contractForTemplate(m, 'third')).toBeUndefined();
    expect(Object.keys(m.tvOffers)).toHaveLength(0);
    expect(JSON.stringify(m)).not.toContain('showTemplateId');
    // Loading it again changes nothing.
    expect(JSON.stringify(migrateWorld(structuredClone(m)))).toBe(JSON.stringify(m));
    advanceDays(m, 10, { autoBookPlayer: true });
  });

  it('every company in the default world has one deal at most for its TV', () => {
    const w = createGame({ seed: 3 });
    const cs = Object.values(w.tvContracts);
    expect(new Set(cs.map((c) => `${c.promotionId}:${c.covers}`)).size).toBe(cs.length);
    const wes = Object.values(w.promotions).find((p) => p.abbr === 'WES')!;
    expect(wes.shows.filter((s) => s.kind === 'weekly_tv').every((s) => contractForTemplate(w, s.id))).toBe(true);
  });
});

describe('live or taped', () => {
  const setup = () => {
    const w = createGame({ seed: 2 });
    const p = w.promotions[w.playerPromotionId];
    return { w, p, show: p.shows.find((s) => s.kind === 'weekly_tv')!, free: freeNights(w) };
  };
  const nights = (w: World, id: string) => Object.values(w.events).filter((e) => e.kind === 'taping' && e.records?.showId === id).sort((a, b) => a.day - b.day);

  it('live costs the most and a month in one night the least', () => {
    const { p, show } = setup();
    const cost = (how: 'live' | 'weekly' | 'monthly') => { const c = episodeCosts(p, show, true, how); return c.venue + c.crew + c.tv; };
    expect(cost('live')).toBeGreaterThan(cost('weekly'));
    expect(cost('weekly')).toBeGreaterThan(cost('monthly') * 1.5);
  });

  it('a show created with weekly tapings is recorded the week it airs, every week', () => {
    const { w, p, free } = setup();
    const [air, tape] = [free[1], free[0]];
    expect(createShow(w, tvShow('Studio Hour', air, { recording: 'weekly', tapeDay: tape }))).toBe('');
    const show = p.shows.find((s) => s.name === 'Studio Hour')!;
    expect(recordingOf(p, show)).toBe('weekly');
    advanceDays(w, 60, { autoBookPlayer: true });
    const ran = [...episodesOf(w, show.id)].filter((e) => e.result && e.day > 7);
    expect(ran.length).toBeGreaterThan(5);
    for (const e of ran) { expect(e.day - nightOf(e)).toBeGreaterThan(0); expect(e.day - nightOf(e)).toBeLessThan(14); }
    expect(ran.filter((e) => e.day - nightOf(e) < 7).length).toBeGreaterThan(ran.length / 2);
    expect(nights(w, show.id).filter((t) => t.result).every((t) => t.result!.gate > 0)).toBe(true);
    expect(cancelShow(w, show.id)).toBe('');
    expect(p.shows.some((s) => s.kind === 'taping')).toBe(false);
    expect(nights(w, show.id).every((t) => t.result)).toBe(true);
  });

  it('switches between live and taped, and keeps the cards', () => {
    const { w, p, show, free } = setup();
    const d = draftOf(show, w);
    expect(d.recording).toBe('live');
    const eps = [...episodesOf(w, show.id)].sort((a, b) => a.day - b.day);
    eps[4].card = fillCard(w, eps[4], new Rng(1));
    const monthly = { ...d, recording: 'monthly' as const, tapeDay: show.dayOfWeek, tapeWeek: 1 };
    const told = firstTaping(w, monthly, show)!;
    expect(updateShow(w, show.id, monthly)).toBe('');
    const first = nights(w, show.id)[0];
    expect(first.day).toBe(told.night);
    expect(episodesAt(w, first).map((e) => e.day)).toEqual(told.airs);
    expect(told.airs.length).toBeGreaterThanOrEqual(3);
    expect(draftOf(show, w)).toMatchObject({ recording: 'monthly', tapeDay: show.dayOfWeek, tapeWeek: 1 });
    // Renaming the show keeps its nights and renames them.
    expect(updateShow(w, show.id, { ...draftOf(show, w), name: 'New Name' })).toBe('');
    expect(nights(w, show.id)[0].id).toBe(first.id);
    expect(nights(w, show.id).every((t) => t.name === 'New Name Taping')).toBe(true);
    expect(updateShow(w, show.id, { ...draftOf(show, w), recording: 'weekly', tapeDay: free[0] })).toBe('');
    expect(p.shows.filter((s) => s.kind === 'taping')).toHaveLength(1);
    expect(nights(w, show.id).every((t) => t.id !== first.id)).toBe(true);
    expect(updateShow(w, show.id, { ...draftOf(show, w), recording: 'live' })).toBe('');
    expect(nights(w, show.id)).toHaveLength(0);
    expect([...episodesOf(w, show.id)].some((e) => e.tapedAt)).toBe(false);
    expect(eps[4].card!.length).toBeGreaterThan(0);
  });

  it('says why a show cannot be taped that way', () => {
    const { w, show, free } = setup();
    const d = draftOf(show, w);
    expect(updateShow(w, show.id, { ...d, recording: 'weekly', tapeDay: show.dayOfWeek })).toMatch(/different night/);
    expect(updateShow(w, show.id, { ...d, recording: 'monthly', durationMinutes: 180 })).toMatch(/2 hours/);
    expect(createShow(w, tvShow('Other', free[0]))).toBe('');
    expect(updateShow(w, show.id, { ...d, recording: 'weekly', tapeDay: free[0] })).toMatch(/taping night/);
    expect(updateShow(w, show.id, { ...d, recording: 'weekly', tapeDay: free[1] })).toBe('');
    expect(createShow(w, tvShow('Clash', free[1]))).toMatch(/on that night/);
    // Moving the show onto its own taping night is caught too, and nothing is lost.
    expect(updateShow(w, show.id, { ...draftOf(show, w), dayOfWeek: free[1] })).toMatch(/different night/);
    expect(updateShow(w, show.id, { ...draftOf(show, w), dayOfWeek: free[1], tapeDay: free[2] })).toBe('');
    expect(draftOf(show, w)).toMatchObject({ dayOfWeek: free[1], recording: 'weekly', tapeDay: free[2] });
    // It moved too recently to move again: the tapings stay as they were.
    expect(updateShow(w, show.id, { ...draftOf(show, w), dayOfWeek: free[2], tapeDay: free[1] })).toMatch(/moved recently/);
    expect(draftOf(show, w)).toMatchObject({ dayOfWeek: free[1], recording: 'weekly', tapeDay: free[2] });
    expect(nights(w, show.id).length).toBeGreaterThan(3);
  });
});
