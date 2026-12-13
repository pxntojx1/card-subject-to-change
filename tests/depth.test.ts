import { describe, expect, it } from 'vitest';
import {
  Rng, addBrand, advanceDays, assignCrew, brandOfEvent, cardIssues, createGame, crewEffect, fireStaff, freeStaff, gimmickBonus, gimmickFit, gimmickOptions, gimmickRating,
  hireStaff, repackage, rosterForEvent, rosterOf, runDraft, staffOf, onBrand,
  type MatchSegment, type World,
} from '../src/engine';

const nextShow = (w: World, pid: string) => Object.values(w.events).filter((e) => e.promotionId === pid && !e.result).sort((a, b) => a.day - b.day)[0];

describe('gimmicks', () => {
  it('everyone starts with a gimmick that suits them reasonably', () => {
    const w = createGame({ seed: 4 });
    const ws = Object.values(w.wrestlers).filter((x) => !x.retired);
    expect(ws.every((x) => x.gimmick)).toBe(true);
    const avgFit = ws.reduce((s, x) => s + gimmickFit(w, x, x.gimmick!.kind), 0) / ws.length;
    const avgBest = ws.reduce((s, x) => s + gimmickOptions(w, x)[0].fit, 0) / ws.length;
    expect(avgBest - avgFit).toBeLessThan(8);
  });

  it('a gimmick wears out after years, and a good one helps a promo more than a match', () => {
    const w = createGame({ seed: 4 });
    const x = rosterOf(w, w.playerPromotionId)[0];
    x.gimmick = { kind: gimmickOptions(w, x)[0].kind, since: w.day - 40 * 7 };
    const fresh = gimmickRating(w, x);
    x.gimmick.since = w.day - 300 * 7;
    for (const r of Object.keys(x.popularity) as (keyof typeof x.popularity)[]) x.popularity[r] = 20;
    expect(gimmickRating(w, x)).toBeLessThan(fresh);
    x.gimmick.since = w.day - 40 * 7;
    x.attrs = { ...x.attrs, charisma: 95, mic: 95, starQuality: 95, acting: 95 };
    expect(gimmickBonus(w, [x], true)).toBeGreaterThan(gimmickBonus(w, [x], false));
  });

  it('repackaging waits for the cooldown and respects creative control', () => {
    const w = createGame({ seed: 4 });
    const x = rosterOf(w, w.playerPromotionId)[0];
    const [best, , , worst] = [...gimmickOptions(w, x)].sort((a, b) => b.fit - a.fit).filter((o) => o.kind !== x.gimmick!.kind).slice(0, 4).concat(gimmickOptions(w, x).slice(-1));
    x.gimmick!.since = w.day - 100 * 7;
    repackage(w, x, best.kind);
    expect(x.gimmick!.kind).toBe(best.kind);
    expect(repackage(w, x, worst.kind)).toMatch(/wait/);
    x.gimmick!.since = w.day - 100 * 7;
    x.contract!.clauses = { creative: true };
    expect(repackage(w, x, gimmickOptions(w, x).slice(-1)[0].kind)).toMatch(/creative control/);
  });
});

describe('staff', () => {
  it('every promotion has agents and referees, and they are assigned to matches', () => {
    const w = createGame({ seed: 4 });
    for (const p of Object.values(w.promotions)) {
      expect(staffOf(w, p.id, 'agent').length).toBeGreaterThan(0);
      expect(staffOf(w, p.id, 'referee').length).toBeGreaterThan(0);
    }
    advanceDays(w, 14, { autoBookPlayer: true });
    const played = Object.values(w.events).filter((e) => e.result && e.card?.some((s) => s.kind === 'match'));
    const m = played[0].card!.find((s): s is MatchSegment => s.kind === 'match')!;
    expect(m.agentId).toBeDefined();
    expect(m.refereeId).toBeDefined();
  });

  it('a great agent helps green wrestlers more than no agent', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const ev = nextShow(w, me);
    const [a, b] = rosterOf(w, me);
    a.attrs.psychology = 30; b.attrs.psychology = 30;
    const seg = { id: 'x', kind: 'match', sides: [[a.id], [b.id]], matchType: 'singles', minutes: 10, winner: 0, finish: 'clean' } as MatchSegment;
    for (const s of staffOf(w, me)) fireStaff(w, s);
    const none = crewEffect(w, seg, [a, b], new Rng(1));
    const pro = freeStaff(w, 'agent')[0];
    pro.skill = 95;
    hireStaff(w, pro, me);
    ev.card = [seg];
    assignCrew(w, ev);
    expect(seg.agentId).toBe(pro.id);
    expect(crewEffect(w, seg, [a, b], new Rng(1)).agent).toBeGreaterThan(none.agent + 2);
  });
});

describe('brands', () => {
  it('big AI companies with two weekly shows split into brands, and the AI books each show from its brand', () => {
    const w = createGame({ seed: 4 });
    const wes = w.promotions.p_wes;
    expect(wes.brands?.length).toBe(2);
    const ev = Object.values(w.events).find((e) => e.promotionId === 'p_wes' && e.kind === 'weekly_tv' && !e.result)!;
    const b = brandOfEvent(w, ev)!;
    expect(b).toBeDefined();
    expect(rosterForEvent(w, ev).every((x) => !x.brandId || x.brandId === b.id)).toBe(true);
    advanceDays(w, 21, { autoBookPlayer: true });
    const shows = Object.values(w.events).filter((e) => e.promotionId === 'p_wes' && e.result && e.kind === 'weekly_tv');
    const off = shows.flatMap((e) => (e.card ?? []).flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants)).filter((id) => !onBrand(w, w.wrestlers[id], e)));
    expect(off.length).toBe(0);
  });

  it('the draft splits men and women evenly and warns about crossing brands', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const a = addBrand(w, me, 'Red');
    const bb = addBrand(w, me, 'Blue');
    runDraft(w, me);
    const roster = rosterOf(w, me);
    for (const g of ['male', 'female'] as const) {
      const n = roster.filter((x) => x.gender === g);
      const red = n.filter((x) => x.brandId === a.id).length;
      expect(Math.abs(red - (n.length - red))).toBeLessThanOrEqual(1);
    }
    const ev = nextShow(w, me);
    w.promotions[me].shows.find((s) => s.id === ev.templateId)!.brandId = a.id;
    const blue = roster.filter((x) => x.brandId === bb.id);
    const issues = cardIssues(w, ev, [{ id: 'y', kind: 'match', sides: [[blue[0].id], [blue[1].id]], matchType: 'singles', minutes: 8, winner: 0, finish: 'clean' } as MatchSegment]);
    expect(issues.some((i) => i.level === 'warning' && /not Red/.test(i.text))).toBe(true);
  });
});

import { computeHappiness, interestIn, lockerRoomLeaders, relationInMatch, relationsOf, setRelation, friendsOf, release } from '../src/engine';

describe('backstage relationships', () => {
  it('starts with friendships and grudges, and tag partners are friends', () => {
    const w = createGame({ seed: 4 });
    const n = Object.values(w.relations ?? {});
    expect(n.filter((v) => v >= 40).length).toBeGreaterThan(20);
    expect(n.filter((v) => v <= -40).length).toBeGreaterThan(3);
    const team = Object.values(w.teams ?? {}).find((t) => t.kind === 'tag' && t.disbandedDay === undefined)!;
    expect(friendsOf(w, team.memberIds[0]).map((x) => x.id)).toContain(team.memberIds[1]);
  });

  it('friends lift morale and pull a signing; enemies get stiff in the ring', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const [a, b, c] = rosterOf(w, me);
    w.relations = {};
    const base = computeHappiness(w, a, {}).target;
    setRelation(w, a.id, b.id, 80);
    expect(computeHappiness(w, a, {}).target).toBeGreaterThan(base);
    setRelation(w, a.id, c.id, -90);
    expect(relationsOf(w, a.id).length).toBe(2);
    const free = Object.values(w.wrestlers).find((x) => !x.contract && !x.retired)!;
    const before = interestIn(w, free, me);
    setRelation(w, free.id, b.id, 70);
    expect(interestIn(w, free, me)).toBeGreaterThan(before);
    let stiff = 0;
    for (let i = 0; i < 40; i++) stiff += relationInMatch(w, [[a], [c]], new Rng(i)).stiff.length;
    expect(stiff).toBeGreaterThan(3);
  });

  it('losing a friend hurts morale, and the room has leaders', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const [a, b] = rosterOf(w, me);
    setRelation(w, a.id, b.id, 80);
    const m = b.morale;
    release(w, a.id, me);
    expect(b.morale).toBeLessThan(m);
    expect(lockerRoomLeaders(w, 'p_wes').length).toBeGreaterThan(0);
  });
});

import { runEvent } from '../src/engine';

describe('dark matches', () => {
  it("a dark match doesn't count for the show rating or its time, and builds less", () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const ev = nextShow(w, me);
    const ros = rosterOf(w, me);
    const m = (a: string, b: string, dark?: boolean) => ({ id: `${a}${b}`, kind: 'match', sides: [[a], [b]], matchType: 'singles', minutes: 10, winner: 0, finish: 'clean', ...(dark ? { dark } : {}) } as MatchSegment);
    ev.card = [m(ros[4].id, ros[5].id, true), m(ros[0].id, ros[1].id), m(ros[2].id, ros[3].id)];
    expect(cardIssues(w, ev, [{ ...m(ros[4].id, ros[5].id, true), titleId: Object.values(w.titles).find((t) => t.promotionId === me)!.id }]).some((i) => /dark match/.test(i.text))).toBe(true);
    const res = runEvent(w, ev, new Rng(3));
    const darkRes = res.segments[0];
    expect(Math.abs(Object.values(darkRes.popularityChanges).reduce((a, b) => a + Math.abs(b), 0))).toBeLessThan(
      Object.values(res.segments[2].popularityChanges).reduce((a, b) => a + Math.abs(b), 0) + 0.01);
  });
});

import { activePromotions, closePromotion, foundPromotion, worksFor } from '../src/engine';

describe('world history', () => {
  it('a company can open and close, and the world carries on', () => {
    const w = createGame({ seed: 4 });
    const p = foundPromotion(w, new Rng(5))!;
    expect(p).toBeDefined();
    expect(rosterOf(w, p.id).length).toBeGreaterThanOrEqual(10);
    expect(Object.values(w.titles).some((t) => t.promotionId === p.id)).toBe(true);
    advanceDays(w, 14, { autoBookPlayer: true });
    expect(Object.values(w.events).some((e) => e.promotionId === p.id && e.result)).toBe(true);
    closePromotion(w, p, 'for a test');
    expect(Object.values(w.wrestlers).some((x) => worksFor(x, p.id))).toBe(false);
    expect(activePromotions(w).some((x) => x.id === p.id)).toBe(false);
    advanceDays(w, 21, { autoBookPlayer: true });
    expect(Object.values(w.events).some((e) => e.promotionId === p.id && e.day > p.closed!)).toBe(false);
    expect(w.chronicle!.map((c) => c.kind)).toEqual(expect.arrayContaining(['founded', 'closed']));
  });

  it('a broke AI company folds or is sold after months in debt', () => {
    const w = createGame({ seed: 4 });
    const local = activePromotions(w).find((p) => p.size === 'local' && p.id !== w.playerPromotionId)!;
    const big = w.promotions.p_abw;
    local.money = -1e9; big.money = -1e9;
    advanceDays(w, 7 * 22, { autoBookPlayer: true });
    expect(local.closed).toBeDefined();
    expect(big.closed).toBeUndefined();
    expect(big.money).toBeGreaterThan(-1e9);
  }, 60_000);
});
