import type { Finish, MatchSegment, ScheduledEvent, Segment, TalkSegment, World, Wrestler } from './types';
import type { Rng } from './rng';
import { drawRating } from './ratings/wrestler';
import { newId } from './util';

/** Wrestlers a promotion can use on a given day. */
export function availableRoster(world: World, promotionId: string): Wrestler[] {
  return Object.values(world.wrestlers).filter(
    (w) =>
      w.contract?.promotionId === promotionId &&
      !w.retired &&
      (w.injuredUntil ?? -Infinity) < world.day &&
      w.condition >= 35,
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

function pickFinish(rng: Rng, winner: Wrestler | undefined): Finish {
  const heel = winner?.alignment === 'heel';
  return rng.weighted<Finish>([
    ['clean', 80],
    ['cheating', heel ? 14 : 3],
    ['interference', heel ? 6 : 2],
    ['dq', 2],
    ['countout', 1.5],
  ]);
}

/**
 * AI booker: builds a sensible card for any event. Used by AI promotions and as
 * the player's "auto-book" option until the booking screen exists.
 */
export function autoBook(world: World, ev: ScheduledEvent, rng: Rng): Segment[] {
  const region = ev.region;
  // Jitter the pecking order a little so the AI doesn't book the same matches every week.
  const jitter = new Map(availableRoster(world, ev.promotionId).map((w) => [w, drawRating(w, region) + rng.normal(0, 6)]));
  const roster = [...jitter.keys()].sort((a, b) => jitter.get(b)! - jitter.get(a)!);
  const special = ev.kind === 'special';
  const budget = ev.durationMinutes * 0.75;
  const matchTarget = Math.max(2, Math.round(budget / (special ? 20 : 16)));
  const promoTarget = ev.kind === 'house_show' ? 0 : special ? 1 : Math.max(1, Math.round(ev.durationMinutes / 60));

  const used = new Set<string>();
  const matches: MatchSegment[] = [];
  const titles = Object.values(world.titles).filter((t) => t.promotionId === ev.promotionId);

  const pairUp = (pool: Wrestler[], count: number) => {
    const free = pool.filter((w) => !used.has(w.id));
    const pairs: [Wrestler, Wrestler][] = [];
    for (let i = 0; i < free.length && pairs.length < count; i++) {
      const a = free[i];
      if (used.has(a.id)) continue;
      // Prefer an opponent of opposite alignment among the next few names on the card.
      const window = free.slice(i + 1, i + 5).filter((w) => !used.has(w.id));
      if (!window.length) break;
      const b = window.find((w) => w.alignment !== a.alignment) ?? window[0];
      used.add(a.id);
      used.add(b.id);
      pairs.push([a, b]);
    }
    return pairs;
  };

  // Title matches on specials: champion vs best available contender of the division.
  if (special) {
    for (const t of titles) {
      const champ = world.wrestlers[t.holderIds[0]];
      if (!champ || used.has(champ.id) || !roster.includes(champ)) continue;
      const contender = roster.find(
        (w) => w.id !== champ.id && !used.has(w.id) && w.gender === champ.gender &&
          (t.division !== 'secondary' || !titles.some((o) => o.division === 'world' && o.holderIds.includes(w.id))),
      );
      if (!contender) continue;
      used.add(champ.id);
      used.add(contender.id);
      const retain = rng.chance(ev.flagship ? 0.55 : 0.7);
      matches.push(makeMatch(world, [[champ], [contender]], retain ? 0 : 1, pickFinish(rng, retain ? champ : contender), t.id));
    }
  }

  const men = roster.filter((w) => w.gender === 'male');
  const women = roster.filter((w) => w.gender === 'female');
  const womenSlots = Math.max(1, Math.round(matchTarget * 0.25));
  const pairs = [
    ...pairUp(men, Math.max(0, matchTarget - matches.length - womenSlots)),
    ...pairUp(women, womenSlots),
  ];
  for (const [a, b] of pairs) {
    const gap = drawRating(a, region) - drawRating(b, region);
    const favWins = rng.chance(0.62 + Math.min(0.3, Math.abs(gap) / 100));
    const winner = (gap >= 0) === favWins ? 0 : 1;
    const squash = Math.abs(gap) > 30 && favWins;
    matches.push(makeMatch(world, [[a], [b]], winner, squash ? 'squash' : pickFinish(rng, winner === 0 ? a : b)));
  }

  // Order: biggest match last, second biggest opens, the rest ascending.
  const importance = (m: MatchSegment) =>
    Math.max(...m.sides.flat().map((id) => drawRating(world.wrestlers[id], region))) +
    (m.titleId ? (world.titles[m.titleId].division === 'world' ? 40 : 15) : 0);
  matches.sort((a, b) => importance(a) - importance(b));
  const main = matches.pop();
  const opener = matches.pop();
  const ordered: MatchSegment[] = [...(opener ? [opener] : []), ...matches, ...(main ? [main] : [])];

  // Minutes: main event longest, squashes short, scale the rest to fill the show.
  const mainMinutes = ev.flagship ? 28 : special ? 22 : ev.durationMinutes <= 60 ? 12 : 16;
  const promos: TalkSegment[] = [];
  const talkers = [...roster].sort((a, b) => b.attrs.mic + b.popularity[region] - (a.attrs.mic + a.popularity[region]));
  for (let i = 0; i < promoTarget && i < talkers.length; i++) {
    promos.push({ kind: 'promo', id: newId(world, 's'), participants: [talkers[i].id], minutes: 5 });
  }
  const fixed = mainMinutes + promos.reduce((s, p) => s + p.minutes, 0);
  const others = ordered.slice(0, -1);
  const perOther = others.length ? Math.max(4, (budget - fixed) / others.length) : 0;
  others.forEach((m, i) => {
    m.minutes = m.finish === 'squash' ? 3 : Math.min(mainMinutes - 2, Math.round(perOther * (0.8 + (0.4 * i) / Math.max(1, others.length - 1))));
  });
  if (main) main.minutes = mainMinutes;

  // Interleave promos after the opener and before the main event.
  const card: Segment[] = [...ordered];
  promos.forEach((p, i) => card.splice(Math.min(card.length - 1, 1 + i * 2), 0, p));
  return card;
}

function makeMatch(world: World, sides: Wrestler[][], winner: number | null, finish: Finish, titleId?: string): MatchSegment {
  const ids = sides.map((s) => s.map((w) => w.id));
  const feud = findFeud(world, ids[0], ids[1]);
  return {
    kind: 'match', id: newId(world, 's'), sides: ids, matchType: 'singles', minutes: 10,
    winner, finish, titleId, feudId: feud?.id,
  };
}
