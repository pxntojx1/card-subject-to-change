// Managers and valets: someone on the roster who talks for a wrestler and stands in their corner.
import type { MatchSegment, Promotion, ScheduledEvent, World, Wrestler } from './types';
import { Rng, hashString } from './rng';
import { contractsOf, defaultExclusive, rosterOf, worksFor } from './deals';
import { askingSalary } from './economy';
import { defaultChemistry } from './ratings/match';
import { clamp, round1 } from './util';
import { addInbox } from './inbox';

/** A manager can look after this many wrestlers at once. */
export const MAX_CLIENTS = 3;

export function clientsOf(world: World, m: Wrestler): Wrestler[] {
  return Object.values(world.wrestlers).filter((w) => w.managerId === m.id && !w.retired);
}

/** They share a promotion. */
const together = (a: Wrestler, b: Wrestler) => contractsOf(a).some((c) => worksFor(b, c.promotionId));

/** Who could manage this wrestler: someone else on a shared roster with room for another client. */
export function eligibleManagers(world: World, w: Wrestler, pid: string): Wrestler[] {
  return rosterOf(world, pid).filter((m) => m.id !== w.id && m.managerId !== w.id && (clientsOf(world, m).length < MAX_CLIENTS || w.managerId === m.id));
}

/** Assign or remove a manager. The bond starts from how well the two get on. */
export function setManager(world: World, w: Wrestler, managerId: string | undefined) {
  if (!managerId) { delete w.managerId; delete w.managerBond; return; }
  const m = world.wrestlers[managerId];
  if (!m || m.id === w.id || !together(w, m)) return;
  w.managerId = m.id;
  w.managerBond = Math.round(clamp(55 + defaultChemistry(w, m, String(world.rosterSeed ?? world.seed)) * 2.5));
}

/** Their manager, if they're there for this show: same promotion, not away or suspended. */
export function managerAt(world: World, w: Wrestler, pid: string, day = world.day): Wrestler | undefined {
  const m = w.managerId ? world.wrestlers[w.managerId] : undefined;
  if (!m || m.retired || !worksFor(m, pid)) return undefined;
  if ((m.injuredUntil ?? -1) >= day && (m.outReason ?? 'injury') !== 'injury') return undefined;
  return m;
}

/** For a promo: the manager does the talking when they're better on the mic. */
export function withMouthpiece(world: World, w: Wrestler, pid: string): { w: Wrestler; by?: Wrestler } {
  const m = managerAt(world, w, pid);
  if (!m || (m.attrs.mic <= w.attrs.mic && m.attrs.charisma <= w.attrs.charisma)) return { w };
  return {
    w: { ...w, attrs: { ...w.attrs, mic: Math.max(w.attrs.mic, m.attrs.mic * 0.95), charisma: Math.max(w.attrs.charisma, (w.attrs.charisma + m.attrs.charisma) / 2) } },
    by: m,
  };
}

/**
 * A match with managers at ringside. Their charisma adds to the atmosphere; a heel manager
 * may get involved to win it, which draws heat but cheapens the match. The bond moves with results.
 */
export function ringsideEffect(world: World, ev: ScheduledEvent, seg: MatchSegment, rng: Rng): { bonus: number; heat: number; notes: string[] } {
  const notes: string[] = [];
  let bonus = 0;
  let heat = 0;
  seg.sides.forEach((side, i) => {
    const seen = new Set<string>();
    for (const id of side) {
      const w = world.wrestlers[id];
      const m = w && managerAt(world, w, ev.promotionId, ev.day);
      if (!w || !m) continue;
      if (!seen.has(m.id)) {
        seen.add(m.id);
        bonus += Math.max(0, (m.attrs.charisma - 50) / 30);
        m.lastAppearanceDay = world.day;
        if (seg.winner === i && m.alignment === 'heel' && seg.finish !== 'interference' && seg.finish !== 'squash' && rng.chance(0.3)) {
          bonus -= 1.5;
          heat += 3;
          notes.push(`${m.name} got involved to help ${w.name} win.`);
        }
      }
      if (seg.winner !== null) w.managerBond = Math.round(clamp((w.managerBond ?? 50) + (seg.winner === i ? 2 : -2)));
    }
  });
  return { bonus: round1(Math.min(bonus, 2.5)), heat, notes };
}

/** Sign a retired wrestler back as a manager only. */
export function managerSalary(w: Wrestler, p: Promotion): number {
  return Math.max(300, Math.round((askingSalary(w, p.size, p.homeRegion) * 0.35) / 50) * 50);
}

export function hireAsManager(world: World, w: Wrestler, pid: string): string {
  const p = world.promotions[pid];
  if (w.contract && !worksFor(w, pid)) return `${w.name} is under contract elsewhere.`;
  const amount = managerSalary(w, p);
  w.retired = false;
  delete w.retiredDay;
  w.managerOnly = true;
  w.contract = { promotionId: pid, type: 'written', amount, startDay: world.day, endDay: world.day + 52 * 7, exclusive: defaultExclusive(p, 'written') };
  w.morale = Math.max(w.morale, 60);
  return `${w.name} is back as a manager.`;
}

/**
 * Weekly: unhappy pairs drift apart (the player decides through an incident when it boils over),
 * AI promotions sometimes pair a poor talker with a good one, and split pairs that sour.
 */
export function weeklyManagers(world: World) {
  const rng = new Rng(hashString(`${world.seed}:managers:${world.day}`));
  for (const w of Object.values(world.wrestlers)) {
    if (!w.managerId) continue;
    const m = world.wrestlers[w.managerId];
    if (!m || m.retired || !together(w, m)) { delete w.managerId; delete w.managerBond; continue; }
    let d = 0;
    if (w.morale < 35) d -= 1;
    if (m.morale < 35) d -= 1;
    if (w.morale >= 65 && m.morale >= 65) d += 1;
    w.managerBond = Math.round(clamp((w.managerBond ?? 50) + d));
    const ai = !worksFor(w, world.playerPromotionId);
    if (ai && (w.managerBond ?? 50) < 15 && rng.chance(0.1)) { delete w.managerId; delete w.managerBond; }
  }
  for (const p of Object.values(world.promotions)) {
    if (p.id === world.playerPromotionId || !rng.chance(0.04)) continue;
    const roster = rosterOf(world, p.id);
    const client = roster.filter((w) => !w.managerId && !w.managerOnly && w.attrs.mic < 45 && w.cardPosition !== 'jobber').sort((a, b) => a.attrs.mic - b.attrs.mic)[0];
    const talker = client && roster.filter((m) => m.id !== client.id && m.attrs.mic >= 65 && m.alignment === client.alignment && clientsOf(world, m).length < MAX_CLIENTS && m.cardPosition !== 'main')
      .sort((a, b) => b.attrs.mic - a.attrs.mic)[0];
    if (client && talker) setManager(world, client, talker.id);
  }
}

/** For the inbox when the player's pair splits on bad terms. */
export function splitNotice(world: World, w: Wrestler, m: Wrestler, feud: boolean) {
  addInbox(world, { category: 'roster', title: feud ? `${m.name} turned on ${w.name}` : `${w.name} and ${m.name} part ways`, body: feud ? `The partnership is over and it's personal now. A feud between them has started.` : `${m.name} no longer manages ${w.name}.`, ref: { type: 'wrestler', id: w.id } });
}
