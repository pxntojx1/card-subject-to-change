// Contract clauses: extra terms that change what a wrestler asks for and what the promotion can do.
import { eventsOf } from './eventindex';
import { friendLeft } from './relationships';
import type { ContractClauses, MatchSegment, Promotion, Segment, World, Wrestler, WrestlerContract } from './types';
import { Rng, hashString } from './rng';
import { personalityOf } from './people';
import { addInbox } from './inbox';
import { contractWith, contractsOf, worksFor } from './deals';
import { ringName } from './generate/names';
import { formatMoney } from './economy';
import { formatDate } from './calendar';
import { clamp, round1 } from './util';

export type ClauseKey = keyof ContractClauses;

export const CLAUSES: { key: ClauseKey; label: string; blurb: string }[] = [
  { key: 'creative', label: 'Creative control', blurb: "They can refuse to lose clean or to turn. They'll take less money for it." },
  { key: 'dates', label: 'Guaranteed dates', blurb: 'A minimum number of appearances every four weeks. Missed dates are paid and hurt morale.' },
  { key: 'ppvBonus', label: 'Special event bonus', blurb: 'Extra pay every time they work a special event.' },
  { key: 'buyout', label: 'Exit clause', blurb: 'They can leave on 30 days\' notice; you can let them go for a fixed fee.' },
  { key: 'nameRights', label: 'We own the ring name', blurb: 'If they leave, the name stays with you and they have to wrestle under a new one.' },
  { key: 'noCompete', label: 'Non-compete', blurb: "After a release or an early exit they can't work for a rival for a while." },
];

/** Stars with a big ego insist on creative control. */
export function wantsCreative(w: Wrestler): boolean {
  return w.hidden.ego >= 70 && Math.max(...Object.values(w.popularity)) >= 55;
}

/** What they'd like in the deal, for the negotiation screen. */
export function clauseWants(w: Wrestler): ClauseKey[] {
  const p = personalityOf(w);
  const out: ClauseKey[] = [];
  if (wantsCreative(w)) out.push('creative');
  if (p.loyalty < 40) out.push('buyout');
  if (Math.max(...Object.values(w.popularity)) < 35) out.push('dates');
  return out;
}

/** Default values when a clause is switched on in an offer. */
export function defaultClause(key: ClauseKey, amount: number, type: WrestlerContract['type']): ContractClauses {
  switch (key) {
    case 'creative': return { creative: true };
    case 'dates': return { dates: 3 };
    case 'ppvBonus': return { ppvBonus: Math.max(100, Math.round((type === 'written' ? amount : amount * 2) / 100) * 100) };
    case 'buyout': return { buyout: Math.round((type === 'written' ? amount * 2 : amount * 3) / 50) * 50 };
    case 'nameRights': return { nameRights: true };
    case 'noCompete': return { noCompete: 13 };
  }
}

/**
 * How the clauses move the money they ask for. Terms that help them (creative control, dates,
 * bonuses, a way out) bring the salary down; terms that help the promotion push it up.
 */
export function clauseFactor(_world: World, w: Wrestler, c: ContractClauses | undefined): number {
  const pers = personalityOf(w);
  const pop = Math.max(...Object.values(w.popularity));
  let f = 1;
  if (c?.creative) f *= 0.9;
  else if (wantsCreative(w)) f *= 1.25;
  if (c?.dates) f *= 1 - 0.025 * c.dates;
  if (c?.ppvBonus) f *= 0.95;
  if (c?.buyout !== undefined) f *= pers.loyalty < 40 ? 0.88 : 0.94;
  if (c?.nameRights) f *= pop >= 60 ? 1.25 : pop >= 35 ? 1.12 : 1.05;
  if (c?.noCompete) f *= 1 + c.noCompete / 13 * 0.06;
  return f;
}

/** The clauses an AI promotion puts in a new deal. */
export function aiClauses(_world: World, w: Wrestler, p: Promotion, type: WrestlerContract['type'], rng: Rng): ContractClauses | undefined {
  const c: ContractClauses = {};
  const big = p.size === 'global' || p.size === 'national';
  if (wantsCreative(w) && rng.chance(0.5)) c.creative = true;
  if (big && type === 'written') { c.noCompete = 13; if (rng.chance(0.6)) c.nameRights = true; }
  if (big && rng.chance(0.4)) Object.assign(c, defaultClause('ppvBonus', 400, type));
  if (type === 'per_appearance' && rng.chance(0.3)) c.dates = 2;
  return Object.keys(c).length ? c : undefined;
}

/** Short text for a deal's clauses. */
export function clausesText(c: ContractClauses | undefined): string[] {
  if (!c) return [];
  const out: string[] = [];
  if (c.creative) out.push('Creative control');
  if (c.dates) out.push(`${c.dates} guaranteed dates every 4 weeks`);
  if (c.ppvBonus) out.push(`${formatMoney(c.ppvBonus)} per special event`);
  if (c.buyout !== undefined) out.push(`Exit clause (${formatMoney(c.buyout)} buyout)`);
  if (c.nameRights) out.push('Promotion owns the ring name');
  if (c.noCompete) out.push(`${c.noCompete}-week non-compete`);
  return out;
}

const CLEAN = new Set(['clean', 'squash']);

/** Creative control problems on a segment: losing clean or turning without agreeing. */
export function creativeIssues(world: World, pid: string, seg: Segment): string[] {
  const out: string[] = [];
  const has = (id: string) => Boolean(contractWith(world.wrestlers[id], pid)?.clauses?.creative);
  if (seg.kind === 'match' && seg.winner !== null && !seg.randomWinner && CLEAN.has(seg.finish)) {
    const losers = (seg as MatchSegment).sides.filter((_, i) => i !== seg.winner).flat();
    for (const id of losers) if (has(id)) out.push(`${world.wrestlers[id].name} has creative control and won't lose clean. Let them win or use a protected finish (DQ, count-out, cheating, interference).`);
  }
  if (seg.turn && has(seg.turn.wrestlerId)) out.push(`${world.wrestlers[seg.turn.wrestlerId].name} has creative control and won't agree to turn.`);
  return out;
}

/** Ring name rights and manager links when someone leaves a promotion. */
export function afterLeaving(world: World, w: Wrestler, pid: string, c: WrestlerContract) {
  friendLeft(world, w, pid);
  if (c.clauses?.nameRights) {
    const rng = new Rng(hashString(`${world.seed}:rename:${w.id}:${world.day}`));
    const old = w.name;
    w.formerNames = [...(w.formerNames ?? []), old];
    w.name = ringName(rng, w.nationality, w.gender, w.style);
    // A new name starts from less: fans have to find them again.
    for (const r of Object.keys(w.popularity) as (keyof typeof w.popularity)[]) w.popularity[r] = round1(w.popularity[r] * 0.85);
    if (pid === world.playerPromotionId) addInbox(world, { category: 'roster', title: `${old} has to change names`, body: `You own the name "${old}". They'll wrestle as ${w.name} from now on.`, ref: { type: 'wrestler', id: w.id } });
  }
  // A manager and client who no longer share a roster split up.
  if (w.managerId && !contractsOf(w).some((x) => worksFor(world.wrestlers[w.managerId!], x.promotionId))) delete w.managerId;
  for (const o of Object.values(world.wrestlers)) {
    if (o.managerId === w.id && !contractsOf(o).some((x) => worksFor(w, x.promotionId))) delete o.managerId;
  }
}

/** Appearances for a promotion since a day. */
function appearancesFor(world: World, wid: string, pid: string, since: number): number {
  let n = 0;
  for (const ev of eventsOf(world, pid)) {
    if (!ev.result || ev.day < since || ev.day > world.day || !ev.card) continue;
    if (ev.card.some((s) => (s.kind === 'match' ? s.sides.some((x) => x.includes(wid)) : s.participants.includes(wid)))) n++;
  }
  return n;
}

/**
 * Weekly: date guarantees are checked every four weeks, and unhappy wrestlers with
 * an exit clause may give notice.
 */
export function weeklyClauses(world: World) {
  const rng = new Rng(hashString(`${world.seed}:clauses:${world.day}`));
  const me = world.playerPromotionId;
  for (const w of Object.values(world.wrestlers)) {
    if (w.retired) continue;
    for (const c of contractsOf(w)) {
      const mine = c.promotionId === me;
      const cl = c.clauses;
      if (!cl) continue;
      if (cl.dates) {
        const from = Math.max(c.startDay, c.datesCheckedDay ?? c.startDay);
        if (world.day - from >= 28) {
          const got = appearancesFor(world, w.id, c.promotionId, world.day - 28);
          c.datesCheckedDay = world.day;
          const missed = Math.max(0, cl.dates - got);
          if (missed > 0) {
            const owed = c.type === 'per_appearance' ? missed * c.amount : 0;
            world.promotions[c.promotionId].money -= owed;
            w.morale = round1(clamp(w.morale - 3 * missed));
            if (mine) addInbox(world, { category: 'contract', title: `${w.name} missed guaranteed dates`, body: `${w.name}'s deal guarantees ${cl.dates} appearances every four weeks; they got ${got}.${owed ? ` You paid ${formatMoney(owed)} for the missed dates.` : ''} They're not happy about it.`, ref: { type: 'wrestler', id: w.id } });
          }
        }
      }
      // Exit clause: an unhappy wrestler, or one with a much better offer, gives notice.
      if (cl.buyout !== undefined && !c.notice && c.endDay - world.day > 30) {
        const better = w.rivalOffer && c === w.contract && w.rivalOffer.amount > c.amount * 1.3;
        if ((w.morale < 30 || better) && rng.chance(0.15)) {
          c.notice = true;
          c.endDay = world.day + 30;
          if (cl.noCompete) w.noCompete = { promotionId: c.promotionId, until: c.endDay + cl.noCompete * 7 };
          if (mine) addInbox(world, { category: 'contract', title: `${w.name} gave notice`, body: `${w.name} is using the exit clause and leaves on ${formatDate(world.startDate, c.endDay, false)}.${better ? ' They have a better offer.' : ' They are unhappy here.'} You can still talk to them about a new deal.`, ref: { type: 'wrestler', id: w.id }, actions: [{ id: 'open_contract', label: 'Negotiate' }, { id: 'pass', label: 'Let them go' }], topic: 'contract' });
        }
      }
    }
  }
}
