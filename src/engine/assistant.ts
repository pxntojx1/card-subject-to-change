/**
 * The assistant: runs the business for the player while they are on holiday, and any day
 * for the jobs the player hands over in Settings (staff responsibilities, like Football Manager).
 *
 * It renews the people worth keeping, lets the rest go, signs free agents to keep the roster
 * at size, finds a network when there's no deal, and accepts sponsor offers.
 */
import { eventsOf } from './eventindex';
import type { DealKind, Promotion, Wrestler, World } from './types';
import { demands, negotiate, canWorkFor } from './contracts';
import { overallRating } from './ratings/wrestler';
import { acceptTvOffer, dealOf } from './tv';
import { canCarry, canShop, counterTv, acceptTvTerms, networkInterest, pitchNetwork } from './tvdeals';
import { acceptSponsorOffer, ensureSponsors, SPONSOR_SLOTS } from './sponsors';
import { addInbox } from './inbox';
import { formatMoney } from './economy';
import { worksFor } from './deals';

export type Duty = 'contracts' | 'signings' | 'tv' | 'sponsors';
export const DUTIES: [Duty, string, string][] = [
  ['contracts', 'Contract renewals', 'Re-signs the wrestlers worth keeping before their deals run out and lets the rest go.'],
  ['signings', 'Free-agent signings', 'Signs free agents when the roster drops below its usual size.'],
  ['tv', 'TV deals', 'Accepts renewals and finds a network when you have no deal.'],
  ['sponsors', 'Sponsor offers', 'Accepts sponsor offers while there is room for another deal.'],
];

/** What the assistant did, for the holiday summary. */
export interface AssistantLog { renewed: string[]; letGo: string[]; signed: string[]; tv: string[]; sponsors: string[] }
export const emptyLog = (): AssistantLog => ({ renewed: [], letGo: [], signed: [], tv: [], sponsors: [] });

/** Smallest roster the assistant keeps, by company size. */
const MIN_ROSTER: Record<Promotion['size'], number> = { local: 14, regional: 20, national: 28, global: 40 };

const me = (world: World) => world.promotions[world.playerPromotionId];
const roster = (world: World) => Object.values(world.wrestlers).filter((w) => worksFor(w, world.playerPromotionId) && !w.retired);
const ageOf = (world: World, w: Wrestler) => (world.day - w.birthDay) / 365.25;

/** How much a wrestler is worth to us: ring work plus drawing power at home. */
function value(world: World, w: Wrestler) {
  return overallRating(w.attrs) * 0.55 + (w.popularity[me(world).homeRegion] ?? 0) * 0.45;
}

/** Roster size the assistant aims for: what the player had, never below the floor for our size. */
export function rosterGoal(world: World) {
  const p = me(world);
  return Math.max(p.rosterTarget ?? 0, MIN_ROSTER[p.size]);
}

/** Money coming in per week, from the last four weeks of shows and sponsors. */
function weeklyIncome(world: World) {
  const shows = eventsOf(world, world.playerPromotionId).filter((e) => e.result && e.day >= world.day - 28);
  const gross = shows.reduce((s, e) => s + e.result!.gate + e.result!.tvRevenue + e.result!.ppvRevenue + (e.result!.merch ?? 0), 0) / 4;
  const sponsors = ensureSponsors(world).deals.filter((d) => d.endDay >= world.day).reduce((s, d) => s + d.weekly, 0);
  return gross + sponsors;
}

function weeklyPayroll(world: World) {
  return roster(world).reduce((s, w) => s + (w.contract!.type === 'written' ? w.contract!.amount : w.contract!.amount * 1.5), 0);
}

/** Can we take on this much a week? Payroll stays under 70% of income, or the bank covers half a year. */
function affordable(world: World, weekly: number) {
  const after = weeklyPayroll(world) + weekly;
  return after <= weeklyIncome(world) * 0.7 || me(world).money >= after * 26;
}

/** Remember the roster size the player runs with, so the assistant can keep it there. */
export function noteRosterSize(world: World) {
  const p = me(world);
  p.rosterTarget = Math.max(p.rosterTarget ?? 0, roster(world).length);
}

function renewals(world: World, log: AssistantLog, notify: boolean) {
  const list = roster(world);
  if (!list.length) return;
  const goal = rosterGoal(world);
  const ranked = [...list].sort((a, b) => value(world, a) - value(world, b));
  const bottom = new Set(ranked.slice(0, Math.floor(list.length * 0.2)).map((w) => w.id));
  for (const w of list) {
    const c = w.contract!;
    if (c.endDay - world.day > 21 || w.preContract) continue;
    // Old and not much use, or among the weakest while we have more than we need: let them go.
    const old = ageOf(world, w) >= 42 && value(world, w) < value(world, ranked[Math.floor(ranked.length / 2)]);
    if (old || (bottom.has(w.id) && list.length > goal)) {
      if (!log.letGo.includes(w.name)) log.letGo.push(w.name);
      continue;
    }
    const want = demands(world, w, world.playerPromotionId, c.type);
    if (want.interest < 15) continue;
    const extra = Math.max(0, want.amount - c.amount) * (c.type === 'written' ? 1 : 1.5);
    if (extra > 0 && !affordable(world, extra)) continue;
    const r = negotiate(world, w.id, world.playerPromotionId, { type: c.type, amount: want.amount, weeks: want.weeks });
    if (r.status === 'accepted') {
      log.renewed.push(`${w.name} (${formatMoney(want.amount)}${c.type === 'written' ? '/week' : '/show'})`);
      if (notify) addInbox(world, { category: 'contract', title: `Assistant re-signed ${w.name}`, body: r.message, ref: { type: 'wrestler', id: w.id } });
    }
  }
}

function signings(world: World, log: AssistantLog, notify: boolean) {
  const p = me(world);
  let size = roster(world).length;
  const goal = rosterGoal(world);
  // At most two a week, so the roster refills over time instead of all at once.
  for (let n = 0; n < 2 && size < goal; n++) {
    const pick = Object.values(world.wrestlers)
      .filter((w) => !w.contract && !w.retired && !w.preContract && canWorkFor(p, w) && ageOf(world, w) < 42)
      .filter((w) => !w.talks?.walkedUntil || w.talks.walkedUntil <= world.day)
      .map((w) => ({ w, want: demands(world, w, p.id, p.size === 'local' ? 'per_appearance' : 'written') }))
      .filter((x) => x.want.interest >= 30 && affordable(world, x.want.amount * (x.want.type === 'written' ? 1 : 1.5)))
      .sort((a, b) => value(world, b.w) / Math.sqrt(b.want.amount + 200) - value(world, a.w) / Math.sqrt(a.want.amount + 200))[0];
    if (!pick) return;
    const r = negotiate(world, pick.w.id, p.id, { type: pick.want.type, amount: pick.want.amount, weeks: pick.want.weeks });
    if (r.status !== 'accepted') return;
    size++;
    log.signed.push(`${pick.w.name} (${formatMoney(pick.want.amount)}${pick.want.type === 'written' ? '/week' : '/show'})`);
    if (notify) addInbox(world, { category: 'contract', title: `Assistant signed ${pick.w.name}`, body: r.message, ref: { type: 'wrestler', id: pick.w.id } });
  }
}

const dealLine = (covers: DealKind, net: string, fee: number) =>
  (covers === 'specials' ? `Special events: ${net}, ${formatMoney(fee)} each` : `TV shows: ${net}, ${formatMoney(fee)} an episode`);

function television(world: World, log: AssistantLog, notify: boolean) {
  const p = me(world);
  // Renewal offers sitting in the inbox: take them.
  for (const o of Object.values(world.tvOffers)) {
    if (o.promotionId !== p.id || o.status !== 'pending' || o.expiresDay < world.day) continue;
    acceptTvOffer(world, o.id);
    const line = dealLine(o.covers, world.networks[o.networkId].name, o.feePerEpisode);
    log.tv.push(line);
    if (notify) addInbox(world, { category: 'tv', title: 'Assistant accepted a TV deal', body: line });
  }
  // No deal, or one ending soon and not renewed: shop the company around.
  for (const covers of ['tv', 'specials'] as const) {
    if (!canShop(world, covers)) continue;
    const current = dealOf(world, p.id, covers);
    if (current && current.cancelledDay === undefined && current.endDay - world.day > 28) continue;
    const nets = Object.values(world.networks)
      .filter((n) => canCarry(n, covers) && (world.tvCooldown?.[n.id] ?? -1) <= world.day)
      .map((n) => ({ n, i: networkInterest(world, n, covers) }))
      .filter((x) => x.i.score >= 35)
      .sort((a, b) => b.i.fee - a.i.fee);
    for (const { n } of nets) {
      const { talks } = pitchNetwork(world, n.id, covers);
      if (!talks || talks.status !== 'open') continue;
      // One push for a better fee, then take what's on the table.
      const r = counterTv(world, talks.id, { ...talks.offer, fee: Math.round(talks.offer.fee * 1.12 / 500) * 500 });
      const contract = r.status === 'accepted' ? r.contract : r.status === 'counter' ? acceptTvTerms(world, talks.id) : undefined;
      if (!contract) continue;
      const line = dealLine(covers, n.name, contract.feePerEpisode);
      log.tv.push(line);
      if (notify) addInbox(world, { category: 'tv', title: `Assistant signed a deal with ${n.name}`, body: line });
      break;
    }
  }
}

function sponsors(world: World, log: AssistantLog, notify: boolean) {
  const sp = ensureSponsors(world);
  for (const o of [...sp.offers].sort((a, b) => b.weekly - a.weekly)) {
    if (o.status !== 'pending' || o.expiresDay < world.day) continue;
    if (sp.deals.filter((d) => d.endDay >= world.day).length >= SPONSOR_SLOTS[me(world).size]) return;
    acceptSponsorOffer(world, o.id);
    const line = `${sp.sponsors[o.sponsorId].name}, ${formatMoney(o.weekly)} a week`;
    log.sponsors.push(line);
    if (notify) addInbox(world, { category: 'finance', title: 'Assistant signed a sponsor', body: line });
  }
}

/**
 * The assistant's day. `duties` are the jobs handed over; on holiday it does all of them and
 * reports at the end instead of sending a message for each.
 */
export function assistantDay(world: World, duties: Set<Duty>, log: AssistantLog, notify: boolean) {
  if (!duties.size || world.gameOver) return;
  if (duties.has('contracts')) renewals(world, log, notify);
  const weekly = world.day % 7 === 0;
  if (weekly && duties.has('signings')) signings(world, log, notify);
  if (weekly && duties.has('tv')) television(world, log, notify);
  if (weekly && duties.has('sponsors')) sponsors(world, log, notify);
}

/** The jobs handed to the assistant in Settings. */
export function standingDuties(world: World): Set<Duty> {
  return new Set((world.settings?.assistant ?? []) as Duty[]);
}

export function setDuty(world: World, duty: Duty, on: boolean) {
  world.settings ??= { matchStyle: 'workrate' };
  const set = new Set(world.settings.assistant ?? []);
  if (on) set.add(duty); else set.delete(duty);
  world.settings.assistant = [...set];
  if (on && duty === 'signings') noteRosterSize(world);
}

/** The holiday report's lines. */
export function logText(log: AssistantLog): string {
  const part = (title: string, xs: string[]) => (xs.length ? `\n\n${title}:\n${xs.map((x) => `  ${x}`).join('\n')}` : '');
  return part('Re-signed', log.renewed) + part('Let go when their deals ran out', log.letGo) + part('Signed', log.signed)
    + part('TV deals', log.tv) + part('Sponsors', log.sponsors);
}
