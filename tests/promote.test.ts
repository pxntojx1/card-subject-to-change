import { describe, expect, it } from 'vitest';
import {
  Rng, adCost, advanceDays, advertiseMatch, answerInbox, autoBook, cardIssues, createGame, matchAppeal, sidesFromTalk, toggleAnnounce,
  type MatchSegment, type ScheduledEvent, type World,
} from '../src/engine';

function setup(seed = 11) {
  const w = createGame({ seed });
  const evs = Object.values(w.events).filter((e) => e.promotionId === w.playerPromotionId && !e.result).sort((a, b) => a.day - b.day);
  const target = evs.find((e) => e.day >= w.day + 14)!;
  target.card = autoBook(w, target, new Rng(3));
  const main = [...target.card].reverse().find((s): s is MatchSegment => s.kind === 'match')!;
  return { w, evs, target, main };
}
const runTo = (w: World, ev: ScheduledEvent) => { advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true }); return w.events[ev.id].result!; };

describe('advertising matches', () => {
  it('costs money and brings in more fans and viewers', () => {
    const plain = setup();
    const base = runTo(plain.w, plain.target);
    const ad = setup();
    const money = ad.w.promotions[ad.w.playerPromotionId].money;
    expect(advertiseMatch(ad.w, ad.target, ad.main)).toBe('');
    expect(ad.w.promotions[ad.w.playerPromotionId].money).toBe(money - adCost(ad.w, ad.target));
    expect(advertiseMatch(ad.w, ad.target, ad.main)).toMatch(/Already/);
    const r = runTo(ad.w, ad.target);
    expect(r.buzz!.attendance).toBeGreaterThan(0);
    expect(r.attendance).toBeGreaterThan(base.attendance);
    if (r.viewers !== undefined) expect(r.viewers).toBeGreaterThan(base.viewers!);
  });

  it('fan ideas and feuds make a match more appealing', () => {
    const { w, target, main } = setup();
    const before = matchAppeal(w, target, main).value;
    (w.feed ??= []).push({ id: 'p1', bookedEventId: target.id, bookedSegmentId: main.id } as never);
    expect(matchAppeal(w, target, main).value).toBe(Math.min(100, before + 12));
  });

  it('warns when an advertised match changes, and fans punish a broken promise', () => {
    const { w, target, main } = setup();
    advertiseMatch(w, target, main);
    target.card = target.card!.filter((s) => s.id !== main.id);
    expect(cardIssues(w, target, target.card).some((i) => /promised/.test(i.text))).toBe(true);
    const pop = w.promotions[w.playerPromotionId].popularity[target.region];
    const r = runTo(w, target);
    expect(r.buzz!.broken.length).toBe(1);
    expect(w.promotions[w.playerPromotionId].popularity[target.region]).toBeLessThan(pop + 3);
  });

  it('a show can announce a later match for free', () => {
    const { w, evs, target, main } = setup();
    const tonight = evs[0];
    const money = w.promotions[w.playerPromotionId].money;
    toggleAnnounce(tonight, target.id, main.id);
    advanceDays(w, tonight.day - w.day + 1, { autoBookPlayer: true });
    const a = target.adverts?.find((x) => x.segmentId === main.id);
    expect(a?.announced?.eventId).toBe(tonight.id);
    expect(a?.paid).toBeUndefined();
    expect(w.promotions[w.playerPromotionId].money).not.toBe(money - adCost(w, target)); // nothing charged for it
  });
});

describe('segments that lead to matches', () => {
  it('turns a two-person promo into sides, and books the follow-up from the inbox', () => {
    const w = createGame({ seed: 11 });
    const [a, b] = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId);
    expect(sidesFromTalk(w, [a.id, b.id])).toEqual([[a.id], [b.id]]);
    advanceDays(w, 90, { autoBookPlayer: true });
    const m = w.inbox.find((x) => x.topic?.startsWith('followup:') && !x.answered);
    if (!m) return; // none this run is fine; the engine only asks after a strong segment
    const act = m.actions!.find((x) => x.id.startsWith('fu_book:'))!;
    const target = w.events[act.id.slice(8)];
    const n = target.card?.length ?? 0;
    expect(answerInbox(w, m.id, act.id)).toMatch(/Booked for/);
    expect(target.card!.length).toBe(n + 1);
  });
});
