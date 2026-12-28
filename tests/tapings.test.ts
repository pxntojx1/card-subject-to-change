import { describe, expect, it } from 'vitest';
import {
  advanceDay, advanceDays, adProblem, cancelShow, cardIssues, cardsTonight, championFor, createGame, createShow, dateOf, displaced, draftOf, episodesAt,
  episodesOf, exportDatabase, fillCard, isOpen, Rng, startFeud, maxEpisodes, migrateWorld, nightOf, plannedDates, promotionTitles, recordable, rosterOf, showCosts, spoilers, tapingCosts,
  tapingsOf, toDoList, updateShow, upcomingEvents, weekday, wouldRecord, type MatchSegment, type ScheduledEvent, type ShowDraft, type TalkSegment, type World,
} from '../src/engine';

const base = { durationMinutes: 120, venueSize: 'hall' as const, production: 2 as const, dayOfWeek: 0, weekOfMonth: -1, month: 0 };
const oneOff = (name: string, day: number, more: Partial<ShowDraft> = {}): ShowDraft => ({ ...base, name, kind: 'special', frequency: 'once', day, ...more });
const me = (w: World) => w.promotions[w.playerPromotionId];
const mineOn = (w: World, day: number) => Object.values(w.events).filter((e) => e.promotionId === w.playerPromotionId && e.day === day);
/** A day from `from` on with none of the player's shows. */
const freeDay = (w: World, from: number) => { let d = from; while (mineOn(w, d).length) d++; return d; };
const weekly = (w: World) => recordable(w)[0];

/** A game with a taping of the player's weekly show, `n` episodes, on the next free day from `from`. */
function taped(n = 3, seed = 2, from = 3) {
  const w = createGame({ seed });
  const show = weekly(w);
  const day = freeDay(w, from);
  const why = createShow(w, { ...oneOff('Studio Night', day), kind: 'taping', records: { showId: show.id, episodes: n } });
  expect(why).toBe('');
  const t = Object.values(w.events).find((e) => e.kind === 'taping')!;
  return { w, show, day, t };
}

const match = (id: string, a: string, b: string, more: Partial<MatchSegment> = {}): MatchSegment =>
  ({ id, kind: 'match', sides: [[a], [b]], matchType: 'singles', minutes: 10, winner: 0, finish: 'clean', ...more });

describe('as many shows as you like', () => {
  it('has no limit on how many shows a promotion runs', () => {
    const w = createGame({ seed: 2 });
    let made = 0;
    for (let d = 1; made < 20; d++) {
      if (mineOn(w, d).length) continue;
      expect(createShow(w, oneOff(`Night ${++made}`, d))).toBe('');
    }
    expect(me(w).shows.length).toBeGreaterThan(20);
    for (let i = 1; i <= 20; i++) expect(Object.values(w.events).filter((e) => e.name === `Night ${i}`)).toHaveLength(1);
  });

  it('stays bookable and comes off the list of shows once a one-off has run', () => {
    const w = createGame({ seed: 2 });
    const day = freeDay(w, 2);
    expect(createShow(w, oneOff('One Night Only', day))).toBe('');
    const id = me(w).shows.find((s) => s.name === 'One Night Only')!.id;
    advanceDays(w, day + 1, { autoBookPlayer: true });
    expect(me(w).shows.some((s) => s.id === id)).toBe(false);
    const ran = episodesOf(w, id);
    expect(ran).toHaveLength(1);
    expect(ran[0].result?.gate).toBeGreaterThan(0);
    // Its number isn't used again, so its report never counts as another show's.
    expect(createShow(w, oneOff('Another Night', freeDay(w, w.day + 1)))).toBe('');
    expect(me(w).shows.some((s) => s.id === id)).toBe(false);
  });

  it('puts a one-off on the calendar at once, however far away', () => {
    const w = createGame({ seed: 2 });
    expect(createShow(w, oneOff('Next Year', 300))).toBe('');
    expect(mineOn(w, 300).map((e) => e.name)).toEqual(['Next Year']);
    expect(createShow(w, oneOff('Yesterday', -1))).toMatch(/gone by/);
    expect(createShow(w, { ...oneOff('TV', 310), kind: 'weekly_tv' })).toMatch(/regular night/);
  });

  it('takes the date from a weekly show, but not from a card you booked', () => {
    const w = createGame({ seed: 2 });
    const show = weekly(w);
    const [first, second] = [...episodesOf(w, show.id)].sort((a, b) => a.day - b.day);
    expect(displaced(w, oneOff('Big Night', second.day)).map((e) => e.id)).toEqual([second.id]);
    expect(createShow(w, oneOff('Big Night', second.day))).toBe('');
    expect(mineOn(w, second.day).map((e) => e.name)).toEqual(['Big Night']);
    const [a, b] = rosterOf(w, me(w).id);
    first.card = [match('m1', a.id, b.id)];
    expect(createShow(w, oneOff('Too Late', first.day))).toMatch(/already has a card/);
    expect(createShow(w, oneOff('Same Day', second.day))).toMatch(/already has that date/);
    // Called off, the weekly show gets its date back.
    expect(cancelShow(w, me(w).shows.find((s) => s.name === 'Big Night')!.id)).toBe('');
    expect(mineOn(w, second.day).map((e) => e.name)).toEqual([show.name]);
  });

  it('a new monthly show replaces the weekly one on its dates', () => {
    const w = createGame({ seed: 2 });
    const show = weekly(w);
    const draft: ShowDraft = { ...base, name: 'Month End', kind: 'special', frequency: 'monthly', dayOfWeek: show.dayOfWeek, weekOfMonth: 2 };
    expect(createShow(w, draft)).toBe('');
    for (const e of Object.values(w.events).filter((x) => x.name === 'Month End')) expect(mineOn(w, e.day)).toHaveLength(1);
  });

  it('moves a one-off to another date with its card', () => {
    const w = createGame({ seed: 2 });
    const day = freeDay(w, 10);
    createShow(w, oneOff('Movable', day));
    const t = me(w).shows.find((s) => s.name === 'Movable')!;
    const [a, b] = rosterOf(w, me(w).id);
    mineOn(w, day)[0].card = [match('m1', a.id, b.id)];
    const to = freeDay(w, day + 5);
    expect(updateShow(w, t.id, { ...draftOf(t, w), day: to })).toBe('');
    expect(mineOn(w, day)).toHaveLength(0);
    expect(mineOn(w, to)[0].card).toHaveLength(1);
    expect(t.dayOfWeek).toBe(weekday(w.startDate, to));
  });

  it('shows the dates past the bookable weeks, one per day', () => {
    const w = createGame({ seed: 2 });
    const planned = plannedDates(w, w.day, w.day + 120);
    expect(planned.length).toBeGreaterThan(8);
    expect(planned.every((x) => x.day > w.day + 56)).toBe(true);
    expect(new Set(planned.map((x) => x.day)).size).toBe(planned.length);
  });

  it('leaves one-offs and tapings out of an exported database', () => {
    const { w } = taped();
    const mine = exportDatabase(w).promotions!.find((p) => p.id === w.playerPromotionId)!;
    expect(mine.shows!.some((s) => s.name === 'Studio Night')).toBe(false);
    expect(mine.shows!.length).toBeGreaterThan(0);
  });
});

describe('TV tapings', () => {
  it('records the next episodes of a weekly show', () => {
    const { w, show, day, t } = taped(4);
    const eps = episodesAt(w, t);
    expect(eps).toHaveLength(4);
    expect(eps.every((e) => e.templateId === show.id && e.day >= day && nightOf(e) === day)).toBe(true);
    const all = [...episodesOf(w, show.id)].filter((e) => e.day >= day).sort((a, b) => a.day - b.day);
    expect(eps.map((e) => e.id)).toEqual(all.slice(0, 4).map((e) => e.id));
    expect(tapingsOf(w, show.id)).toHaveLength(1);
  });

  it('reaches past the weeks the calendar covers when it needs to', () => {
    const { w, t } = taped(6, 2, 50);
    expect(episodesAt(w, t)).toHaveLength(6);
  });

  it('checks what it records and how much fits in a night', () => {
    const w = createGame({ seed: 2 });
    const show = weekly(w);
    const d = { ...oneOff('Tape', freeDay(w, 3)), kind: 'taping' as const };
    expect(createShow(w, d)).toMatch(/weekly TV show/);
    expect(createShow(w, { ...d, records: { showId: show.id } })).toMatch(/how many/);
    expect(createShow(w, { ...d, records: { showId: show.id, episodes: 9 } })).toMatch(/One night fits/);
    expect(maxEpisodes(60)).toBe(8);
    expect(maxEpisodes(120)).toBe(4);
    expect(maxEpisodes(180)).toBe(2);
    expect(createShow(w, { ...d, frequency: 'weekly', records: { showId: show.id, episodes: 2 } })).toMatch(/once a month/);
  });

  it('costs far less than running every episode on its own', () => {
    const { w, show } = taped(4);
    const one = showCosts(me(w), show, true);
    const four = tapingCosts(me(w), show, show.venueSize, 4, true);
    const sum = (c: typeof one) => c.venue + c.crew + c.tv;
    expect(sum(four)).toBeLessThan(sum(one) * 4 * 0.65);
    expect(four.venue).toBe(one.venue);
  });

  it('asks for every card before the night, and runs them all in it', () => {
    const { w, day, t } = taped(3);
    while (w.day < day) advanceDay(w, { autoBookPlayer: true });
    expect(cardsTonight(w)).toHaveLength(3);
    const stop = advanceDay(w);
    expect(stop.status === 'needs_booking' || stop.status === 'press').toBe(true);
    const money = me(w).money;
    advanceDay(w, { autoBookPlayer: true });
    const r = t.result!;
    expect(r.gate).toBeGreaterThan(0);
    expect(r.costs!.venue).toBe(showCosts(me(w), { ...weekly(w), venueSize: t.venueSize }, true).venue);
    expect(me(w).money).not.toBe(money);
    const later = episodesAt(w, t);
    expect(later).toHaveLength(3);
    expect(later.filter((e) => e.taped).every((e) => !e.result && e.card!.length > 0 && e.taped!.result.segments.length === e.card!.length)).toBe(true);
    expect(later.some((e) => e.taped)).toBe(true);
  });

  it('airs each episode on its day without stopping the calendar', () => {
    const { w, day, t } = taped(3);
    advanceDays(w, day + 1, { autoBookPlayer: true });
    const eps = episodesAt(w, t);
    const cards = eps.map((e) => JSON.stringify(e.card));
    for (const ep of eps) {
      while (w.day < ep.day) advanceDay(w, { autoBookPlayer: true });
      if (ep.result) continue;
      expect(cardsTonight(w).some((e) => e.id === ep.id)).toBe(false);
      const before = me(w).money;
      advanceDay(w, { autoBookPlayer: true });
      expect(ep.taped).toBeUndefined();
      expect(ep.result!.gate).toBe(0);
      expect(ep.result!.expenses).toBe(0);
      expect(ep.result!.viewers).toBeGreaterThan(0);
      expect(ep.result!.tvRevenue).toBeGreaterThan(0);
      expect(ep.result!.attendance).toBe(t.result!.attendance);
      expect(me(w).money).toBeGreaterThan(before - 60_000);
    }
    expect(eps.map((e) => JSON.stringify(e.card))).toEqual(cards);
    expect(w.inbox.some((m) => /Recorded .* at Studio Night/.test(m.body))).toBe(true);
  });

  it("keeps popularity at the taping under wraps until it airs", () => {
    const { w, day, t } = taped(3);
    while (w.day < day) advanceDay(w, { autoBookPlayer: true });
    advanceDay(w, { autoBookPlayer: true });
    const ep = episodesAt(w, t).find((e) => e.taped)!;
    const held = Object.entries(ep.taped!.popularity);
    expect(held.length).toBeGreaterThan(0);
    const last = held.map(([id, r]) => ({ id, d: Object.values(r).reduce((x, y) => x + Math.abs(y!), 0) })).sort((a, b) => b.d - a.d)[0];
    while (w.day < ep.day) advanceDay(w, { autoBookPlayer: true });
    const was = { ...w.wrestlers[last.id].popularity };
    advanceDay(w, { autoBookPlayer: true });
    expect(w.wrestlers[last.id].popularity).not.toEqual(was);
    expect(w.wrestlers[last.id].lastAppearanceDay).toBeGreaterThanOrEqual(ep.day);
  });

  it('heats a feud up week by week, not all at once', () => {
    const { w, day, t } = taped(3);
    while (w.day < day) advanceDay(w, { autoBookPlayer: true });
    const eps = episodesAt(w, t);
    const [a, b] = rosterOf(w, me(w).id).filter((x) => !x.injuredUntil);
    const f = startFeud(w, me(w).id, [a.id], [b.id]);
    f.heat = 30;
    for (const [i, e] of eps.entries()) e.card = [
      { id: `t${i}`, kind: 'promo', participants: [a.id, b.id], minutes: 8, feudId: f.id } as TalkSegment,
      ...fillCard(w, { ...e, card: [] }, new Rng(i + 1)).filter((s) => s.kind === 'match' && !s.sides.flat().some((id) => id === a.id || id === b.id)),
    ];
    advanceDay(w, { autoBookPlayer: true });
    const waiting = eps.filter((e) => e.taped);
    const held = waiting.map((e) => e.taped!.heat[f.id] ?? 0);
    expect(held.some((h) => h > 0)).toBe(true);
    expect(f.heat).toBeLessThan(30 + held.reduce((x, y) => x + Math.max(0, y), 0));
    const last = waiting[waiting.length - 1];
    while (w.day < last.day) advanceDay(w, { autoBookPlayer: true });
    const was = f.heat;
    const gain = last.taped!.heat[f.id] ?? 0;
    advanceDay(w, { autoBookPlayer: true });
    if (gain && !f.endedDay) expect(Math.sign(f.heat - was)).toBe(Math.sign(gain));
  });

  it('locks a recorded card and leaves it alone', () => {
    const { w, day, t } = taped(3);
    advanceDays(w, day + 1, { autoBookPlayer: true });
    const ep = episodesAt(w, t).find((e) => e.taped)!;
    expect(isOpen(ep)).toBe(false);
    const m = ep.card!.find((s): s is MatchSegment => s.kind === 'match')!;
    expect(adProblem(w, ep, m)).toMatch(/recorded/);
    expect(toDoList(w).some((x) => x.to.id === ep.id)).toBe(false);
    const show = weekly(w);
    expect(createShow(w, oneOff('In The Way', ep.day))).toMatch(/already recorded/);
    // Moving the show takes the recorded episodes along.
    const free = [0, 1, 2, 3, 4, 5, 6].find((d) => d !== show.dayOfWeek && !me(w).shows.some((s) => s.dayOfWeek === d))!;
    expect(updateShow(w, show.id, { ...draftOf(show, w), dayOfWeek: free })).toBe('');
    expect(w.events[ep.id]).toBe(ep);
    expect(ep.taped).toBeDefined();
  });

  it('knows a title booked to change hands earlier that night', () => {
    const { w, t } = taped(3);
    const [one, two] = episodesAt(w, t);
    const title = promotionTitles(w, me(w).id).find((x) => x.division === 'world')!;
    const champ = title.holderIds[0];
    const [a, b] = rosterOf(w, me(w).id).filter((x) => x.id !== champ && x.gender === w.wrestlers[champ].gender);
    one.card = [match('m1', champ, a.id, { titleId: title.id, winner: 1 })];
    expect(championFor(w, two, title)).toEqual([a.id]);
    const old = [match('m2', champ, b.id, { titleId: title.id })];
    expect(cardIssues(w, two, old).some((i) => i.level === 'error' && /earlier that night/.test(i.text))).toBe(true);
    expect(cardIssues(w, two, [match('m2', a.id, b.id, { titleId: title.id })]).some((i) => i.level === 'error')).toBe(false);
    expect(championFor(w, one, title)).toEqual([champ]);
  });

  it('repairs a card nobody can wrestle any more', () => {
    const { w, day, t } = taped(3);
    while (w.day < day) advanceDay(w, { autoBookPlayer: true });
    const [one, two] = episodesAt(w, t);
    const title = promotionTitles(w, me(w).id).find((x) => x.division === 'world')!;
    const champ = title.holderIds[0];
    const [a, b, c, d] = rosterOf(w, me(w).id).filter((x) => x.id !== champ && x.gender === w.wrestlers[champ].gender && !x.injuredUntil);
    one.card = [match('m1', champ, a.id, { titleId: title.id, winner: 1 })];
    two.card = [match('m2', champ, b.id, { titleId: title.id }), match('m3', c.id, d.id)];
    advanceDay(w, { autoBookPlayer: true });
    expect(title.holderIds).toEqual([a.id]);
    expect(two.card!.find((s) => s.id === 'm2')).toMatchObject({ sides: [[champ], [b.id]] });
    expect((two.card!.find((s) => s.id === 'm2') as MatchSegment).titleId).toBeUndefined();
    expect(t.result!.changes!.join(' ')).toMatch(/changed hands/);
  });

  it('spreads the assistant’s cards over the roster', () => {
    const { w, day, t } = taped(4, 3);
    advanceDays(w, day + 1, { autoBookPlayer: true });
    const count: Record<string, number> = {};
    for (const e of episodesAt(w, t)) for (const s of e.card!) if (s.kind === 'match') for (const id of s.sides.flat()) count[id] = (count[id] ?? 0) + 1;
    expect(Math.max(...Object.values(count))).toBeLessThanOrEqual(2);
  });

  it('lets go of its episodes when it is cancelled', () => {
    const { w, t, show } = taped(3);
    const eps = episodesAt(w, t);
    const [a, b] = rosterOf(w, me(w).id);
    eps[1].card = [match('m1', a.id, b.id)];
    expect(cancelShow(w, t.templateId)).toBe('');
    expect(w.events[t.id]).toBeUndefined();
    expect(eps.every((e) => e.tapedAt === undefined && nightOf(e) === e.day && w.events[e.id] === e)).toBe(true);
    expect(eps[1].card).toHaveLength(1);
    expect(updateShow(w, show.id, { ...draftOf(show, w), name: 'Renamed' })).toBe('');
  });

  it('a monthly taping covers every week until the next one', () => {
    const w = createGame({ seed: 2 });
    const show = weekly(w);
    const dow = [0, 1, 2, 3, 4, 5, 6].find((d) => !me(w).shows.some((s) => s.dayOfWeek === d))!;
    expect(createShow(w, { ...base, name: 'Monthly Tape', kind: 'taping', frequency: 'monthly', dayOfWeek: dow, weekOfMonth: 1, records: { showId: show.id } })).toBe('');
    advanceDays(w, 100, { autoBookPlayer: true });
    const tapings = Object.values(w.events).filter((e) => e.kind === 'taping' && e.result);
    expect(tapings.length).toBeGreaterThanOrEqual(3);
    for (const t of tapings) expect(episodesAt(w, t).length).toBeGreaterThanOrEqual(3);
    const from = tapings.sort((a, b) => a.day - b.day)[0].day;
    const ran = [...episodesOf(w, show.id)].filter((e) => e.day > from && e.result);
    expect(ran.every((e) => e.tapedAt)).toBe(true);
    // Every date has one show on the air at most, and nothing is left waiting in the past.
    expect(Object.values(w.events).filter((e) => e.taped && e.day < w.day)).toHaveLength(0);
  });

  it('can record the same night the show airs', () => {
    const w = createGame({ seed: 2 });
    const show = weekly(w);
    const first = [...episodesOf(w, show.id)].sort((a, b) => a.day - b.day)[0];
    expect(createShow(w, { ...oneOff('Double Duty', first.day), kind: 'taping', records: { showId: show.id, episodes: 2 } })).toBe('');
    expect(mineOn(w, first.day)).toHaveLength(2);
    while (w.day <= first.day) advanceDay(w, { autoBookPlayer: true });
    expect(first.result?.viewers).toBeGreaterThan(0);
    expect(first.result?.spoiled).toBeUndefined();
  });

  it('charges more for waiting, and most for a title change', () => {
    expect(spoilers(10, 10, true)).toBe(0);
    expect(spoilers(10, 17, false)).toBeLessThan(spoilers(10, 31, false));
    expect(spoilers(10, 17, true)).toBeGreaterThan(spoilers(10, 17, false));
    expect(spoilers(0, 700, true)).toBe(0.15);
  });

  it('survives saving and loading halfway through', () => {
    const { w, day, t } = taped(4);
    advanceDays(w, day + 1, { autoBookPlayer: true });
    const copy = migrateWorld(structuredClone(w)) as World;
    advanceDays(copy, 35, { autoBookPlayer: true });
    advanceDays(w, 35, { autoBookPlayer: true });
    const view = (x: World) => episodesAt(x, x.events[t.id]).map((e: ScheduledEvent) => [e.day, e.result?.rating, e.result?.viewers]);
    expect(view(copy)).toEqual(view(w));
    expect(view(w).every(([, r]) => typeof r === 'number')).toBe(true);
  });

  it('is in the calendar feed with the day it airs', () => {
    const { w, t } = taped(3);
    const eps = episodesAt(w, t);
    expect(upcomingEvents(w, me(w).id, 60).filter((e) => e.tapedAt === t.id).map((e) => e.day)).toEqual(eps.map((e) => e.day));
    expect(dateOf(w.startDate, eps[1].day).getTime() - dateOf(w.startDate, eps[0].day).getTime()).toBeGreaterThanOrEqual(6 * 86_400_000);
  });

  it('says beforehand exactly which episodes it will record, whatever else is on the calendar', () => {
    const r = new Rng(41);
    for (let i = 0; i < 25; i++) {
      const w = createGame({ seed: 2 });
      for (let k = 0; k < 4; k++) createShow(w, oneOff(`Night ${k}`, r.int(1, 60), { frequency: r.pick(['once', 'monthly'] as const), dayOfWeek: r.int(0, 6), weekOfMonth: r.int(1, 4) }));
      const monthly = r.chance(0.5);
      const d = oneOff('Studio Night', r.int(1, 40), { kind: 'taping', frequency: monthly ? 'monthly' : 'once', dayOfWeek: r.int(0, 6), weekOfMonth: r.int(1, 4), records: { showId: weekly(w).id, ...(monthly ? {} : { episodes: r.int(2, 5) }) } });
      const told = wouldRecord(w, d);
      if (createShow(w, d)) continue;
      const first = Object.values(w.events).filter((e) => e.kind === 'taping').sort((a, b) => a.day - b.day)[0];
      expect(episodesAt(w, first).map((e) => e.day)).toEqual(told);
    }
  });

  it('never leaves two shows on one night when a bigger one arrives later', () => {
    const w = createGame({ seed: 2 });
    advanceDays(w, 3, { autoBookPlayer: true });
    const booked = Object.values(w.events).filter((e) => e.templateId === weekly(w).id && isOpen(e) && e.day > w.day).sort((a, b) => a.day - b.day)[1];
    booked.card = fillCard(w, booked, new Rng(1));
    const when = weekday(w.startDate, booked.day);
    // A monthly special on the weekly show's night: that week it takes the date, unless the card is already there.
    for (const week of [1, 2, 3, 4]) createShow(w, oneOff(`Big ${week}`, 0, { frequency: 'monthly', dayOfWeek: when, weekOfMonth: week }));
    for (let d = w.day; d < w.day + 56; d++) expect(mineOn(w, d).filter((e) => e.kind !== 'taping').length, `day ${d}`).toBeLessThan(2);
    expect(w.events[booked.id]?.card?.length).toBeGreaterThan(0);
  });
});
