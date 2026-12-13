// The database editor: change anything in the world by hand.
//
// These are the edits that touch more than one field and need to keep the world
// consistent (contracts, titles, retirement, companies). Plain numbers and names are
// edited straight on the objects by the editor screen.

import { leaveDeal } from './contracts';
import { contractsOf } from './deals';
import { updateCardPositions } from './cardpos';
import { cardPositionFor } from './generate/wrestler';
import { closePromotion, foundPromotion } from './history';
import { retireWrestler } from './retirement';
import { Rng, hashString } from './rng';
import { startReign, vacateTitle } from './titles';
import type { PromotionSize, RegionId, Title, World, Wrestler, WrestlerContract } from './types';
import { clamp } from './util';

export interface EditorDeal { promotionId: string; type: WrestlerContract['type']; amount: number; weeks: number; exclusive: boolean }

/** Put a wrestler on a deal, ending every other one. No negotiation, no fees. */
export function editorSign(world: World, w: Wrestler, d: EditorDeal) {
  for (const c of contractsOf(w)) leaveDeal(world, w, c.promotionId, 'released');
  w.contract = { promotionId: d.promotionId, type: d.type, amount: Math.max(0, Math.round(d.amount)), startDay: world.day, endDay: world.day + Math.max(1, d.weeks) * 7, exclusive: d.exclusive };
  delete w.rivalOffer;
  delete w.preContract;
  delete w.talks;
  delete w.barred;
  const p = world.promotions[d.promotionId];
  w.cardPosition = cardPositionFor(w.popularity[p.homeRegion]);
  updateCardPositions(world, d.promotionId);
}

/** End every deal: a free agent, with no payout. */
export function editorRelease(world: World, w: Wrestler) {
  for (const c of contractsOf(w)) leaveDeal(world, w, c.promotionId, 'released');
}

/** Change a contract's end date or money without re-signing. */
export function editorExtend(w: Wrestler, weeksLeft: number, day: number) {
  if (w.contract) w.contract.endDay = day + Math.max(1, Math.round(weeksLeft)) * 7;
}

export function editorRetire(world: World, w: Wrestler) {
  if (!w.retired) retireWrestler(world, w);
}

/** Back from retirement, as a free agent. */
export function editorUnretire(w: Wrestler) {
  delete w.retired;
  delete w.retiredDay;
  delete w.retiredFrom;
}

export function editorSetAge(world: World, w: Wrestler, age: number) {
  // A few months past the birthday, so the age shown is the age asked for.
  const days = Math.round(clamp(age, 16, 70) * 365.25) + 120;
  w.birthDay = world.day - days;
}

/** Crown new champions (empty: vacate). The reign starts today, outside any show. */
export function editorSetChampion(world: World, t: Title, holderIds: string[]) {
  const same = holderIds.length === t.holderIds.length && holderIds.every((id) => t.holderIds.includes(id));
  if (same) return;
  vacateTitle(world, t, 'vacated');
  if (holderIds.length) startReign(world, t, holderIds);
}

/** A new company, filled with free agents from its region. */
export function editorFoundPromotion(world: World, o: { name: string; abbr: string; region: RegionId; size: PromotionSize }): string | undefined {
  const rng = new Rng(hashString(`${world.seed}:editor:${world.nextId}`));
  const p = foundPromotion(world, rng, o.region);
  if (!p) return 'Not enough free agents to start a company there.';
  if (o.name.trim()) p.name = o.name.trim();
  if (o.abbr.trim()) p.abbr = o.abbr.trim().toUpperCase().slice(0, 8);
  p.size = o.size;
  for (const s of p.shows) s.name = s.name.replace(/^\S+/, p.abbr);
  return undefined;
}

export function editorClosePromotion(world: World, pid: string): string | undefined {
  if (pid === world.playerPromotionId) return "You can't close the company you run.";
  const p = world.promotions[pid];
  if (!p || p.closed !== undefined) return 'Already closed.';
  closePromotion(world, p, 'closed by the editor');
  return undefined;
}
