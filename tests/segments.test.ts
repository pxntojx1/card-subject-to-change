import { describe, expect, it } from 'vitest';
import {
  bookPending, pendingToDecide,
  Rng, TALK_STYLES, advanceDays, cardIssues, createGame, findFeud, newMatch, newTalk, nextPlayerShow, rateTalkSegment, restyleTalk,
  talkContext, type MatchSegment, type TalkSegment, type World,
} from '../src/engine';

const mine = (w: World) => Object.values(w.wrestlers)
  .filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired && (x.injuredUntil ?? -1) < w.day)
  .filter((x) => !Object.values(w.titles).some((t) => t.holderIds.includes(x.id)));

function setup(seed: number, style: TalkSegment['style']) {
  const w = createGame({ seed });
  const ev = nextPlayerShow(w)!;
  const [a, b, c, d] = mine(w).filter((x) => !findFeud(w, [x.id], mine(w).map((y) => y.id)));
  const talk = newTalk(w, 'promo', style);
  talk.participants = [a.id, b.id];
  talk.targets = [b.id];
  const m = newMatch(w);
  m.sides = [[c.id], [d.id]];
  ev.card = [talk, m];
  return { w, ev, a, b, talk };
}

describe('segment types', () => {
  it('a challenge starts a rivalry, decides who looked better and leaves the match for the player to book', () => {
    const { w, ev, a, b, talk } = setup(4, 'challenge');
    expect(findFeud(w, [a.id], [b.id])).toBeUndefined();
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    const r = w.events[ev.id].result!.segments.find((s) => s.segmentId === talk.id)!;
    expect(r.story?.length).toBeGreaterThan(0);
    expect([0, 1]).toContain(r.upperHand);
    expect(findFeud(w, [a.id], [b.id])).toBeTruthy();
    const pending = pendingToDecide(w);
    expect(pending).toHaveLength(1);
    const next0 = Object.values(w.events).filter((e) => e.promotionId === w.playerPromotionId && !e.result).sort((x, y) => x.day - y.day)[0];
    expect((next0.card ?? []).some((s) => s.kind === 'match' && s.sides.flat().includes(a.id) && s.sides.flat().includes(b.id))).toBe(false);
    bookPending(w, pending[0].id, 'show');
    expect(pendingToDecide(w)).toHaveLength(0);
    const next = Object.values(w.events).filter((e) => e.promotionId === w.playerPromotionId && !e.result).sort((x, y) => x.day - y.day)[0];
    const booked = next.card!.find((s) => s.kind === 'match' && s.sides.flat().includes(a.id) && s.sides.flat().includes(b.id)) as MatchSegment;
    expect(booked).toBeTruthy();
    expect(booked.feudId).toBe(findFeud(w, [a.id], [b.id])!.id);
  });

  it('attackers always get the upper hand and the feud gets hotter than from a promo', () => {
    const hot = setup(9, 'attack');
    advanceDays(hot.w, hot.ev.day - hot.w.day + 1, { autoBookPlayer: true });
    const r = hot.w.events[hot.ev.id].result!.segments.find((s) => s.segmentId === hot.talk.id)!;
    expect(r.upperHand).toBe(0);
    const attackHeat = findFeud(hot.w, [hot.a.id], [hot.b.id])!.heat;

    const calm = setup(9, 'interview');
    calm.talk.targets = undefined;
    const f = { id: 'fx', promotionId: calm.w.playerPromotionId, sideA: [calm.a.id], sideB: [calm.b.id], heat: 20, startDay: calm.w.day };
    calm.w.feuds[f.id] = f;
    calm.talk.feudId = f.id;
    advanceDays(calm.w, calm.ev.day - calm.w.day + 1, { autoBookPlayer: true });
    expect(attackHeat).toBeGreaterThan(calm.w.feuds.fx.heat);
  });

  it('two-sided types need someone on both sides', () => {
    const { w, ev, talk } = setup(3, 'faceoff');
    talk.targets = [];
    expect(cardIssues(w, ev, ev.card!).some((i) => i.segmentId === talk.id && i.level === 'error')).toBe(true);
  });

  it('a celebration needs a champion, a debut needs someone not seen lately', () => {
    const w = createGame({ seed: 5 });
    const champ = w.wrestlers[Object.values(w.titles).find((t) => t.promotionId === w.playerPromotionId && t.holderIds.length === 1)!.holderIds[0]];
    const plain = mine(w)[0];
    const rate = (style: TalkSegment['style'], ids: string[]) => {
      const seg = restyleTalk({ ...newTalk(w, 'promo'), participants: ids, minutes: 4 }, style!);
      const ctx = talkContext(w, seg, w.day);
      let sum = 0;
      for (let i = 0; i < 40; i++) sum += rateTalkSegment({ kind: seg.kind, style, participants: ids.map((id) => w.wrestlers[id]), minutes: 4, context: ctx }, new Rng(i)).rating;
      return sum / 40;
    };
    expect(rate('celebration', [champ.id]) - rate('promo', [champ.id])).toBeGreaterThan(0);
    expect(rate('celebration', [plain.id]) - rate('promo', [plain.id])).toBeLessThan(-4);
    plain.lastAppearanceDay = w.day - 1;
    const seen = rate('debut', [plain.id]);
    plain.lastAppearanceDay = undefined;
    expect(rate('debut', [plain.id])).toBeGreaterThan(seen + 8);
  });

  it('every type has a label and a sensible length', () => {
    for (const info of Object.values(TALK_STYLES)) {
      expect(info.label.length).toBeGreaterThan(0);
      expect(info.ideal[0]).toBeLessThanOrEqual(info.ideal[1]);
    }
  });
});
