import { describe, expect, it } from 'vitest';
import {
  Rng, academyOf, advanceDay, autoBook, createGame, ideaBookedOn, nextIntakeDay, nextPlayerShow, setRecruit,
  type MatchSegment, type Post,
} from '../src/engine';

describe('assistant booking', () => {
  it('keeps what the player already booked and fills around it', () => {
    const w = createGame({ seed: 3 });
    const ev = nextPlayerShow(w)!;
    const rng = new Rng(5);
    const mine = autoBook(w, ev, rng).find((s): s is MatchSegment => s.kind === 'match')!;
    mine.minutes = 22;
    ev.card = [mine];
    const card = autoBook(w, ev, rng);
    expect(card).toContain(mine);
    expect(mine.minutes).toBe(22);
    expect(card.length).toBeGreaterThan(1);
    const inMatches = card.filter((s): s is MatchSegment => s.kind === 'match').flatMap((m) => m.sides.flat());
    expect(new Set(inMatches).size).toBe(inMatches.length);
  });
});

describe('fan ideas', () => {
  it('stop counting as booked once the segment leaves the card', () => {
    const w = createGame({ seed: 3 });
    const ev = nextPlayerShow(w)!;
    const seg = autoBook(w, ev, new Rng(1)).find((s): s is MatchSegment => s.kind === 'match')!;
    ev.card = [seg];
    const post = { idea: { kind: 'dream_match', wrestlerIds: seg.sides.flat() }, bookedEventId: ev.id, bookedSegmentId: seg.id } as Post;
    expect(ideaBookedOn(w, post)).toBe(ev);
    ev.card = [];
    expect(ideaBookedOn(w, post)).toBeUndefined();
  });
});

describe('academy', () => {
  it('a class arrives on the day the academy page promises', () => {
    const w = createGame({ seed: 3 });
    w.onboarded = true;
    setRecruit(w, 'school_basic');
    const due = nextIntakeDay(w)!;
    const a = academyOf(w.promotions[w.playerPromotionId]);
    while (w.day < due) {
      expect(a.prospects?.length ?? 0).toBe(0);
      advanceDay(w, { autoBookPlayer: true });
    }
    expect(a.prospects!.length).toBeGreaterThan(0);
  });
});

describe('contract messages', () => {
  it('"Open talks" is answered once we make an offer', async () => {
    const { freeAgents, negotiate, demands, needsAnswer } = await import('../src/engine');
    const w = createGame({ seed: 4 });
    const me = w.playerPromotionId;
    const fa = freeAgents(w).find((x) => demands(w, x, me).interest >= 30)!;
    w.inbox.push({ id: 'm_test', day: w.day, category: 'news', title: 'Fans are buzzing', body: '', read: false,
      ref: { type: 'wrestler', id: fa.id }, actions: [{ id: 'open_contract', label: 'Open talks' }] } as never);
    const msg = w.inbox.find((m) => m.id === 'm_test')!;
    expect(needsAnswer(msg)).toBe(true);
    const want = demands(w, fa, me);
    negotiate(w, fa.id, me, { type: 'written', amount: Math.round(want.amount * 0.5), weeks: want.weeks });
    expect(needsAnswer(msg)).toBe(false);
  });
});

describe('injured champions', async () => {
  const E = await import('../src/engine');
  const setup = (out: number) => {
    const w = createGame({ seed: 6 });
    const t = E.promotionTitles(w, w.playerPromotionId).find((x) => x.division === 'world')!;
    const champ = w.wrestlers[t.holderIds[0]];
    champ.injuredUntil = w.day + out;
    champ.outReason = 'injury';
    E.dailyTitles(w);
    return { w, t, champ };
  };

  it('waits out a short injury', () => {
    const { w, t, champ } = setup(9);
    expect(t.holderIds).toEqual([champ.id]);
    expect(t.absence?.choice).toBe('wait');
    expect(w.inbox.some((m) => E.needsAnswer(m))).toBe(false);
  });

  it('vacates after a long one', () => {
    const { t } = setup(60);
    expect(t.holderIds).toEqual([]);
  });

  it('asks in between, and an interim champion is unified when the champion returns', () => {
    const { w, t, champ } = setup(25);
    const msg = w.inbox.find((m) => m.topic === `title:${t.id}`)!;
    expect(msg.actions!.map((a) => a.id)).toEqual(['title_interim', 'title_vacate', 'title_wait']);
    E.answerInbox(w, msg.id, 'title_interim');
    const interim = E.interimOf(w, t)!;
    expect(interim.name).toBe(`Interim ${t.name}`);
    expect(E.titleBookingDraft(w, msg.topic!, 'title_interim')?.titleId).toBe(interim.id);
    // Someone wins the interim belt, then the champion heals.
    const other = Object.values(w.wrestlers).find((x) => x.contract?.promotionId === w.playerPromotionId && x.gender === champ.gender && x.id !== champ.id && !x.injuredUntil)!;
    interim.holderIds = [other.id];
    interim.history.push({ holderIds: [other.id], wonDay: w.day, defenses: 0 });
    delete champ.injuredUntil;
    E.dailyTitles(w);
    const reminder = w.inbox.find((m) => m.topic === `unify:${t.id}`)!;
    expect(E.needsAnswer(reminder)).toBe(true);
    const match = E.titleBookingDraft(w, reminder.topic!, 'book_unify')!;
    expect(match.sides).toEqual([[champ.id], [other.id]]);
    // The interim champion wins the unification match.
    match.winner = 1;
    t.holderIds = [other.id];
    expect(E.unifyAfterMatch(w, match)).toContain('UNIFIED');
    expect(t.holderIds).toEqual([other.id]);
    expect(interim.retired).toBe(true);
    expect(E.promotionTitles(w, w.playerPromotionId)).not.toContain(interim);
  });
});

describe('managing titles', async () => {
  const E = await import('../src/engine');

  it('a new title is crowned in a real show, and only the right people can win it', () => {
    const w = createGame({ seed: 8 });
    w.onboarded = true;
    const t = E.createTitle(w, w.playerPromotionId, { name: 'ANW Television Championship', division: 'secondary', gender: 'male' });
    expect(t.holderIds).toEqual([]);
    const ev = E.nextPlayerShow(w)!;
    ev.card = E.autoBook(w, ev, new E.Rng(2));
    const onCard = new Set(ev.card.flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants)));
    const free = Object.values(w.wrestlers).filter((x) => x.contract?.promotionId === w.playerPromotionId && !onCard.has(x.id) && !x.injuredUntil);
    const [a, b] = free.filter((x) => x.gender === 'male');
    const woman = free.find((x) => x.gender === 'female')!;
    const bad = E.titleMatchDraft(w, t.id, [[a.id], [woman.id]]);
    expect(E.cardIssues(w, ev, [bad]).some((i) => i.level === 'error' && i.text.includes("can't hold"))).toBe(true);
    ev.card.unshift(E.titleMatchDraft(w, t.id, [[a.id], [b.id]]));
    while (!ev.result) E.advanceDay(w, { autoBookPlayer: true });
    expect(t.holderIds).toEqual([a.id]);
    expect(E.titleRecords(w, t).current?.holderIds).toEqual([a.id]);
  });

  it('retiring a belt nobody ever held removes it; a used one is kept as history', () => {
    const w = createGame({ seed: 8 });
    const fresh = E.createTitle(w, w.playerPromotionId, { name: 'Test Belt', division: 'secondary', gender: 'any' });
    E.retireTitle(w, fresh);
    expect(w.titles[fresh.id]).toBeUndefined();
    const old = E.promotionTitles(w, w.playerPromotionId)[0];
    E.retireTitle(w, old);
    expect(w.titles[old.id].retired).toBe(true);
    expect(old.holderIds).toEqual([]);
    expect(E.promotionTitles(w, w.playerPromotionId)).not.toContain(old);
  });
});

describe('title history', async () => {
  const E = await import('../src/engine');

  it('records how titles are won, defended and lost, and survives export and import', () => {
    const w = createGame({ seed: 12 });
    E.advanceDays(w, 200, { autoBookPlayer: true });
    const reigns = Object.values(w.titles).flatMap((t) => t.history);
    const won = reigns.filter((h) => h.wonAt);
    expect(won.length).toBeGreaterThan(0);
    expect(won.every((h) => h.wonAt!.eventName && h.holderNames?.length)).toBe(true);
    expect(reigns.some((h) => (h.defenseLog?.length ?? 0) > 0)).toBe(true);
    expect(reigns.filter((h) => h.lostDay !== undefined).every((h) => h.endedBy)).toBe(true);

    // Releasing a champion closes the reign.
    const t = E.promotionTitles(w, w.playerPromotionId).find((x) => x.holderIds.length === 1)!;
    const champ = t.holderIds[0];
    E.release(w, champ);
    expect(t.history[t.history.length - 1]).toMatchObject({ endedBy: 'released', lostDay: w.day });

    const db = E.exportDatabase(w);
    const back = E.importDatabase(db);
    expect(back.errors).toEqual([]);
    const w2 = back.world!;
    for (const t1 of Object.values(w.titles)) {
      const t2 = Object.values(w2.titles).find((x) => x.name === t1.name && x.promotionId === t1.promotionId)!;
      expect(t2.history.length).toBe(t1.history.length);
      expect(t2.history.map((h) => E.reignHolders(w2, h))).toEqual(t1.history.map((h) => E.reignHolders(w, h)));
      expect(t2.history.map((h) => h.defenses)).toEqual(t1.history.map((h) => h.defenses));
    }
  });
});

describe('free agent rumours', () => {
  it('a women-only promotion only hears about women, and can pass on them', async () => {
    const { advanceDays, settleContractMessages } = await import('../src/engine');
    const w = createGame({ seed: 7, playerPromotionId: 'p_wonder' });
    expect(w.promotions[w.playerPromotionId].womenOnly).toBe(true);
    expect(talksCount(w)).toBe(0);
    advanceDays(w, 200, { autoBookPlayer: true });
    const talks = w.inbox.filter((m) => m.actions?.some((a) => a.id === 'open_contract') && m.ref?.type === 'wrestler');
    expect(talks.length).toBeGreaterThan(0);
    for (const m of talks) expect(w.wrestlers[m.ref!.id].gender).toBe('female');
    const m = talks.find((x) => !x.answered);
    if (m) { settleContractMessages(w, m.ref!.id, 'pass'); expect(m.answered).toBe('pass'); }
  });
});

function talksCount(w: ReturnType<typeof createGame>) { return w.inbox.filter((m) => m.actions?.some((a) => a.id === 'open_contract')).length; }
