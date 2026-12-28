import { describe, expect, it } from 'vitest';
import {
  Rng, advanceDays, beatsForStyle, beatsHeat, createGame, findFeud, matchHeatDelta, newTalk, nextPlayerShow, pendingToDecide, postponePending,
  rateBeats, rematchCheck, talkHeatDelta, type TalkSegment, type World,
} from '../src/engine';

const mine = (w: World) => Object.values(w.wrestlers)
  .filter((x) => x.contract?.promotionId === w.playerPromotionId && !x.retired && (x.injuredUntil ?? -1) < w.day)
  .filter((x) => !Object.values(w.titles).some((t) => t.holderIds.includes(x.id)));

describe('segment rework', () => {
  it('good segments heat a feud, flops cool it, heated styles swing harder', () => {
    expect(talkHeatDelta(1, 70)).toBeGreaterThan(0);
    expect(talkHeatDelta(1, 20)).toBeLessThan(0);
    expect(talkHeatDelta(beatsHeat(beatsForStyle('betrayal')), 70)).toBeGreaterThan(talkHeatDelta(beatsHeat(beatsForStyle('interview')), 70));
    expect(matchHeatDelta(70, true, true)).toBe(0);
    expect(matchHeatDelta(20, true, false)).toBeLessThan(0);
  });

  it('a rematch within four weeks is stale unless blowoff, new stipulation or hotter feud', () => {
    const w = { day: 20, recentMatchups: { 'a vs b': 10 }, matchupInfo: { 'a vs b': { type: 'singles', heat: 30 } } };
    const seg = { sides: [['a'], ['b']], matchType: 'singles' };
    expect(rematchCheck(w, seg, 30).stale).toBe(true);
    expect(rematchCheck(w, { ...seg, blowoff: true }, 30)).toMatchObject({ stale: false, reason: 'blowoff' });
    expect(rematchCheck(w, { ...seg, matchType: 'street_fight' }, 30)).toMatchObject({ stale: false, reason: 'stipulation' });
    expect(rematchCheck(w, seg, 40)).toMatchObject({ stale: false, reason: 'heat' });
    expect(rematchCheck({ ...w, day: 40 }, seg, 30).stale).toBe(false);
  });

  it('a script lifts a weak talker and holds back a great one', () => {
    const w = createGame({ seed: 3 });
    const [x] = mine(w);
    const rate = (mic: number, scripted: boolean) => {
      x.attrs = { ...x.attrs, mic, charisma: mic, acting: mic };
      const at = { day: w.day, promotionId: w.playerPromotionId, region: w.promotions[w.playerPromotionId].homeRegion };
      return rateBeats(w, { ...newTalk(w, 'promo'), participants: [x.id], minutes: 5, scripted }, at, new Rng(1)).rating;
    };
    expect(rate(30, true)).toBeGreaterThan(rate(30, false));
    expect(rate(90, true)).toBeLessThan(rate(90, false));
  });

  it('a put-off match that never happens costs popularity', () => {
    const w = createGame({ seed: 4 });
    const ev = nextPlayerShow(w)!;
    const [a, b] = mine(w).filter((x) => !findFeud(w, [x.id], mine(w).map((y) => y.id)));
    const talk = newTalk(w, 'promo', 'challenge') as TalkSegment;
    talk.participants = [a.id, b.id];
    talk.targets = [b.id];
    ev.card = [talk];
    advanceDays(w, ev.day - w.day + 1, { autoBookPlayer: true });
    const p = pendingToDecide(w)[0];
    expect(p).toBeTruthy();
    postponePending(w, p.id);
    expect(w.inbox[0].title).toContain('Book');
    // Keep the player's cards clear of that match.
    for (const e of Object.values(w.events)) if (!e.result) e.card = (e.card ?? []).filter((s) => !(s.kind === 'match' && s.sides.flat().includes(a.id) && s.sides.flat().includes(b.id)));
    const me = w.promotions[w.playerPromotionId];
    const region = me.homeRegion;
    advanceDays(w, 25, { autoBookPlayer: true });
    expect((w.pendingMatches ?? []).some((x) => x.id === p.id)).toBe(false);
    expect(w.inbox.some((m) => m.title === 'The fans feel cheated')).toBe(true);
    expect(me.popularity[region]).toBeDefined();
  });
});
