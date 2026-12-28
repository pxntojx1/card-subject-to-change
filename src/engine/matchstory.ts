import { MATCH_LINES } from './matchlines';
import type { LineTier } from './beatlines';
import { ruleOf } from './matchrules';
import { MOVES, fallOf, howItEnds, movesOf } from './moves';
import { Rng, hashString } from './rng';
import { sideName } from './teams';
import type { MatchBeat, MatchSegment, SegmentResult, World, Wrestler } from './types';
import { clamp } from './util';

/**
 * A match told in three moments: how it started, where it turned and how it ended, and a
 * fourth when somebody attacks after the bell. It reads
 * the booking and the rating, uses its own dice, and never shifts the simulation.
 */

// A small company lives around 45: that is an ordinary night, not a bad one.
const tierOf = (n: number): LineTier => (n >= 66 ? 'great' : n >= 41 ? 'good' : 'bad');

/** Lines already used tonight, so a show doesn't tell the same thing twice. */
const usedAt = new WeakMap<object, Set<string>>();

const WEAPON_RULES = new Set(['no_dq', 'street_fight', 'extreme_rules', 'falls_count_anywhere', 'backstage_brawl', 'barbed_wire', 'deathmatch', 'arena_brawl', 'weapons', 'tables', 'tlc', 'cell', 'pole', 'last_man_standing', 'i_quit', 'first_blood']);
const ENDS: Record<string, string> = {
  ladder: 'climb', tlc: 'climb', x_ropes: 'climb', flag: 'climb', king_of_mountain: 'climb', escape_cage: 'escape', bamboo_prison: 'escape',
  rumble: 'lastone', reverse_royal: 'lastone', lottery_royal: 'lastone', battle_royal: 'lastone', last_man_standing: 'tencount', i_quit: 'quit', tables: 'table',
  ambulance: 'putaway', stretcher: 'putaway', casket: 'putaway', buried_alive: 'putaway', first_blood: 'gimmick', strap: 'gimmick', inferno: 'gimmick', scaffold: 'gimmick',
};

const lead = (ws: Wrestler[], k: keyof Wrestler['attrs']) => ws.reduce((s, w) => s + w.attrs[k], 0) / Math.max(1, ws.length);

export interface MatchFacts {
  rating: number;
  heat?: number;
  /** Whoever ran in, and it happened. */
  helpers: string[];
  /** Whatever happened once the bell had rung. */
  after?: SegmentResult['after'];
  /** The show, to avoid repeating a line. */
  show?: object;
}

export function tellMatch(world: World, seg: MatchSegment, f: MatchFacts): MatchBeat[] {
  const rng = new Rng(hashString(`${seg.id}:match`));
  const all = seg.sides.flat().map((id) => world.wrestlers[id]).filter(Boolean);
  if (all.length < 2) return [];
  const rule = ruleOf(seg);
  const many = seg.sides.length > 2;
  const fall = fallOf(world, seg);
  const how = howItEnds(seg);
  const by = fall?.by ?? all[0];
  const on = fall?.on ?? all[all.length - 1];
  const fin = how === 'stolen' ? movesOf(world, on).finisher : movesOf(world, by).finisher;
  const winSide = seg.winner === null ? undefined : seg.sides[seg.winner];
  const a = seg.sides[0], b = seg.sides[1];
  const v: Record<string, string> = {
    a: sideName(world, a), b: sideName(world, b),
    w: winSide ? sideName(world, winSide) : '', l: winSide ? sideName(world, seg.sides.find((_, i) => i !== seg.winner)!) : '',
    by: by.name, on: on.name, fin: fin.name, sig: movesOf(world, by).signature.name,
    title: seg.titleId ? world.titles[seg.titleId]?.name ?? '' : '', h: sideName(world, f.helpers), x: '',
  };

  // The start: bad blood, a belt, or the way these people wrestle.
  const sa = a.map((id) => world.wrestlers[id]).filter(Boolean), sb = b.map((id) => world.wrestlers[id]).filter(Boolean);
  const start = many ? 'chaos'
    : (f.heat ?? 0) >= 50 ? 'brawl'
      : v.title ? 'title'
        : Math.min(lead(sa, 'aerial'), lead(sb, 'aerial')) >= 60 ? 'speed'
          : Math.min(lead(sa, 'technical'), lead(sb, 'technical')) >= 60 ? 'holds'
            : Math.min(lead(sa, 'strength'), lead(sb, 'strength')) >= 66 ? 'power' : 'plain';

  // The turn: what the player booked to happen comes first.
  const heel = !many && winSide && sa[0] && sb[0] && sa[0].alignment !== sb[0].alignment
    ? ([sa, sb].find((s) => s[0].alignment === 'heel') ?? undefined) : undefined;
  let turn: string;
  let who = [by.id], against = [on.id];
  if (how === 'kickout') turn = MOVES[fin.move]?.kind === 'hold' ? 'escape' : 'kickout';
  else if (f.helpers.length) { turn = 'runin'; who = f.helpers; }
  else if (WEAPON_RULES.has(rule)) turn = 'weapon';
  else if (heel) {
    const other = heel === sa ? sb : sa;
    const heelWins = heel.includes(by);
    if (heelWins || rng.chance(0.5)) { turn = 'heel'; v.h = sideName(world, heel.map((w) => w.id)); v.x = sideName(world, other.map((w) => w.id)); who = heel.map((w) => w.id); against = other.map((w) => w.id); } else turn = 'comeback';
  } else if (by.attrs.aerial >= 62 && rng.chance(0.5)) turn = 'dive';
  else turn = 'nearfall';

  const end = seg.finish === 'dq' ? 'dq' : seg.finish === 'countout' ? 'countout' : seg.finish === 'draw' ? 'draw'
    : seg.finish === 'no_contest' || seg.winner === null ? 'none'
      : ENDS[rule] ?? (seg.matchType === 'battle_royal' || seg.format === 'battle_royal' ? 'lastone'
        : seg.finish === 'squash' ? 'squash' : how === 'rollup' ? 'rollup' : how === 'stolen' ? 'stolen' : how === 'kickout' ? (MOVES[fin.move]?.kind === 'hold' ? 'secondtap' : 'second')
          : seg.finish === 'cheating' ? 'cheat' : seg.finish === 'interference' ? 'help'
            : MOVES[fin.move]?.kind === 'hold' ? 'tap' : 'finisher');

  // The crowd warms up as it goes; a hot feud has them from the bell, and a flat finish sends them home.
  const flat = end === 'none' || end === 'dq' || end === 'countout' ? -8 : end === 'rollup' ? -2 : 3;
  const score = { start: clamp(f.rating - 3 + (f.heat ?? 0) / 12), turn: clamp(f.rating + (how === 'kickout' ? 6 : turn === 'runin' ? 3 : 0)), finish: clamp(f.rating + flat) };
  let used = f.show ? usedAt.get(f.show) : undefined;
  if (f.show && !used) usedAt.set(f.show, used = new Set());
  const choose = (all: readonly (readonly [string, string])[]) => {
    const fresh = all.filter((l) => !used?.has(l[0]));
    const got = rng.pick(fresh.length ? [...fresh] : [...all])[0];
    used?.add(got);
    return got;
  };
  const line = (key: string, n: number) => choose(MATCH_LINES[key][tierOf(n)]).replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');
  const flatOnes = end === 'none' || end === 'draw';
  const out: MatchBeat[] = [
    { beat: 'start', id: start, score: score.start, text: line(`start.${start}`, score.start), who: a, on: b },
    { beat: 'turn', id: turn, score: score.turn, text: line(`turn.${turn}`, score.turn), who, on: against },
    { beat: 'finish', id: end, score: score.finish, text: line(`finish.${end}`, score.finish), who: flatOnes ? a : end === 'dq' || end === 'countout' ? winSide! : [by.id], on: flatOnes ? b : end === 'dq' || end === 'countout' ? seg.sides.find((_, i) => i !== seg.winner)! : [on.id] },
  ];
  // A squash is over before there is a middle.
  if (end === 'squash') out.splice(1, 1);
  if (f.after && seg.after) {
    const id = f.after.end === 'betray' || f.after.end === 'save' ? f.after.end : seg.after.kind;
    v.p = sideName(world, f.after.by); v.q = sideName(world, f.after.on); v.s = sideName(world, f.after.save);
    const n = clamp(f.rating + (id === 'betray' || id === 'save' ? 8 : 5));
    out.push({ beat: 'after', id, score: n, text: line(`after.${id}${id === 'betray' && f.after.save.length ? 'save' : ''}`, n), who: f.after.by, on: f.after.on, ...(f.after.save.length ? { save: f.after.save } : {}) });
  }
  return out;
}
