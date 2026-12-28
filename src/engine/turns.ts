// Heel and face turns.
//
// The player books a turn into a segment (a promo, an angle, or after a match). Whether the
// fans buy it depends on timing (a wrestler who turned last month won't be believed), on
// what the crowd already thinks of them, on their talking, on who they turn on, and on how
// well the segment goes. A turn that lands is a career moment; one that flops costs momentum.
// A turn can also be done quietly, with no story behind it: safe, but it builds nothing.

import { startFeud } from './card';
import { personalityOf } from './people';
import { popularityIn } from './ratings/wrestler';
import { Rng, hashString } from './rng';
import { incidentPost } from './social';
import { removeFromTeam, teamsOf } from './teams';
import type { Alignment, ScheduledEvent, Segment, SegmentResult, TurnPlan, TurnRecord, World, Wrestler } from './types';
import { clamp, newId, round1 } from './util';
import { worksFor, activePromotions } from './deals';

export const ALIGNMENT_LABEL: Record<Alignment, string> = { face: 'face', heel: 'heel', tweener: 'tweener' };

/** Days since their last turn (since the start of the game if they never turned here). */
export function daysSinceTurn(world: World, w: Wrestler): number {
  const last = w.turns?.[w.turns.length - 1];
  return world.day - (last?.day ?? -365);
}

/** Whether fans asked for this turn on social media lately. */
function fansAsked(world: World, w: Wrestler): boolean {
  return [...(world.feed ?? []), ...(world.saved ?? [])].some((p) => p.idea?.kind === 'turn' && p.idea.wrestlerIds[0] === w.id && world.day - p.day <= 90);
}

/** How likely the fans are to buy a turn, 0-100, and why. */
export function turnOutlook(world: World, w: Wrestler, to: Alignment, betrayId?: string): { score: number; reasons: string[] } {
  const region = w.contract ? world.promotions[w.contract.promotionId]?.homeRegion : undefined;
  const pop = popularityIn(w, region);
  const reasons: string[] = [];
  let score = 50;
  const add = (n: number, why: string) => { score += n; reasons.push(`${n > 0 ? '+' : ''}${n} ${why}`); };

  const since = daysSinceTurn(world, w);
  if (since < 90) add(-25, 'they turned too recently');
  else if (since < 180) add(-10, 'they turned not long ago');
  else if (since >= 365) add(8, "they've been the same for a long time");

  if (to === 'face' && w.alignment === 'heel') {
    if (w.momentum >= 15 && pop >= 40) add(15, 'the crowd already cheers them');
    else if (w.momentum <= -15) add(-8, 'they have no momentum');
  }
  if (to === 'heel' && w.alignment === 'face') {
    if (w.momentum <= -10) add(12, 'fans are tired of them as a face');
    else if (w.momentum >= 30) add(-8, 'fans love them as they are');
  }
  const talk = Math.round(((w.attrs.charisma + w.attrs.mic) / 2 - 55) * 0.4);
  if (talk) add(talk, talk > 0 ? 'they can sell it on the mic' : "they can't sell it on the mic");

  const target = betrayId ? world.wrestlers[betrayId] : undefined;
  if (target) {
    const tPop = popularityIn(target, region);
    const partner = teamsOf(world, w.id).some((t) => t.memberIds.includes(target.id));
    if (to === 'heel' && target.alignment !== 'heel') add(Math.round(4 + tPop / 10) + (partner ? 4 : 0), `turning on ${partner ? 'their partner ' : ''}${target.name} hurts`);
    else if (to === 'face' && target.alignment === 'heel') add(6 + (partner ? 4 : 0), `standing up to ${target.name}`);
  }
  if (fansAsked(world, w)) add(12, 'fans asked for it');
  if (to === 'tweener') score = 50 + (score - 50) / 2;
  return { score: Math.round(clamp(score)), reasons };
}

export function outlookLabel(score: number): string {
  return score >= 65 ? 'Fans are ready for this' : score >= 50 ? 'Should work' : score >= 35 ? 'Risky' : "Fans won't buy it";
}

/** Everyone who could turn in a segment: whoever is in it, and whoever comes out to attack somebody. */
export const canTurnIn = (seg: Segment): string[] => (seg.kind !== 'match' ? seg.participants
  : [...new Set([...seg.sides.flat(), ...(seg.after?.from === 'pick' ? seg.after.by ?? [] : [])])]);

/** What's wrong with a booked turn (undefined = fine). */
export function turnProblem(world: World, seg: Segment): string | undefined {
  const t = seg.turn;
  if (!t) return undefined;
  const w = world.wrestlers[t.wrestlerId];
  const ids = canTurnIn(seg);
  if (!w || !ids.includes(t.wrestlerId)) return 'The wrestler who turns has to be in the segment.';
  if (w.alignment === t.to) return `${w.name} is already a ${t.to}.`;
  if (t.betrayId === t.wrestlerId) return "They can't turn on themselves.";
  return undefined;
}

function applyTurn(world: World, w: Wrestler, to: Alignment, rec: Omit<TurnRecord, 'day' | 'from' | 'to'>) {
  (w.turns ??= []).push({ day: world.day, from: w.alignment, to, ...rec });
  if (w.turns.length > 20) w.turns.shift();
  w.alignment = to;
}

const RESULT_TEXT = {
  hit: (n: string, to: Alignment) => `${n}'s ${to} turn was a sensation.`,
  ok: (n: string, to: Alignment) => `${n} turned ${to}. The crowd went along with it.`,
  flop: (n: string, to: Alignment) => `${n} turned ${to}, and the fans didn't buy it.`,
} as const;

/**
 * Runs a booked turn after its segment. Changes the wrestler, the segment's rating and
 * notes, and starts a feud with whoever they turned on.
 */
export function resolveTurn(world: World, ev: ScheduledEvent, seg: Segment, r: SegmentResult): TurnRecord['result'] | undefined {
  const plan = seg.turn;
  if (!plan || turnProblem(world, seg)) return undefined;
  const w = world.wrestlers[plan.wrestlerId];
  const rng = new Rng(hashString(`${world.seed}:turn:${seg.id}`));
  const { score } = turnOutlook(world, w, plan.to, plan.betrayId);
  const roll = score + (r.rating - 50) * 0.4 + rng.range(-15, 15);
  const result: TurnRecord['result'] = roll >= 62 ? 'hit' : roll >= 40 ? 'ok' : 'flop';
  const was = w.momentum;

  const p = world.promotions[ev.promotionId];
  const region = p.homeRegion;
  const fx = { hit: { mom: 22, pop: 3, rating: 6 }, ok: { mom: 8, pop: 1, rating: 2 }, flop: { mom: -12, pop: -1, rating: -3 } }[result];
  applyTurn(world, w, plan.to, { eventName: ev.name, result });
  w.momentum = clamp(w.momentum + fx.mom, -100, 100);
  w.popularity[region] = round1(clamp(w.popularity[region] + fx.pop));
  // Stale wrestlers welcome a change; hot ones wonder why.
  w.morale = clamp(w.morale + (was <= -10 ? 5 : was >= 30 ? -4 : 0) + (result === 'flop' ? -3 : 0));
  r.rating = round1(clamp(r.rating + fx.rating));
  r.breakdown['Turn'] = fx.rating;
  r.notes.push(RESULT_TEXT[result](w.name, plan.to));

  const target = plan.betrayId ? world.wrestlers[plan.betrayId] : undefined;
  if (target) {
    for (const t of teamsOf(world, w.id).filter((t) => t.memberIds.includes(target.id))) removeFromTeam(world, t, w.id, `${w.name} turned on ${target.name}.`);
    const f = startFeud(world, ev.promotionId, [w.id], [target.id]);
    f.heat = Math.max(f.heat, result === 'hit' ? 55 : result === 'ok' ? 40 : 25);
    f.peakHeat = Math.max(f.peakHeat ?? 0, f.heat);
  }

  const lines = {
    hit: ['{n} TURNED {to}. I did not see that coming. {tag}', 'Chills. {n} just changed everything on {promo}.'],
    ok: ['So {n} is a {to} now. Interesting.', '{n} turning {to} on {promo}. Could work.'],
    flop: ['{n} as a {to}? Nobody asked for this.', 'That {n} turn fell flat. Dead silence in the building.'],
  }[result];
  incidentPost(world, `turn:${w.id}:${world.day}`, ev.promotionId, 'fan', lines, result === 'flop' ? 'negative' : 'hype', { n: w.name, to: plan.to });
  return result;
}

/** Change alignment with no story: nothing gained, a little momentum lost. */
export function quietTurn(world: World, w: Wrestler, to: Alignment) {
  if (w.alignment === to) return;
  applyTurn(world, w, to, { result: 'quiet' });
  w.momentum = clamp(Math.min(w.momentum, 10) - 5, -100, 100);
}

/** A turn for the player to book: an angle on the next show with this wrestler turning. */
export function turnDraft(world: World, w: Wrestler, to: Alignment, betrayId?: string): Segment {
  return {
    kind: 'angle', id: newId(world, 's'), participants: betrayId ? [w.id, betrayId] : [w.id], minutes: 6,
    turn: { wrestlerId: w.id, to, ...(betrayId ? { betrayId } : {}) } satisfies TurnPlan,
  };
}

/** AI promotions freshen up stale wrestlers now and then. */
export function aiTurns(world: World) {
  const rng = new Rng(hashString(`${world.seed}:aiturns:${world.day}`));
  for (const p of activePromotions(world)) {
    if (p.id === world.playerPromotionId || !rng.chance(0.15)) continue;
    const stale = Object.values(world.wrestlers)
      .filter((w) => worksFor(w, p.id) && !w.retired && w.alignment !== 'tweener' && w.momentum <= -15 && daysSinceTurn(world, w) >= 240)
      .sort((a, b) => a.momentum - b.momentum)[0];
    if (!stale) continue;
    const to: Alignment = stale.alignment === 'face' ? 'heel' : 'face';
    applyTurn(world, stale, to, { eventName: `${p.abbr} TV`, result: 'ok' });
    stale.momentum = clamp(stale.momentum + 15, -100, 100);
    if (personalityOf(stale).ambition >= 50) stale.morale = clamp(stale.morale + 3);
  }
}
