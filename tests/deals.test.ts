import { describe, expect, it } from 'vitest';
import {
  Rng, advanceDays, autoBook, availableRoster, bookedElsewhere, canOffer, cardIssues, clauseFactor, contractWith, createGame, demands, hireAsManager, negotiate,
  policyOf, release, releaseCost, ringsideEffect, rosterOf, setManager, sign, weeklyClauses, withMouthpiece, worksFor,
  type MatchSegment, type World, type Wrestler,
} from '../src/engine';

const indie = (w: World): Wrestler => {
  // Someone on a non-exclusive deal at a promotion other than the player's.
  const x = Object.values(w.wrestlers).find((y) => y.contract && !y.contract.exclusive && y.contract.promotionId !== w.playerPromotionId && !y.retired)!;
  return x;
};

describe('exclusive and non-exclusive deals', () => {
  it('the biggest promotion signs only exclusive deals by default, local ones only non-exclusive', () => {
    const w = createGame({ seed: 4 });
    expect(policyOf(w.promotions.p_wes)).toBe('exclusive');
    const local = Object.values(w.promotions).find((p) => p.size === 'local');
    if (local) expect(policyOf(local)).toBe('open');
  });

  it('a non-exclusive wrestler can take a side deal and works for both', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    w.promotions[me].contractPolicy = 'mixed';
    const x = indie(w);
    const home = x.contract!.promotionId;
    expect(canOffer(w, x, me)).toBe(true);
    const offer = { ...demands(w, x, me, 'per_appearance', 26, false) };
    offer.amount *= 2;
    const r = negotiate(w, x.id, me, offer);
    expect(r.status).toBe('accepted');
    expect(worksFor(x, me)).toBe(true);
    expect(worksFor(x, home)).toBe(true);
    expect(rosterOf(w, me).map((y) => y.id)).toContain(x.id);
    // Releasing the side deal leaves the main one.
    release(w, x.id, me);
    expect(worksFor(x, me)).toBe(false);
    expect(x.contract?.promotionId).toBe(home);
  });

  it('an exclusive offer makes them leave their other deals', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    w.promotions[me].contractPolicy = 'mixed';
    const x = indie(w);
    const offer = { ...demands(w, x, me, 'written', 52, true) };
    offer.amount *= 2;
    expect(negotiate(w, x.id, me, offer).status).toBe('accepted');
    expect(x.contract?.promotionId).toBe(me);
    expect(x.contract?.exclusive).toBe(true);
    expect(x.sideDeals).toBeUndefined();
  });

  it('a promotion refuses deals its policy does not allow', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    w.promotions[me].contractPolicy = 'exclusive';
    const x = indie(w);
    expect(negotiate(w, x.id, me, { type: 'per_appearance', amount: 99999, weeks: 26, exclusive: false }).status).toBe('refused');
  });

  it('nobody is booked by two promotions on the same night', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    w.promotions[me].contractPolicy = 'mixed';
    const x = indie(w);
    sign(w, x, me, { type: 'per_appearance', amount: 500, weeks: 26, exclusive: false });
    const mine = Object.values(w.events).filter((e) => e.promotionId === me && !e.result).sort((a, b) => a.day - b.day)[0];
    const theirs = { ...Object.values(w.events).find((e) => e.promotionId === x.contract!.promotionId)!, id: 'clash', day: mine.day, result: undefined };
    theirs.card = [{ id: 's1', kind: 'promo', participants: [x.id], minutes: 5 } as never];
    w.events.clash = theirs;
    expect(bookedElsewhere(w, x.id, mine.day, me)?.name).toBe(theirs.name);
    expect(availableRoster(w, me, mine.day).map((y) => y.id)).not.toContain(x.id);
    const card = [{ id: 'm1', kind: 'match', sides: [[x.id], [rosterOf(w, me).find((y) => y.id !== x.id)!.id]], matchType: 'singles', minutes: 10, winner: 0, finish: 'clean' } as MatchSegment];
    expect(cardIssues(w, mine, card).some((i) => i.level === 'error' && /that night/.test(i.text))).toBe(true);
  });

  it('pays side deals and keeps the world running for a few months', () => {
    const w = createGame({ seed: 7 });
    advanceDays(w, 120, { autoBookPlayer: true });
    for (const x of Object.values(w.wrestlers)) {
      for (const sd of x.sideDeals ?? []) {
        expect(x.contract?.exclusive).toBe(false);
        expect(sd.exclusive).toBe(false);
        expect(sd.promotionId).not.toBe(x.contract!.promotionId);
      }
    }
  });
});

describe('clauses', () => {
  it('terms that help them lower the price, terms that help us raise it', () => {
    const w = createGame({ seed: 4 });
    const x = indie(w);
    expect(clauseFactor(w, x, { creative: true })).toBeLessThan(1);
    expect(clauseFactor(w, x, { nameRights: true, noCompete: 26 })).toBeGreaterThan(1);
  });

  it('creative control blocks a clean loss and a turn', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const ev = Object.values(w.events).filter((e) => e.promotionId === me && !e.result).sort((a, b) => a.day - b.day)[0];
    const [a, b] = rosterOf(w, me);
    contractWith(a, me)!.clauses = { creative: true };
    const lose: MatchSegment = { id: 'm1', kind: 'match', sides: [[a.id], [b.id]], matchType: 'singles', minutes: 10, winner: 1, finish: 'clean' } as MatchSegment;
    expect(cardIssues(w, ev, [lose]).some((i) => /creative control/.test(i.text))).toBe(true);
    expect(cardIssues(w, ev, [{ ...lose, finish: 'dq' }]).some((i) => /creative control/.test(i.text))).toBe(false);
    expect(cardIssues(w, ev, [{ ...lose, winner: 0 }]).some((i) => /creative control/.test(i.text))).toBe(false);
  });

  it('an exit clause sets the release fee, and missed dates are paid', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const a = rosterOf(w, me)[0];
    const c = contractWith(a, me)!;
    c.clauses = { buyout: 1234 };
    expect(releaseCost(c)).toBe(1234);
    c.type = 'per_appearance';
    c.clauses = { dates: 4 };
    c.startDay = w.day - 40;
    const before = w.promotions[me].money;
    weeklyClauses(w);
    expect(w.promotions[me].money).toBeLessThan(before);
    expect(w.inbox.some((m) => /missed guaranteed dates/.test(m.title))).toBe(true);
  });

  it('owned ring names stay behind', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const a = rosterOf(w, me)[0];
    const name = a.name;
    contractWith(a, me)!.clauses = { nameRights: true, noCompete: 13 };
    release(w, a.id, me);
    expect(a.name).not.toBe(name);
    expect(a.formerNames).toContain(name);
    expect(a.noCompete?.until).toBeGreaterThan(w.day);
    const other = Object.keys(w.promotions).find((p) => p !== me)!;
    expect(negotiate(w, a.id, other, { type: 'written', amount: 99999, weeks: 52 }).status).toBe('refused');
  });
});

describe('managers', () => {
  it('a manager talks for a wrestler who can\'t', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const roster = rosterOf(w, me);
    const mute = roster.reduce((a, b) => (a.attrs.mic < b.attrs.mic ? a : b));
    const talker = roster.reduce((a, b) => (a.attrs.mic > b.attrs.mic ? a : b));
    setManager(w, mute, talker.id);
    expect(mute.managerId).toBe(talker.id);
    const v = withMouthpiece(w, mute, me);
    expect(v.by?.id).toBe(talker.id);
    expect(v.w.attrs.mic).toBeGreaterThan(mute.attrs.mic);
  });

  it('managers at ringside add to the match and the bond follows results', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const ev = Object.values(w.events).filter((e) => e.promotionId === me && !e.result).sort((a, b) => a.day - b.day)[0];
    const [a, b, m] = rosterOf(w, me);
    m.attrs.charisma = 95;
    setManager(w, a, m.id);
    const bond = a.managerBond!;
    const seg = { id: 'x', kind: 'match', sides: [[a.id], [b.id]], matchType: 'singles', minutes: 10, winner: 0, finish: 'clean' } as MatchSegment;
    const fx = ringsideEffect(w, ev, seg, new Rng(1));
    expect(fx.bonus).not.toBe(0);
    expect(a.managerBond).toBe(bond + 2);
  });

  it('a retired wrestler can come back as a manager only, and never wrestles', () => {
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const legend = Object.values(w.wrestlers).find((x) => x.retired)!;
    if (!legend) return;
    hireAsManager(w, legend, me);
    expect(worksFor(legend, me)).toBe(true);
    expect(legend.managerOnly).toBe(true);
    const ev = Object.values(w.events).filter((e) => e.promotionId === me && !e.result).sort((a, b) => a.day - b.day)[0];
    expect(availableRoster(w, me, ev.day).map((x) => x.id)).not.toContain(legend.id);
    expect(autoBook(w, ev, new Rng(2)).some((s) => s.kind === 'match' && s.sides.flat().includes(legend.id))).toBe(false);
  });
});
