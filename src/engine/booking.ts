import { nightOf } from './eventindex';
import { canHoldTitle, promotionTitles } from './titles';
import { rosterForEvent } from './brands';
import { runInOptions, teamsIn } from './teams';
import type { Feud, Finish, MatchSegment, MatchStake, MatchStyle, MatchType, ScheduledEvent, Segment, SegmentBeats, TalkSegment, Team, Title, World, Wrestler } from './types';
import { Rng, hashString } from './rng';
import { pickHow } from './moves';
import { pickAttack } from './aftermath';
import { drawRating, promoRating } from './ratings/wrestler';
import { newId } from './util';
import { SHOW_TIME_SHARE, entranceMinutes, slotMinutes } from './ratings/show';
import { matchupKey } from './matchups';
import { bestAim } from './ratings/aim';
import { matchStyleOf, matchTypeFit } from './ratings/match';
import { RULES, formatOf, matchKey, stakeProblem } from './matchrules';
import { idealMinutes, pickBeats, withBeats } from './beats';
import { pushed } from './renewal';
import { bookedElsewhere, worksFor } from './deals';
import { sameNight } from './tapings';
import { tasteAt, tasteOf, wantedTalkShare } from './product';

/** Wrestlers a promotion can use on a given day. */
export function availableRoster(world: World, promotionId: string, day = world.day): Wrestler[] {
  return Object.values(world.wrestlers).filter(
    (w) =>
      worksFor(w, promotionId) &&
      !w.retired &&
      !w.managerOnly &&
      (w.injuredUntil ?? -Infinity) < Math.max(world.day, day) &&
      w.condition >= 35 &&
      // On a non-exclusive deal they may already be booked by someone else that night.
      (!w.sideDeals?.length && !(w.contract && !w.contract.exclusive) || !bookedElsewhere(world, w.id, day, promotionId)),
  );
}

export function findFeud(world: World, a: string[], b: string[]) {
  return Object.values(world.feuds).find(
    (f) =>
      !f.endedDay &&
      ((a.some((x) => f.sideA.includes(x)) && b.some((x) => f.sideB.includes(x))) ||
        (a.some((x) => f.sideB.includes(x)) && b.some((x) => f.sideA.includes(x)))),
  );
}

/** Days after a blowoff during which running the same feud again feels stale. */
export const BLOWOFF_COOLDOWN = 120;

/** A feud between these sides that already ended in a blowoff not long ago. */
export function recentBlowoff(world: World, a: string[], b: string[]) {
  return Object.values(world.feuds).find((f) => f.blowoff && f.endedDay !== undefined && world.day - f.endedDay < BLOWOFF_COOLDOWN
    && ((a.some((x) => f.sideA.includes(x)) && b.some((x) => f.sideB.includes(x))) || (a.some((x) => f.sideB.includes(x)) && b.some((x) => f.sideA.includes(x)))));
}

/** Starting heat for a new feud: fans don't care much about a rivalry that was just settled. */
export const freshFeudHeat = (world: World, a: string[], b: string[]) => (recentBlowoff(world, a, b) ? 8 : 20);

function pickFinish(rng: Rng, winner: Wrestler | undefined): Finish {
  const heel = winner?.alignment === 'heel';
  return rng.weighted<Finish>([
    ['clean', 80],
    ['cheating', heel ? 14 : 3],
    ['interference', heel ? 6 : 2],
    ['dq', 2],
    ['countout', 1.5],
    ['draw', 1],
  ]);
}

/**
 * AI booker: builds a sensible card for any event. Used by AI promotions and as
 * the player's "auto-book" option until the booking screen exists.
 */
/** An open promise of this kind that still needs delivering. */
export function owed(w: Wrestler, kind: NonNullable<Wrestler['promise']>['kind']): boolean {
  const p = w.promise;
  if (!p || p.kind !== kind) return false;
  const s = w.stats;
  const count = !s ? 0 : kind === 'usage' ? s.matches + s.talks : kind === 'push' ? s.mainEvents : kind === 'title_shot' ? s.titleMatches : s.wins;
  return count - p.base < p.needed;
}

const sameMembers = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Book a card for a show. Whatever is already on `ev.card` stays: the assistant only fills
 * the remaining time around it, and never reuses a wrestler or title that is already booked.
 */
/**
 * Odds the computer books a title change: new champions get a run first, long reigns
 * grow stale, and the flagship show is where belts change hands.
 */
export function titleChangeOdds(t: Title, ev: ScheduledEvent): number {
  const won = t.history[t.history.length - 1]?.wonDay ?? -999;
  const days = ev.day - won;
  const base = days < 75 ? 0.03 : days < 150 ? 0.12 : days < 270 ? 0.22 : days < 400 ? 0.32 : 0.42;
  return Math.min(0.6, base + (ev.flagship ? 0.1 : 0));
}

const maxPop = (w: Wrestler) => Math.max(...Object.values(w.popularity));

/** A talking segment the way a booker would write it: beats that fit these people tonight. */
function bookTalk(world: World, ev: ScheduledEvent, rng: Rng, cast: Pick<TalkSegment, 'participants' | 'targets' | 'feudId'>, fixed: Partial<SegmentBeats> = {}): TalkSegment {
  const seg: TalkSegment = { kind: 'promo', id: newId(world, 's'), targets: [], minutes: 5, ...cast };
  const beats = pickBeats(world, seg, ev.promotionId, nightOf(ev), rng, fixed);
  const [lo, hi] = idealMinutes(beats);
  return withBeats(world, { ...seg, minutes: rng.int(lo, Math.min(hi, lo + 3)) }, beats);
}

export function autoBook(world: World, ev: ScheduledEvent, rng: Rng): Segment[] {
  const region = ev.region;
  const kept = (ev.card ?? []).filter((s) => (s.kind === 'match' ? s.sides.flat() : s.participants).length > 0);
  const keptMatches = kept.filter((s): s is MatchSegment => s.kind === 'match');
  const keptTalks = kept.filter((s): s is TalkSegment => s.kind !== 'match');
  // Jitter the pecking order a little so the AI doesn't book the same matches every week.
  // Promised wrestlers jump the queue so they get on the show.
  const boost = (w: Wrestler) => (owed(w, 'usage') || owed(w, 'wins') ? 40 : owed(w, 'push') || owed(w, 'title_shot') ? 25 : 0);
  const promo = world.promotions[ev.promotionId];
  // Several episodes on one night: spread the work around before anyone goes twice.
  const tonight = ev.tapedAt ? sameNight(world, ev).flatMap((e) => (e.card ?? []).filter((s) => s.kind === 'match')) : [];
  const busy = (w: Wrestler) => (tonight.length ? tonight.filter((s) => s.kind === 'match' && s.sides.flat().includes(w.id)).length : 0);
  const pool = tonight.length ? rosterForEvent(world, ev).filter((w) => busy(w) < 2) : rosterForEvent(world, ev);
  const jitter = new Map(pool.map((w) => [w, drawRating(w, region) + rng.normal(0, 6) + boost(w) + (pushed(promo, w.id) ? 8 : 0) - 30 * busy(w)]));
  const roster = [...jitter.keys()].sort((a, b) => jitter.get(b)! - jitter.get(a)!);
  const special = ev.kind === 'special';
  const fullBudget = ev.durationMinutes * SHOW_TIME_SHARE;
  const budget = Math.max(0, fullBudget - kept.reduce((t, s) => t + slotMinutes(s), 0));
  const matchTarget = Math.max(kept.length ? 0 : 2, Math.round(fullBudget / (special ? 23 : 18)) - keptMatches.length);
  // Story-hungry crowds get more talking; purist crowds get more wrestling.
  const storyFactor = 0.4 + tasteAt(world, ev).story / 50;
  const promoTarget = Math.max(0, (ev.kind === 'house_show' ? 0 : Math.round((special ? 1 : Math.max(1, Math.round(ev.durationMinutes / 60))) * storyFactor)) - keptTalks.length);

  const used = new Set<string>(kept.flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants)));
  const keptTitles = new Set([...keptMatches.map((m) => m.titleId), ...tonight.map((s) => (s.kind === 'match' ? s.titleId : undefined))].filter(Boolean));
  const matches: MatchSegment[] = [];
  const titles = promotionTitles(world, ev.promotionId);

  const pairUp = (pool: Wrestler[], count: number) => {
    const free = pool.filter((w) => !used.has(w.id));
    const pairs: [Wrestler, Wrestler][] = [];
    for (let i = 0; i < free.length && pairs.length < count; i++) {
      const a = free[i];
      if (used.has(a.id)) continue;
      // Prefer an opponent of opposite alignment among the next few names on the card.
      const window = free.slice(i + 1, i + 6).filter((w) => !used.has(w.id) && !rivals.get(a.id)?.has(w.id) && !seenRecently(world, [[a.id], [w.id]]));
      if (!window.length) continue;
      const b = window.find((w) => w.alignment !== a.alignment) ?? window[0];
      used.add(a.id);
      used.add(b.id);
      pairs.push([a, b]);
    }
    return pairs;
  };

  // Storylines first: keep the top of the card in rivalries, pay them off on specials.
  const feuds = planStorylines(world, ev, roster, rng);
  const feudPromos: TalkSegment[] = [];
  for (const f of feuds) {
    const a = f.sideA.map((id) => world.wrestlers[id]);
    const b = f.sideB.map((id) => world.wrestlers[id]);
    if ([...a, ...b].some((w) => !roster.includes(w) || used.has(w.id))) continue;
    if (budget <= 0) continue;
    if (special) {
      [...a, ...b].forEach((w) => used.add(w.id));
      const title = f.titleId && !keptTitles.has(f.titleId) ? world.titles[f.titleId] : undefined;
      const champSide = title ? (title.holderIds.some((id) => f.sideA.includes(id)) ? 0 : 1) : -1;
      let winner: number;
      if (champSide >= 0) {
        // The hotter the feud, the likelier the title changes; flagship shows crown new champions.
        const change = titleChangeOdds(title!, ev) + f.heat / 500;
        winner = rng.chance(change) ? 1 - champSide : champSide;
      } else {
        const gap = drawRating(a[0], region) - drawRating(b[0], region);
        winner = rng.chance(0.5 + Math.max(-0.25, Math.min(0.25, gap / 100))) ? 0 : 1;
      }
      const m = makeMatch(world, [a, b], winner, pickFinish(rng, (winner === 0 ? a : b)[0]), champSide >= 0 ? title!.id : undefined);
      m.feudId = f.id;
      // A clean finish on a special ends the feud; a screwy one sets up a rematch.
      if (m.finish === 'clean') m.blowoff = true;
      matches.push(m);
    } else if (feudPromos.length < promoTarget + 1) {
      // On TV the rivals talk (and fight other people); the match is saved for the special.
      const talker = [...a, ...b].sort((x, y) => promoRating(y.attrs) - promoRating(x.attrs))[0];
      const other = rng.chance(0.55) ? (a.includes(talker) ? b : a)[0] : undefined;
      feudPromos.push(bookTalk(world, ev, rng, { participants: other ? [talker.id, other.id] : [talker.id], targets: other ? [other.id] : [], feudId: f.id }));
    }
  }
  // Rivals don't face each other on TV.
  const rivals = new Map<string, Set<string>>();
  if (!special) for (const f of feuds) for (const x of [...f.sideA, ...f.sideB]) {
    const set = rivals.get(x) ?? new Set<string>();
    [...f.sideA, ...f.sideB].forEach((y) => set.add(y));
    rivals.set(x, set);
  }

  // Tag teams whose two members are both free tonight, best drawing first.
  const teamDraw = (t: Team) => t.memberIds.slice(0, 2).reduce((x, id) => x + drawRating(world.wrestlers[id], region), 0) + t.chemistry / 5;
  const freeTeams = () => teamsIn(world, ev.promotionId, 'tag')
    .filter((t) => t.memberIds.slice(0, 2).every((id) => roster.some((w) => w.id === id) && !used.has(id)))
    .sort((a, b) => teamDraw(b) - teamDraw(a));
  const teamSide = (t: Team) => t.memberIds.slice(0, 2).map((id) => world.wrestlers[id]);

  // Remaining title matches on specials: champion vs best available contender of the division.
  // A vacant title can't wait for the next special: any TV show can crown a champion.
  const crowning = ev.kind !== 'house_show' && ev.promotionId !== world.playerPromotionId && titles.some((t) => !t.holderIds.length);
  if (special || crowning) {
    for (const t of titles) {
      if (keptTitles.has(t.id)) continue;
      if (!special && t.holderIds.length) continue;
      if (t.division === 'tag') {
        // Tag titles: the champions (or, if vacant, the best team) against the next best team.
        const champs = t.holderIds.map((id) => world.wrestlers[id]).filter(Boolean);
        const pool = freeTeams().filter((x) => !sameMembers(x.memberIds, t.holderIds) && x.memberIds.every((id) => canHoldTitle(world, t, world.wrestlers[id])));
        const holders = champs.length === 2 && champs.every((w) => roster.includes(w) && !used.has(w.id)) ? champs : undefined;
        const [first, second] = holders ? [undefined, pool[0]] : [pool[0], pool[1]];
        if (t.holderIds.length && !holders) continue;
        const sideA = holders ?? (first && teamSide(first));
        if (!sideA || !second) continue;
        const sideB = teamSide(second);
        [...sideA, ...sideB].forEach((w) => used.add(w.id));
        const retain = rng.chance(holders ? 1 - titleChangeOdds(t, ev) : 0.5);
        matches.push(makeMatch(world, [sideA, sideB], retain ? 0 : 1, pickFinish(rng, (retain ? sideA : sideB)[0]), t.id));
        continue;
      }
      if (t.division === 'trios') continue;
      const champ = world.wrestlers[t.holderIds[0]];
      if (!t.holderIds.length) {
        // Vacant: the two best available names of the division fight for it.
        const [a, b] = roster.filter((w) => canHoldTitle(world, t, w) && !used.has(w.id) &&
          !titles.some((o) => o.holderIds.includes(w.id))).slice(0, 2);
        if (!a || !b) continue;
        used.add(a.id);
        used.add(b.id);
        const win = rng.chance(0.6) ? 0 : 1;
        matches.push(makeMatch(world, [[a], [b]], win, pickFinish(rng, win === 0 ? a : b), t.id));
        continue;
      }
      if (!champ || used.has(champ.id) || !roster.includes(champ)) continue;
      const eligible = (w: Wrestler) => w.id !== champ.id && !used.has(w.id) && w.gender === champ.gender &&
        (t.division !== 'secondary' || !titles.some((o) => o.division === 'world' && o.holderIds.includes(w.id)));
      // Someone on the way up gets a shot at the smaller belts now and then.
      const rising = t.division === 'secondary' && rng.chance(0.4) ? roster.find((w) => eligible(w) && pushed(promo, w.id)) : undefined;
      const contender = roster.find((w) => eligible(w) && owed(w, 'title_shot')) ?? rising ?? roster.find(eligible);
      if (!contender) continue;
      used.add(champ.id);
      used.add(contender.id);
      const retain = rng.chance(1 - titleChangeOdds(t, ev));
      matches.push(makeMatch(world, [[champ], [contender]], retain ? 0 : 1, pickFinish(rng, retain ? champ : contender), t.id));
    }
  }

  // One regular tag match a show when there are teams to fill it.
  const roomForTag = ev.kind === 'house_show' ? matchTarget >= 3 : matches.length < matchTarget - 1;
  if (roomForTag) {
    const [a, b] = freeTeams().filter((t, _i, list) => t.memberIds.every((id) => world.wrestlers[id].gender === world.wrestlers[list[0].memberIds[0]].gender));
    if (a && b && rng.chance(0.85)) {
      const sa = teamSide(a);
      const sb = teamSide(b);
      [...sa, ...sb].forEach((w) => used.add(w.id));
      const gap = teamDraw(a) - teamDraw(b);
      const winner = rng.chance(0.55 + Math.max(-0.2, Math.min(0.2, gap / 200))) ? 0 : 1;
      matches.push(makeMatch(world, [sa, sb], winner, pickFinish(rng, (winner === 0 ? sa : sb)[0])));
    }
  }

  const men = roster.filter((w) => w.gender === 'male');
  const women = roster.filter((w) => w.gender === 'female');
  const womenSlots = matchTarget <= 0 ? 0 : Math.max(1, Math.round(matchTarget * 0.25));
  const pairs = [
    ...pairUp(men, Math.max(0, matchTarget - matches.length - womenSlots)),
    ...pairUp(women, womenSlots),
  ];
  for (const [a, b] of pairs) {
    const gap = drawRating(a, region) - drawRating(b, region);
    const favWins = rng.chance(0.62 + Math.min(0.3, Math.abs(gap) / 100));
    let winner = (gap >= 0) === favWins ? 0 : 1;
    if (pushed(promo, a.id) !== pushed(promo, b.id) && rng.chance(0.75)) winner = pushed(promo, a.id) ? 0 : 1;
    if (owed(a, 'wins') !== owed(b, 'wins')) winner = owed(a, 'wins') ? 0 : 1;
    const squash = Math.abs(gap) > 30 && favWins;
    matches.push(makeMatch(world, [[a], [b]], winner, squash ? 'squash' : pickFinish(rng, winner === 0 ? a : b)));
  }

  // Order: biggest match last, second biggest opens, the rest ascending.
  const importance = (m: MatchSegment) =>
    Math.max(...m.sides.flat().map((id) => drawRating(world.wrestlers[id], region))) +
    (m.titleId ? (world.titles[m.titleId].division === 'world' ? 40 : 15) : 0) +
    (m.sides.flat().some((id) => owed(world.wrestlers[id], 'push')) ? 120 : 0);
  matches.sort((a, b) => importance(a) - importance(b));
  const main = matches.pop();
  const opener = matches.pop();
  // The player's own matches keep their order and close the show: the last one stays the main event.
  const ordered: MatchSegment[] = [...(opener ? [opener] : []), ...matches, ...(main ? [main] : []), ...keptMatches];
  const fresh = new Set<Segment>(ordered.filter((m) => !keptMatches.includes(m)));

  // Minutes: main event longest, squashes short, scale the rest to fill the show.
  const mainMinutes = ev.flagship ? 30 : special ? 25 : ev.durationMinutes <= 60 ? 12 : 16;
  const promos: TalkSegment[] = [...keptTalks, ...feudPromos.slice(0, Math.max(promoTarget, feudPromos.length))];
  const talkers = [...roster].sort((a, b) => b.attrs.mic + b.popularity[region] - (a.attrs.mic + a.popularity[region]));
  for (let i = 0; promos.length < promoTarget + keptTalks.length && i < talkers.length; i++) {
    const t = talkers[i];
    if (promos.some((p) => p.participants.includes(t.id))) continue;
    // Fresh champions show off the gold; people back from a long absence get a return; the rest talk.
    const champ = titles.some((x) => x.holderIds.includes(t.id) && (x.history[x.history.length - 1]?.wonDay ?? -999) >= world.day - 14);
    const back = t.lastAppearanceDay !== undefined && ev.day - t.lastAppearanceDay >= 60 && maxPop(t) >= 30;
    promos.push(bookTalk(world, ev, rng, { participants: [t.id] }, champ ? { open: 'alone', about: 'title', end: 'last_word' }
      : back ? { open: 'return', end: 'last_word' } : { end: 'last_word' }));
  }
  // Give this crowd the share of talking it likes: longer or shorter segments first, then one more or one less.
  if (ev.kind !== 'house_show' && !keptMatches.length) {
    const pool = fullBudget - ordered.reduce((s, m) => s + entranceMinutes(m), 0);
    const goal = wantedTalkShare(tasteAt(world, ev), special) * pool;
    const slack = 0.05 * pool;
    const talk = () => promos.reduce((s, p) => s + p.minutes, 0);
    const mine = () => promos.filter((p) => !keptTalks.includes(p));
    for (const p of mine()) if (talk() < goal - slack) p.minutes = Math.max(p.minutes, idealMinutes(p.beats!)[1]);
    for (const w of talkers) {
      if (talk() >= goal - slack || promos.length >= ordered.length) break;
      if (!promos.some((p) => p.participants.includes(w.id))) promos.push(bookTalk(world, ev, rng, { participants: [w.id] }, { end: 'last_word' }));
    }
    for (const p of mine().reverse()) if (talk() > goal + slack) p.minutes = Math.min(p.minutes, idealMinutes(p.beats!)[0] + 1);
    for (const p of mine().reverse()) if (talk() > goal + slack + 3 && promos.length > 1 && !p.feudId) promos.splice(promos.indexOf(p), 1);
  }
  // Kept segments keep their minutes; only the assistant's own segments are timed.
  const freshMain = keptMatches.length ? undefined : main;
  const fixed = (freshMain ? mainMinutes : 0) + promos.filter((p) => !keptTalks.includes(p)).reduce((s, p) => s + p.minutes, 0)
    + ordered.filter((m) => fresh.has(m)).reduce((s, m) => s + entranceMinutes(m), 0);
  const others = ordered.filter((m) => fresh.has(m) && m !== freshMain);
  const perOther = others.length ? Math.max(4, (budget - fixed) / others.length) : 0;
  others.forEach((m, i) => {
    m.minutes = m.finish === 'squash' ? 3 : Math.min(mainMinutes - 2, Math.round(perOther * (0.8 + (0.4 * i) / Math.max(1, others.length - 1))));
    // Storyline and title matches on specials get real time.
    if (special && (m.feudId || m.titleId)) m.minutes = Math.max(m.minutes, Math.min(mainMinutes - 3, 20));
  });
  if (freshMain) freshMain.minutes = mainMinutes;
  // Time still left over goes to the matches, from the top of the card down, a few minutes each at most.
  const room = [...(freshMain ? [freshMain] : []), ...[...others].reverse()].filter((m) => m.finish !== 'squash');
  let left = budget - fixed - others.reduce((s, m) => s + m.minutes, 0);
  for (let round = 0; round < 3; round++) for (const m of room) if (left >= 2) { m.minutes++; left--; }

  // Agents call the approach: usually what suits the workers and the crowd, sometimes just a regular match.
  const style = matchStyleOf(world, ev.promotionId);
  for (const m of ordered) {
    if (!fresh.has(m) || m.finish === 'squash' || !rng.chance(0.6)) continue;
    const workers = m.sides.flat().map((id) => world.wrestlers[id]);
    const aim = bestAim(workers, style, m.minutes, m.feudId ? world.feuds[m.feudId]?.heat ?? 25 : 25);
    if (aim !== 'balanced') m.aim = aim;
  }

  // Big feud matches on specials get a stipulation, and in lucha libre country, something on the line.
  if (special) {
    for (const m of ordered) aiStipulation(world, m, style, rng);
    aiStakes(world, ev, ordered.filter((m): m is MatchSegment => m.kind === 'match'), rng);
  }

  // How the fall happens. Its own dice, so it doesn't change who gets booked.
  const dice = new Rng(hashString(`${world.seed}:how:${ev.id}`));
  for (const m of ordered) {
    if (!fresh.has(m)) continue;
    const how = pickHow(world, ev, m, m === main, () => dice.next());
    if (how) m.how = how;
  }

  // Heel factions in feuds don't fight fair: their friends run in to steal the win.
  for (const m of ordered) {
    if (!fresh.has(m) || m.winner === null || !(m.feudId || m.titleId) || !rng.chance(0.3)) continue;
    const t = runInOptions(world, m).find((x) => x.memberIds.some((id) => m.sides[m.winner!].includes(id)));
    if (t && m.sides[m.winner].some((id) => world.wrestlers[id].alignment === 'heel')) m.runIn = t.id;
  }

  // Now and then somebody can't let it go when the bell rings: once a show at most, with dice of its own.
  const temper = new Rng(hashString(`${world.seed}:after:${ev.id}`));
  const wrestling = new Set([...ordered, ...tonight, ...kept].flatMap((s) => (s.kind === 'match' ? s.sides.flat() : [])));
  const off = rosterForEvent(world, ev).map((w) => w.id).filter((id) => !wrestling.has(id));
  if (ev.kind !== 'house_show' && !kept.some((s) => s.kind === 'match' && s.after)) for (const m of [...ordered].reverse()) {
    if (!fresh.has(m) || !temper.chance(0.12)) continue;
    m.after = pickAttack(world, ev, m, () => temper.next(), off);
    if (m.after) break;
    delete m.after;
  }

  // Interleave promos after the opener and before the main event.
  const card: Segment[] = [...ordered];
  promos.forEach((p, i) => card.splice(Math.min(card.length - 1, 1 + i * 2), 0, p));
  return card;
}

/** Feud-ender rules the AI reaches for, by what suits the crowd. */
const FEUD_RULES: MatchType[] = ['street_fight', 'cage', 'ladder', 'last_man_standing', 'no_dq', 'i_quit', 'tables', 'cell', 'two_out_of_three', 'submission', 'falls_count_anywhere', 'strap', 'tlc', 'extreme_rules', 'iron_man'];

function aiStipulation(world: World, m: MatchSegment, style: MatchStyle, rng: Rng) {
  const feud = m.feudId ? world.feuds[m.feudId] : undefined;
  if (!feud || feud.heat < 55 || m.finish === 'squash' || m.matchType !== 'singles' && m.matchType !== 'tag') return;
  const format = formatOf(m);
  if (rng.chance(0.45)) {
    const options = FEUD_RULES.filter((k) => RULES[k].formats.includes(format) && m.minutes >= (RULES[k].minMinutes ?? 0));
    const violence = (tasteOf(world, feud.promotionId).violence - 50) / 15;
    const scored = options.map((k) => [k, Math.max(0.2, 2 + matchTypeFit(style, k, format) + (RULES[k].hardcore ? violence : 0))] as [MatchType, number]);
    if (scored.length) { const k = rng.weighted(scored); Object.assign(m, matchKey(k, format)); }
  }
}

/**
 * Stakes matches are rare events: a lucha libre company puts a mask or hair on the line
 * 0.5 to 1 times a year, anyone else 0.12 to 0.25 times. Each promotion waits out a gap,
 * then the next special puts it on its best candidate, a hot feud first.
 */
function aiStakes(world: World, ev: ScheduledEvent, matches: MatchSegment[], rng: Rng) {
  const p = world.promotions[ev.promotionId];
  const lucha = isLuchaRegion(p.homeRegion);
  if (p.nextStakeDay === undefined) { p.nextStakeDay = world.day + Math.floor(rng.next() * stakeGap(lucha, rng)); return; }
  // One stakes match waits for its night at a time; a card booked again may put it back.
  const pending = p.stakeEventId ? world.events[p.stakeEventId] : undefined;
  if (pending && !pending.result && pending.id !== ev.id) return;
  if (world.day < p.nextStakeDay && pending?.id !== ev.id) return;
  const heat = (m: MatchSegment) => (m.feudId ? world.feuds[m.feudId]?.heat ?? 0 : 0);
  const pool = matches
    .filter((m) => m.sides.length === 2 && !m.titleId && m.finish !== 'squash' && !m.stakes && m.sides.every((s) => s.length === m.sides[0].length && s.length <= 2))
    .map((m, i) => ({ m, score: heat(m) + i * 2 })) // later on the card is bigger
    .sort((a, b) => b.score - a.score);
  for (const { m } of pool) {
    const ws = m.sides.map((s) => s.map((id) => world.wrestlers[id]));
    const masked = ws.map((s) => s.every((w) => w.masked));
    const tries: MatchStake[] = lucha
      ? (masked[0] && masked[1] ? ['mask', 'mask_hair', 'hair'] : masked[0] !== masked[1] ? ['mask_hair', 'hair'] : ['hair', 'career'])
      : rng.chance(0.5) ? ['loser_leaves', 'hair'] : ['hair', 'loser_leaves'];
    const k = tries.find((t) => !stakeProblem(m, t, world.wrestlers));
    if (!k) continue;
    m.stakes = k;
    p.stakeEventId = ev.id;
    return;
  }
}

export const isLuchaRegion = (r: string) => r === 'mexico' || r === 'latam';

/** After a show runs: if it carried the stakes match, the wait for the next one starts. */
export function stakesShowRan(world: World, ev: ScheduledEvent, rng: Rng) {
  const p = world.promotions[ev.promotionId];
  if (p.stakeEventId !== ev.id) return;
  delete p.stakeEventId;
  if (ev.card?.some((s) => s.kind === 'match' && s.stakes)) p.nextStakeDay = world.day + stakeGap(isLuchaRegion(p.homeRegion), rng);
}

/** Days until a promotion's next stakes match: one year divided by a rate drawn from its range. */
export function stakeGap(lucha: boolean, rng: Rng) {
  const rate = lucha ? rng.range(0.5, 1) : rng.range(0.12, 0.25);
  return Math.round(365 / rate);
}

function makeMatch(world: World, sides: Wrestler[][], winner: number | null, finish: Finish, titleId?: string): MatchSegment {
  const ids = sides.map((s) => s.map((w) => w.id));
  const feud = findFeud(world, ids[0], ids[1]);
  return {
    kind: 'match', id: newId(world, 's'), sides: ids, matchType: ids.length === 2 && ids.every((s) => s.length === 2) ? 'tag' : 'singles', minutes: 10,
    winner: finish === 'draw' ? null : winner, finish, titleId, feudId: feud?.id,
  };
}

/**
 * AI storylines: every title gets a challenger feud, plus one feud between top
 * stars without a title. Feuds start at heat 20, build on TV and pay off on specials.
 */
export function planStorylines(world: World, ev: ScheduledEvent, roster: Wrestler[], rng: Rng): Feud[] {
  const pid = ev.promotionId;
  const active = () => Object.values(world.feuds).filter((f) => f.promotionId === pid && !f.endedDay);
  const busy = () => new Set(active().flatMap((f) => [...f.sideA, ...f.sideB]));
  const start = (a: Wrestler, b: Wrestler, titleId?: string) => {
    const f: Feud = { id: newId(world, 'f'), promotionId: pid, sideA: [a.id], sideB: [b.id], heat: 20, titleId, startDay: world.day };
    world.feuds[f.id] = f;
  };
  const byDraw = [...roster].sort((a, b) => drawRating(b, ev.region) - drawRating(a, ev.region));

  for (const t of promotionTitles(world, pid)) {
    // Feuds are one-on-one; tag titles are decided team against team on the night.
    if (t.division === 'tag' || t.division === 'trios') continue;
    if (active().some((f) => f.titleId === t.id)) continue;
    const champ = world.wrestlers[t.holderIds[0]];
    if (!champ || !roster.includes(champ) || busy().has(champ.id)) continue;
    const taken = busy();
    const pool = byDraw.filter((w) => w !== champ && w.gender === champ.gender && !taken.has(w.id) &&
      !Object.values(world.titles).some((o) => o.promotionId === pid && o.holderIds.includes(w.id)));
    // Contenders come from just below the champion; opposite alignment preferred.
    const window = pool.slice(0, 4);
    const challenger = window.find((w) => w.alignment !== champ.alignment && rng.chance(0.7)) ?? window[0];
    if (challenger) start(champ, challenger, t.id);
  }
  const maxFeuds = { local: 2, regional: 3, national: 4, global: 5 }[world.promotions[pid].size];
  while (active().length < maxFeuds) {
    const taken = busy();
    const pool = byDraw.filter((w) => !taken.has(w.id)).slice(0, 6);
    const a = pool[0];
    const b = pool.slice(1).find((w) => w.gender === a?.gender && w.alignment !== a.alignment);
    if (!a || !b) break;
    start(a, b);
  }
  return active().sort((x, y) => y.heat - x.heat);
}

/** Did this exact match happen in the last 3 weeks? */
export function seenRecently(world: World, sides: string[][]): boolean {
  const last = world.recentMatchups?.[matchupKey(sides)];
  return last !== undefined && world.day - last < 28;
}
