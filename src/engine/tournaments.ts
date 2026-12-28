import { eventsBetween } from './eventindex';
import type { MatchSegment, MatchType, ScheduledEvent, Tournament, TournamentMatch, World } from './types';
import { MATCH_TYPES, newMatch } from './card';
import { addInbox } from './inbox';
import { newId, clamp } from './util';
import { drawRating } from './ratings/wrestler';

export const TOURNAMENT_SIZES = [4, 8, 16] as const;

/** Bracket order for seeds 1..n, so the top seeds can only meet late: 1 v 8, 4 v 5, 2 v 7, 3 v 6. */
export function seedOrder(n: number): number[] {
  let order = [1];
  while (order.length < n) {
    const size = order.length * 2;
    order = order.flatMap((s) => [s, size + 1 - s]);
  }
  return order;
}

export const roundName = (t: Tournament, round: number) => {
  const left = t.rounds.length - round;
  return left === 1 ? 'Final' : left === 2 ? 'Semifinal' : left === 3 ? 'Quarterfinal' : `Round ${round + 1}`;
};

export const tournamentsOf = (world: World, pid: string) =>
  Object.values(world.tournaments ?? {}).filter((t) => t.promotionId === pid).sort((a, b) => b.startDay - a.startDay);

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
export const entrantName = (world: World, ids: string[] | null) => (ids ? ids.map((id) => world.wrestlers[id]?.name ?? '?').join(' & ') : 'To be decided');

/**
 * Start a bracket. Entrants are sides (one wrestler, or a team for tag types).
 * Seeded by drawing power unless kept in the order given.
 */
export function createTournament(world: World, opts: {
  name: string; matchType: MatchType; entrants: string[][]; seeded: boolean; prizeTitleId?: string;
}): Tournament | string {
  const name = opts.name.trim();
  if (!name) return 'Give the tournament a name.';
  const n = opts.entrants.length;
  if (!(TOURNAMENT_SIZES as readonly number[]).includes(n)) return `A bracket needs ${TOURNAMENT_SIZES.join(', ')} entrants; you have ${n}.`;
  const info = MATCH_TYPES[opts.matchType];
  if (info.sides !== 2) return 'Tournament matches are one side against another.';
  if (opts.entrants.some((e) => e.length !== info.perSide)) return `Every entrant in a ${info.label.toLowerCase()} tournament has ${info.perSide} wrestler${info.perSide === 1 ? '' : 's'}.`;
  const everyone = opts.entrants.flat();
  if (new Set(everyone).size !== everyone.length) return 'Someone is in the bracket twice.';
  const p = world.promotions[world.playerPromotionId];
  const strength = (e: string[]) => e.reduce((s, id) => s + drawRating(world.wrestlers[id], p.homeRegion), 0) / e.length;
  const seeds = opts.seeded ? [...opts.entrants].sort((a, b) => strength(b) - strength(a)) : opts.entrants;
  const order = seedOrder(n);
  const first: TournamentMatch[] = [];
  for (let i = 0; i < n; i += 2) first.push({ sides: [seeds[order[i] - 1], seeds[order[i + 1] - 1]] });
  const rounds: TournamentMatch[][] = [first];
  for (let size = n / 4; size >= 1; size /= 2) rounds.push(Array.from({ length: size }, () => ({ sides: [null, null] as [null, null] })));
  const t: Tournament = {
    id: newId(world, 'tour'), promotionId: p.id, name, matchType: opts.matchType, rounds, startDay: world.day,
    ...(opts.prizeTitleId ? { prize: { titleId: opts.prizeTitleId } } : {}),
  };
  (world.tournaments ??= {})[t.id] = t;
  return t;
}

/** Tournament matches already on a card that hasn't run yet. */
function bookedRefs(world: World): Set<string> {
  const out = new Set<string>();
  for (const e of eventsBetween(world, world.day)) {
    if (e.result || e.taped || !e.card) continue;
    for (const s of e.card) if (s.kind === 'match' && s.tournament) out.add(`${s.tournament.id}:${s.tournament.round}:${s.tournament.slot}`);
  }
  return out;
}

/** Matches whose entrants are known and that aren't decided or booked yet. */
export function readyMatches(world: World, pid: string): { t: Tournament; round: number; slot: number; m: TournamentMatch }[] {
  const booked = bookedRefs(world);
  const out: { t: Tournament; round: number; slot: number; m: TournamentMatch }[] = [];
  for (const t of tournamentsOf(world, pid)) {
    if (t.endedDay !== undefined) continue;
    t.rounds.forEach((r, round) => r.forEach((m, slot) => {
      if (m.sides[0] && m.sides[1] && m.winner === undefined && !booked.has(`${t.id}:${round}:${slot}`)) out.push({ t, round, slot, m });
    }));
  }
  return out;
}

export function isBooked(world: World, t: Tournament, round: number, slot: number) {
  return bookedRefs(world).has(`${t.id}:${round}:${slot}`);
}

/** A card segment for a bracket match. Finals get more time. */
export function tournamentSegment(world: World, t: Tournament, round: number, slot: number): MatchSegment {
  const m = t.rounds[round][slot];
  const seg = newMatch(world, t.matchType);
  seg.sides = [[...m.sides[0]!], [...m.sides[1]!]];
  seg.minutes = round === t.rounds.length - 1 ? 18 : round === t.rounds.length - 2 ? 14 : 10;
  seg.tournament = { id: t.id, round, slot };
  return seg;
}

/** Record a winner and move them on; at the final, crown them. Returns a line for the show report. */
function decide(world: World, t: Tournament, round: number, slot: number, winner: 0 | 1, ev?: ScheduledEvent, rating?: number): string {
  const m = t.rounds[round][slot];
  m.winner = winner;
  if (ev) { m.eventId = ev.id; m.rating = Math.round(rating ?? 0); }
  const champ = m.sides[winner]!;
  if (round + 1 < t.rounds.length) {
    t.rounds[round + 1][Math.floor(slot / 2)].sides[slot % 2] = [...champ];
    return `${entrantName(world, champ)} advances in the ${t.name}.`;
  }
  t.winner = [...champ];
  t.endedDay = world.day;
  for (const id of champ) {
    const w = world.wrestlers[id];
    if (w) w.momentum = clamp(w.momentum + 25, -100, 100);
  }
  const title = t.prize ? world.titles[t.prize.titleId] : undefined;
  if (t.promotionId === world.playerPromotionId) {
    addInbox(world, {
      category: 'roster', title: `${entrantName(world, champ)} won the ${t.name}`,
      body: title
        ? `${entrantName(world, champ)} won the ${t.name} and earned a shot at the ${title.name}. Fans will expect that match soon.`
        : `${entrantName(world, champ)} won the ${t.name}. The win gives them real momentum.`,
      ref: { type: 'wrestler', id: champ[0] },
    });
  }
  return `${entrantName(world, champ)} wins the ${t.name}!${title ? ` They earn a shot at the ${title.name}.` : ''}`;
}

/** After a bracket match on a show: the winner moves on, even by DQ or count-out. A draw or no contest means booking it again. */
export function afterTournamentMatch(world: World, seg: MatchSegment, ev: ScheduledEvent, rating: number): string | undefined {
  if (!seg.tournament || seg.winner === null || seg.finish === 'no_contest') return undefined;
  const t = world.tournaments?.[seg.tournament.id];
  const m = t?.rounds[seg.tournament.round]?.[seg.tournament.slot];
  if (!t || !m || m.winner !== undefined || !m.sides[0] || !m.sides[1] || t.endedDay !== undefined) return undefined;
  const won = seg.sides[seg.winner];
  // The card may have been changed; only the real entrants settle the match.
  const idx = sameSet(won, m.sides[0]) ? 0 : sameSet(won, m.sides[1]) ? 1 : -1;
  if (idx < 0) return undefined;
  return decide(world, t, seg.tournament.round, seg.tournament.slot, idx as 0 | 1, ev, rating);
}

/** Someone can't go on (injured, gone): the other side moves on without a match. */
export function forfeitMatch(world: World, tid: string, round: number, slot: number, winner: 0 | 1): string {
  const t = world.tournaments?.[tid];
  const m = t?.rounds[round]?.[slot];
  if (!t || !m) return 'Match not found.';
  if (m.winner !== undefined) return 'That match is already decided.';
  if (!m.sides[0] || !m.sides[1]) return 'Both entrants have to be known first.';
  if (isBooked(world, t, round, slot)) return 'Take the match off the card first.';
  m.forfeit = true;
  decide(world, t, round, slot, winner);
  return '';
}

export function cancelTournament(world: World, tid: string) {
  if (!world.tournaments?.[tid]) return;
  delete world.tournaments[tid];
  for (const e of eventsBetween(world, world.day)) {
    if (e.result || e.taped || !e.card) continue;
    for (const s of e.card) if (s.kind === 'match' && s.tournament?.id === tid) delete s.tournament;
  }
}
