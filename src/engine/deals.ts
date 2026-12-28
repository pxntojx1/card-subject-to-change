// Who works where. A wrestler has a main contract and, when it isn't exclusive,
// can hold non-exclusive deals with other promotions on the side.
import { eventsOf, nightOf, onDay } from './eventindex';
import type { ContractPolicy, Promotion, World, Wrestler, WrestlerContract } from './types';

/** Every deal a wrestler holds, main contract first. */
export function contractsOf(w: Wrestler): WrestlerContract[] {
  return w.contract ? [w.contract, ...(w.sideDeals ?? [])] : [];
}

/** Their deal with this promotion, if any. */
export function contractWith(w: Wrestler | undefined, pid: string): WrestlerContract | undefined {
  if (!w?.contract) return undefined;
  if (w.contract.promotionId === pid) return w.contract;
  return w.sideDeals?.find((c) => c.promotionId === pid);
}

/** Under contract with this promotion (main deal or a side deal). */
export function worksFor(w: Wrestler | undefined, pid: string | undefined): boolean {
  return Boolean(pid && contractWith(w, pid));
}

/** Everyone under contract with a promotion, retired people left out. */
export function rosterOf(world: World, pid: string): Wrestler[] {
  return Object.values(world.wrestlers).filter((w) => !w.retired && worksFor(w, pid));
}

/** Every deal is non-exclusive, so another non-exclusive promotion can sign them on the side. */
export function openToSideDeals(w: Wrestler): boolean {
  return Boolean(w.contract) && !w.retired && contractsOf(w).every((c) => !c.exclusive);
}

export const POLICY_LABEL: Record<ContractPolicy, string> = {
  exclusive: 'Exclusive deals only',
  mixed: 'Exclusive and non-exclusive',
  open: 'Non-exclusive deals only',
};

/** A promotion's signing policy; when the save doesn't say, it follows the company's size. */
export function policyOf(p: Promotion): ContractPolicy {
  return p.contractPolicy ?? (p.size === 'global' ? 'exclusive' : p.size === 'local' ? 'open' : 'mixed');
}

/** Whether a deal of this kind is allowed under the promotion's policy. */
export function policyAllows(p: Promotion, exclusive: boolean): boolean {
  const pol = policyOf(p);
  return pol === 'mixed' || (pol === 'exclusive') === exclusive;
}

/** The exclusivity a promotion offers by default for a kind of deal. */
export function defaultExclusive(p: Promotion, type: WrestlerContract['type']): boolean {
  const pol = policyOf(p);
  return pol === 'exclusive' ? true : pol === 'open' ? false : type === 'written';
}

/** Another promotion's show on this day already has them booked. */
export function bookedElsewhere(world: World, wid: string, day: number, pid: string): { promotionId: string; name: string } | undefined {
  // A taping's cards are on its episodes; an episode already recorded, or recorded another night, isn't work that day.
  const tonight = onDay(world, day).flatMap((ev) => (ev.kind === 'taping' ? eventsOf(world, ev.promotionId).filter((e) => e.tapedAt === ev.id) : nightOf(ev) === ev.day ? [ev] : []));
  for (const ev of tonight) {
    if (ev.promotionId === pid || ev.result || ev.taped || !ev.card?.length) continue;
    const on = ev.card.some((s) => (s.kind === 'match' ? s.sides.some((x) => x.includes(wid)) : s.participants.includes(wid)));
    if (on) return { promotionId: ev.promotionId, name: ev.name };
  }
  return undefined;
}

/** Derive each promotion's policy from the deals it already has (after an import). */
export function derivePolicies(world: World) {
  for (const p of activePromotions(world)) {
    if (p.contractPolicy) continue;
    const deals = Object.values(world.wrestlers).map((w) => contractWith(w, p.id)).filter((c): c is WrestlerContract => Boolean(c));
    if (deals.length < 5) continue;
    const share = deals.filter((c) => c.exclusive).length / deals.length;
    p.contractPolicy = share >= 0.9 ? 'exclusive' : share <= 0.1 ? 'open' : 'mixed';
  }
}

/** Companies still running (closed ones keep their history but do nothing). */
export function activePromotions(world: World): Promotion[] {
  return Object.values(world.promotions).filter((p) => p.closed === undefined);
}
