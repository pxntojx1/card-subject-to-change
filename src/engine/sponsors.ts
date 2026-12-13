// Sponsors: companies that pay every week to have their name on the shows.
// Some come to the player with an offer (it lands in the inbox), the rest the
// player can pitch to. Every offer can be negotiated: ask for more and the
// sponsor either agrees, meets you halfway or walks away.

import type { MatchType, Promotion, PromotionSize, World } from './types';
import { Rng, hashString } from './rng';
import { addInbox } from './inbox';
import { formatMoney } from './economy';
import { clamp, mean, newId } from './util';

export type SponsorIndustry = 'drinks' | 'energy' | 'auto' | 'gym' | 'gaming' | 'food' | 'betting' | 'apparel' | 'tech' | 'local';

export interface Sponsor {
  id: string;
  name: string;
  industry: SponsorIndustry;
  /** The smallest promotion they will put their name on. */
  tier: PromotionSize;
  /** Family brand: pulls out if the company books hardcore matches. */
  family?: boolean;
}

export interface SponsorDeal {
  id: string;
  sponsorId: string;
  weekly: number;
  startDay: number;
  endDay: number;
}

export interface SponsorOffer {
  id: string;
  sponsorId: string;
  weekly: number;
  weeks: number;
  expiresDay: number;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'walked';
  /** The most they will pay a week. Never shown. */
  ceiling: number;
  /** Counter-offers so far. */
  rounds: number;
  /** The player went to them, rather than the other way round. */
  pitched?: boolean;
}

export interface Sponsorship {
  sponsors: Record<string, Sponsor>;
  deals: SponsorDeal[];
  offers: SponsorOffer[];
  /** Last day the player pitched each sponsor. */
  pitched: Record<string, number>;
  /** Weekly payments, newest last (capped). */
  paid: { day: number; amount: number }[];
}

export const INDUSTRY_LABEL: Record<SponsorIndustry, string> = {
  drinks: 'Drinks', energy: 'Energy drinks', auto: 'Cars and parts', gym: 'Gyms and supplements', gaming: 'Video games',
  food: 'Fast food', betting: 'Sports betting', apparel: 'Clothing', tech: 'Tech', local: 'Local business',
};

const NAMES: Record<SponsorIndustry, string[]> = {
  drinks: ['Coldwater Cola', 'Red Canyon Root Beer', 'Bluepeak Seltzer', 'Harbor Light Lager'],
  energy: ['Voltline Energy', 'Rampage Energy Shot', 'Nitro Fuel'],
  auto: ['Northgate Auto Parts', 'Ironside Trucks', 'Rally Tire Co.', 'Steelhorse Motors'],
  gym: ['Titan Gym', 'Forge Protein', 'Bulkhouse Supplements'],
  gaming: ['Pixelstorm Games', 'Arcade Nation', 'Headlock Interactive'],
  food: ['Big Slam Burgers', 'Taco Tornado', 'Mama Rosa Pizza', 'Cluck Shack'],
  betting: ['Ringside Bets', 'Long Odds Sportsbook'],
  apparel: ['Knockout Apparel', 'Turnbuckle Threads', 'Stride Sneakers'],
  tech: ['Clearwave Mobile', 'Nimbus Streaming', 'Quickbyte Internet'],
  local: ["Sal's Hardware", 'Main Street Diner', 'Lucky Seven Laundromat', 'Corner Garage'],
};
const FAMILY = new Set<SponsorIndustry>(['food', 'tech', 'drinks']);

const SIZE_RANK: Record<PromotionSize, number> = { local: 0, regional: 1, national: 2, global: 3 };
/** Typical weekly fee by the sponsor's tier. */
const BASE: Record<PromotionSize, number> = { local: 400, regional: 1_800, national: 8_000, global: 30_000 };
export const SPONSOR_SLOTS: Record<PromotionSize, number> = { local: 2, regional: 3, national: 4, global: 5 };
export const PITCH_COOLDOWN = 56;
const VIOLENT = new Set<MatchType>(['no_dq', 'street_fight', 'tables', 'last_man_standing', 'falls_count_anywhere', 'i_quit', 'tlc']);

const me = (world: World): Promotion => world.promotions[world.playerPromotionId];

export function ensureSponsors(world: World): Sponsorship {
  if (world.sponsorship) return world.sponsorship;
  const rng = new Rng(hashString(`${world.seed}:sponsors`));
  const sponsors: Record<string, Sponsor> = {};
  const tiers: PromotionSize[] = ['local', 'regional', 'national', 'global'];
  for (const [industry, names] of Object.entries(NAMES) as [SponsorIndustry, string[]][]) {
    for (const name of names) {
      const tier = industry === 'local' ? 'local' : tiers[Math.min(3, Math.floor(rng.next() * 4))];
      const id = `sp_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      sponsors[id] = { id, name, industry, tier, ...(FAMILY.has(industry) && rng.chance(0.6) ? { family: true } : {}) };
    }
  }
  world.sponsorship = { sponsors, deals: [], offers: [], pitched: {}, paid: [] };
  return world.sponsorship;
}

export const activeDeals = (world: World) => ensureSponsors(world).deals.filter((d) => d.endDay > world.day);
export const pendingOffers = (world: World) => ensureSponsors(world).offers.filter((o) => o.status === 'pending' && o.expiresDay > world.day);
export const sponsorWeekly = (world: World) => activeDeals(world).reduce((s, d) => s + d.weekly, 0);
export const freeSlots = (world: World) => SPONSOR_SLOTS[me(world).size] - activeDeals(world).length;

/** How keen a sponsor is on the player's company, 0-100, and why not if they won't talk. */
export function sponsorInterest(world: World, s: Sponsor): { value: number; label: string; blocked?: string } {
  const p = me(world);
  const gap = SIZE_RANK[p.size] - SIZE_RANK[s.tier];
  if (gap < -1) return { value: 0, label: 'Out of reach', blocked: `They only work with ${s.tier} promotions or bigger.` };
  const shows = Object.values(world.events).filter((e) => e.promotionId === p.id && e.result && e.day >= world.day - 56);
  const quality = shows.length ? mean(shows.map((e) => e.result!.rating)) : 45;
  let v = p.popularity[p.homeRegion] * 0.6 + p.prestige * 0.3 + (quality - 45) * 0.6 + gap * 12 + 20;
  if (s.family && hardcoreShare(world) > 0.15) v -= 25;
  v = Math.round(clamp(v, 0, 100));
  return { value: v, label: v >= 70 ? 'Very keen' : v >= 50 ? 'Interested' : v >= 30 ? 'Lukewarm' : 'Not interested' };
}

/** Share of our recent matches that were hardcore. */
function hardcoreShare(world: World) {
  const segs = Object.values(world.events)
    .filter((e) => e.promotionId === world.playerPromotionId && e.result && e.day >= world.day - 56)
    .flatMap((e) => e.card ?? []).filter((s) => s.kind === 'match');
  return segs.length ? segs.filter((s) => s.kind === 'match' && VIOLENT.has(s.matchType)).length / segs.length : 0;
}

/** What a sponsor would open with per week, for the player's company now. */
export function sponsorValue(world: World, s: Sponsor): number {
  const p = me(world);
  const tierFee = BASE[SIZE_RANK[s.tier] > SIZE_RANK[p.size] ? p.size : s.tier];
  const i = sponsorInterest(world, s).value;
  return Math.round((tierFee * (0.6 + i / 100) * (0.85 + (hashString(s.id) % 30) / 100)) / 50) * 50;
}

function makeOffer(world: World, s: Sponsor, pitched: boolean): SponsorOffer {
  const sp = ensureSponsors(world);
  const weekly = sponsorValue(world, s);
  const i = sponsorInterest(world, s).value;
  const weeks = [26, 39, 52][hashString(`${s.id}:${world.day}`) % 3];
  const o: SponsorOffer = {
    id: newId(world, 'so'), sponsorId: s.id, weekly, weeks, expiresDay: world.day + 21, status: 'pending',
    ceiling: Math.round(weekly * (1.08 + i / 300)), rounds: 0, ...(pitched ? { pitched: true } : {}),
  };
  sp.offers.push(o);
  if (sp.offers.length > 30) sp.offers.splice(0, sp.offers.length - 30);
  return o;
}

/** Why the player can't pitch this sponsor now, or ''. */
export function pitchProblem(world: World, s: Sponsor): string {
  const sp = ensureSponsors(world);
  if (activeDeals(world).some((d) => d.sponsorId === s.id)) return 'Already a sponsor.';
  if (pendingOffers(world).some((o) => o.sponsorId === s.id)) return 'There is an offer on the table.';
  if (freeSlots(world) <= 0) return `You have room for ${SPONSOR_SLOTS[me(world).size]} sponsors at your size.`;
  const last = sp.pitched[s.id];
  if (last !== undefined && world.day - last < PITCH_COOLDOWN) return `They said no recently. Try again in ${PITCH_COOLDOWN - (world.day - last)} days.`;
  const i = sponsorInterest(world, s);
  if (i.blocked) return i.blocked;
  return '';
}

/** Go to a sponsor with a pitch. They answer straight away: an offer, or a no. */
export function pitchSponsor(world: World, sponsorId: string): { offer?: SponsorOffer; text: string } {
  const sp = ensureSponsors(world);
  const s = sp.sponsors[sponsorId];
  const why = pitchProblem(world, s);
  if (why) return { text: why };
  sp.pitched[s.id] = world.day;
  const i = sponsorInterest(world, s).value;
  const roll = hashString(`${world.seed}:pitch:${s.id}:${world.day}`) % 100;
  if (roll >= i + 15) return { text: `${s.name} passed. They don't see the fit right now.` };
  const offer = makeOffer(world, s, true);
  return { offer, text: `${s.name} offered ${formatMoney(offer.weekly)} a week for ${offer.weeks} weeks.` };
}

export function acceptSponsorOffer(world: World, offerId: string): string {
  const sp = ensureSponsors(world);
  const o = sp.offers.find((x) => x.id === offerId);
  if (!o || o.status !== 'pending') return 'That offer is gone.';
  if (freeSlots(world) <= 0) return `No room: you can have ${SPONSOR_SLOTS[me(world).size]} sponsors at your size.`;
  o.status = 'accepted';
  sp.deals.push({ id: newId(world, 'sd'), sponsorId: o.sponsorId, weekly: o.weekly, startDay: world.day, endDay: world.day + o.weeks * 7 });
  const s = sp.sponsors[o.sponsorId];
  addInbox(world, { category: 'finance', title: `${s.name} is a sponsor`, body: `${formatMoney(o.weekly)} a week for ${o.weeks} weeks, paid every Saturday.${s.family ? ' They are a family brand: hardcore matches will make them walk.' : ''}` });
  return `Deal signed with ${s.name}: ${formatMoney(o.weekly)} a week for ${o.weeks} weeks.`;
}

export function declineSponsorOffer(world: World, offerId: string) {
  const o = ensureSponsors(world).offers.find((x) => x.id === offerId);
  if (o && o.status === 'pending') o.status = 'declined';
}

/**
 * Ask for more money. Within what they're willing to pay, they agree; a bit above,
 * they meet you halfway; too greedy, or after three rounds, they walk.
 */
export function counterSponsor(world: World, offerId: string, ask: number): { result: 'accepted' | 'counter' | 'walked'; text: string } {
  const sp = ensureSponsors(world);
  const o = sp.offers.find((x) => x.id === offerId);
  if (!o || o.status !== 'pending') return { result: 'walked', text: 'That offer is gone.' };
  const s = sp.sponsors[o.sponsorId];
  if (ask <= o.weekly) { o.weekly = Math.round(ask); return { result: 'accepted', text: acceptSponsorOffer(world, o.id) }; }
  if (ask <= o.ceiling) {
    o.weekly = Math.round(ask);
    return { result: 'accepted', text: acceptSponsorOffer(world, o.id) };
  }
  o.rounds++;
  if (ask > o.ceiling * 1.35 || o.rounds >= 3) {
    o.status = 'walked';
    sp.pitched[s.id] = world.day;
    return { result: 'walked', text: `${s.name} walked away from the table.` };
  }
  o.weekly = Math.round(((o.weekly + o.ceiling) / 2) / 50) * 50;
  o.ceiling = Math.round(o.ceiling * 0.98);
  return { result: 'counter', text: `${s.name} can't do ${formatMoney(ask)}. They come back with ${formatMoney(o.weekly)} a week.${o.rounds === 2 ? ' They say this is their last word.' : ''}` };
}

/** Saturday: sponsors pay, deals end, offers expire, and now and then a sponsor comes calling. */
export function weeklySponsors(world: World) {
  const sp = ensureSponsors(world);
  const p = me(world);
  const deals = activeDeals(world);
  const pay = deals.reduce((s, d) => s + d.weekly, 0);
  if (pay > 0) {
    p.money += pay;
    sp.paid.push({ day: world.day, amount: pay });
    if (sp.paid.length > 60) sp.paid.shift();
  }
  // Family brands leave a company that keeps booking hardcore matches.
  if (hardcoreShare(world) > 0.25) {
    for (const d of deals) {
      const s = sp.sponsors[d.sponsorId];
      if (!s.family) continue;
      d.endDay = world.day;
      addInbox(world, { category: 'finance', title: `${s.name} pulled out`, body: `${s.name} is a family brand and won't be seen next to that much hardcore wrestling. The deal is over.` });
    }
  }
  for (const d of sp.deals) {
    if (d.endDay > world.day && d.endDay <= world.day + 7)
      addInbox(world, { category: 'finance', title: `${sp.sponsors[d.sponsorId].name} deal ends this week`, body: 'Go to Company, Finances to find a new sponsor or pitch them again once it ends.' });
  }
  for (const o of sp.offers) if (o.status === 'pending' && o.expiresDay <= world.day) o.status = 'expired';
  // A sponsor comes calling.
  const rng = new Rng(hashString(`${world.seed}:sponsorcall:${world.day}`));
  if (freeSlots(world) > 0 && rng.chance(0.18)) {
    const open = Object.values(sp.sponsors).filter((s) => !pitchProblem(world, s) && sponsorInterest(world, s).value >= 40);
    if (open.length) {
      const s = rng.pick(open);
      const o = makeOffer(world, s, false);
      addInbox(world, {
        category: 'finance', title: `${s.name} wants to sponsor you`,
        body: `${s.name} (${INDUSTRY_LABEL[s.industry].toLowerCase()}) offers ${formatMoney(o.weekly)} a week for ${o.weeks} weeks. The offer stands for three weeks.${s.family ? ' They are a family brand.' : ''}\n\nAccept it here, or negotiate from Company, Finances.`,
        actions: [{ id: 'accept', label: 'Accept' }, { id: 'decline', label: 'Decline' }],
        topic: `sponsor:${o.id}`,
      });
    }
  }
}

export function answerSponsorMessage(world: World, topic: string, actionId: string): string {
  const id = topic.slice('sponsor:'.length);
  const o = ensureSponsors(world).offers.find((x) => x.id === id);
  if (!o || o.status !== 'pending') return 'That offer is no longer on the table.';
  if (actionId === 'accept') return acceptSponsorOffer(world, id);
  declineSponsorOffer(world, id);
  return 'You turned them down.';
}

/** Sponsor money paid in the last `days`. */
export function sponsorIncome(world: World, days: number) {
  return (world.sponsorship?.paid ?? []).filter((x) => x.day > world.day - days).reduce((s, x) => s + x.amount, 0);
}
