// TV negotiation: the player pitches the company to a network, for its TV shows or its specials, the network says
// whether it's interested, then both sides trade offers. Networks attach
// clauses (family-friendly content, stars on every episode) that pay more
// and must be respected; break them three times and the network walks.
// Streaming services can also buy the rights to specials instead of PPV.

import { eventsOf, lastEpisodes } from './eventindex';
import type { DealKind, Promotion, ScheduledEvent, TvClause, TvContract, TvNetwork, TvTalks, TvTerms, World } from './types';
import { Rng, hashString } from './rng';
import { addInbox } from './inbox';
import { contractForEvent, dealName, dealOf, estimateViewers, fairFee, nextDealOf, roomFor, tvRating, tvShows } from './tv';
import { PPV_PRICE, PPV_PROMOTION_SHARE, PRODUCTION, formatMoney, ppvBuysFor, productionOf, type ProductionLevel } from './economy';
import { formatDate } from './calendar';
import { incidentPost } from './social';
import { adjustConfidence } from './progression';
import { popularityIn } from './ratings/wrestler';
import { HARDCORE_TYPES, participantsOf } from './card';
import { clamp, mean, newId, round1 } from './util';
import { worksFor } from './deals';

export const TV_LENGTHS = [26, 52, 104];
const MIN_INTEREST: Record<TvNetwork['type'], number> = { broadcast: 2.0, cable: 1.0, streaming: 0.3, local: 0.2, ppv: 0 };
const NETWORK_CLAUSES: Record<TvNetwork['type'], TvClause[]> = { broadcast: ['family', 'star_power'], cable: ['star_power'], streaming: [], local: [], ppv: [] };
const PATIENCE: Record<TvNetwork['type'], number> = { broadcast: 3, cable: 4, streaming: 4, local: 5, ppv: 4 };
/** Networks pay well under the audience's ad value. */
const FEE_SHARE = 0.45;
const CLAUSE_BONUS = 0.15;
const COOLDOWN = 60;

export const CLAUSE_TEXT: Record<TvClause, { name: string; rule: string }> = {
  family: { name: 'Family-friendly', rule: 'No no-DQ or cage matches on any show they air.' },
  star_power: { name: 'Star power', rule: 'One of your three most popular wrestlers on every episode.' },
};

const me = (world: World) => world.promotions[world.playerPromotionId];

/** The shows a deal of this kind is about. */
const showsFor = (p: Promotion, covers: DealKind) => (covers === 'specials' ? p.shows.filter((s) => s.kind === 'special') : tvShows(p));

/** Can this network carry this kind of show? Specials only go to streaming services. */
export const canCarry = (net: TvNetwork, covers: DealKind) => roomFor(net, covers) > 0;

/** Weeks into a deal from which the network will sit down again. */
export const TALK_AGAIN = 26;

/** Can the player go back to the network they're with for new terms? After half a year, or to get more shows on the air. */
export function canRenegotiate(world: World, covers: DealKind): boolean {
  const c = dealOf(world, world.playerPromotionId, covers);
  if (!c || c.cancelledDay !== undefined || nextDealOf(world, c.promotionId, covers)) return false;
  if (world.day - c.startDay >= TALK_AGAIN * 7) return true;
  return covers === 'tv' && tvShows(me(world)).length > c.shows && c.shows < roomFor(world.networks[c.networkId], covers);
}

/** Why the player can't look for a (new) deal right now, or ''. */
export function shopProblem(world: World, covers: DealKind): string {
  const p = me(world);
  if (!showsFor(p, covers).length) return covers === 'specials' ? 'You have no special events to sell.' : 'You need a TV show first.';
  if (nextDealOf(world, p.id, covers)) return 'You already signed your next deal.';
  const c = dealOf(world, p.id, covers);
  if (c && c.cancelledDay === undefined && c.endDay - world.day > 56) return 'You already have a deal. You can look for a new one in its last eight weeks, or end it early.';
  return '';
}

export const canShop = (world: World, covers: DealKind) => !shopProblem(world, covers);

/** How good the company's recent shows of a kind have been. */
function recentRating(world: World, covers: DealKind) {
  const p = me(world);
  const past = covers === 'specials'
    ? eventsOf(world, p.id).filter((e) => e.kind === 'special' && e.result).sort((a, b) => b.day - a.day).slice(0, 4)
    : tvShows(p).flatMap((s) => lastEpisodes(world, s.id, 4));
  return past.length ? mean(past.map((e) => e.result!.rating)) : 50;
}

/** What each show is worth when a network takes several: a little less every time. */
export const showDiscount = (covers: DealKind, shows: number) => (covers === 'specials' ? 1 - 0.15 * (shows - 1) : 1 - 0.05 * (shows - 1));

function ppvValue(world: World) {
  const p = me(world);
  return p.size === 'local' ? 0 : ppvBuysFor(p.popularity) * PPV_PRICE * PPV_PROMOTION_SHARE;
}

export interface NetworkInterest {
  score: number;
  label: 'Very interested' | 'Interested' | 'Lukewarm' | 'Not interested' | 'Not taking calls';
  reasons: string[];
  viewers: number;
  rating: number;
  /** Ballpark per episode (or per special) with all the network's clauses. */
  fee: number;
}

/** How keen a network is on airing the player's TV shows or specials. */
export function networkInterest(world: World, net: TvNetwork, covers: DealKind): NetworkInterest {
  const p = me(world);
  const quality = recentRating(world, covers);
  const special = covers === 'specials';
  const viewers = estimateViewers(p, net, quality);
  const rating = tvRating(viewers, net);
  const reasons: string[] = [];
  const cool = world.tvCooldown?.[net.id] ?? -1;
  let score = 0;
  if (cool > world.day) {
    reasons.push(`Not taking your calls until ${formatDate(world.startDate, cool, false)}.`);
  } else if (!canCarry(net, covers)) {
    reasons.push(special ? 'Only streaming services buy specials.' : "Doesn't air this kind of show.");
  } else {
    const min = MIN_INTEREST[net.type];
    const ratio = special ? clamp(ppvValue(world) / 40_000, 0, 3) + 0.5 : rating / min;
    score = 55 * Math.min(ratio, 1.6);
    if (ratio < 0.8) reasons.push(`Your audience would be too small for them (about ${Math.round(viewers / 1000)}K).`);
    else if (ratio >= 1.3) reasons.push('Your numbers would do well for them.');
    score += (quality - 50) * 0.6;
    if (quality >= 60) reasons.push('They like what they have seen of your shows.');
    else if (quality < 45) reasons.push("They aren't impressed by your recent shows.");
    if (net.prestige - p.prestige > 35) { score -= 20; reasons.push(`${p.abbr} is small for a channel like this.`); }
    const need = MIN_PRODUCTION[net.type];
    const shows = showsFor(p, covers);
    if (shows.length && Math.min(...shows.map((x) => productionOf(p, x))) < need) { score -= 25; reasons.push(`They want at least ${PRODUCTION[need].label.toLowerCase()} production.`); }
    if (net.type === 'broadcast' && p.matchStyle === 'hardcore') { score -= 20; reasons.push('Your hardcore style worries their advertisers.'); }
    const rel = world.press?.relation ?? 50;
    score += (rel - 50) * 0.2;
    if (rel >= 65) reasons.push('Good press helps.');
    if (rel < 35) reasons.push('Your bad press worries them.');
    score = clamp(score);
  }
  const label = cool > world.day ? 'Not taking calls' : score >= 70 ? 'Very interested' : score >= 50 ? 'Interested' : score >= 35 ? 'Lukewarm' : 'Not interested';
  const clauses = NETWORK_CLAUSES[net.type];
  const base = special ? Math.max(fairFee(viewers, net) * FEE_SHARE * 2, ppvValue(world) * 1.1) : fairFee(viewers, net) * FEE_SHARE;
  const fee = round500(base * (0.85 + score / 250) * (1 + CLAUSE_BONUS * clauses.length));
  return { score, label, reasons, viewers, rating, fee };
}

/** Production a network expects before it puts a show on air. */
export const MIN_PRODUCTION: Record<TvNetwork['type'], ProductionLevel> = { broadcast: 4, cable: 3, streaming: 2, local: 1, ppv: 2 };

const round500 = (v: number) => Math.max(500, Math.round(v / 500) * 500);
/** Pitch the company to a network, or sit down again with the one it's on. Returns the talks, or why they said no. */
export function pitchNetwork(world: World, networkId: string, covers: DealKind): { talks?: TvTalks; message: string } {
  const net = world.networks[networkId];
  if (!net) return { message: 'Unknown network.' };
  const again = canRenegotiate(world, covers) && dealOf(world, world.playerPromotionId, covers)!.networkId === networkId;
  const why = shopProblem(world, covers);
  if (why && !again) return { message: why };
  world.tvTalks ??= {};
  const key = `${networkId}:${covers}`;
  const open = world.tvTalks[key];
  if (open?.status === 'open') return { talks: open, message: 'Talks are already open.' };
  const i = networkInterest(world, net, covers);
  if (i.label === 'Not taking calls') return { message: i.reasons[0] };
  if (i.score < 35) {
    (world.tvCooldown ??= {})[net.id] = world.day + 30;
    return { message: `${net.name} passed. ${i.reasons.find((r) => !r.startsWith('Good')) ?? ''} Try again in a month.` };
  }
  const rng = new Rng(hashString(`${world.seed}:tvpitch:${key}:${world.day}`));
  const maxFee = round500(i.fee * (0.95 + rng.next() * 0.15));
  const baseTarget = covers === 'specials' ? 0 : Math.round(i.rating * 0.9 * 100) / 100;
  const shows = covers === 'specials' ? 1 : Math.min(roomFor(net, covers), showsFor(me(world), covers).length);
  const talks: TvTalks = {
    id: key, networkId, covers, maxFee, baseTarget, rounds: 0, patience: PATIENCE[net.type], status: 'open',
    offer: { fee: round500(maxFee * showDiscount(covers, shows) * (0.72 + i.score / 500)), shows, weeks: 52, target: baseTarget, clauses: [...NETWORK_CLAUSES[net.type]] },
  };
  world.tvTalks[key] = talks;
  return { talks, message: `${net.name} is ${i.label.toLowerCase()}. Here is their opening offer.` };
}

/** The most the network would pay for these terms. */
export function networkCeiling(world: World, t: TvTalks, ask: Pick<TvTerms, 'clauses' | 'target' | 'shows'>) {
  const wanted = NETWORK_CLAUSES[world.networks[t.networkId].type];
  const dropped = wanted.filter((c) => !ask.clauses.includes(c)).length;
  const softer = t.baseTarget > 0 && ask.target < t.baseTarget * 0.95 ? 0.88 : 1;
  return round500((t.maxFee / (1 + CLAUSE_BONUS * dropped * 1.3)) * softer * showDiscount(t.covers, ask.shows));
}

export type TvNegotiationResult =
  | { status: 'accepted'; message: string; contract: TvContract }
  | { status: 'counter'; message: string; counter: TvTerms }
  | { status: 'walked'; message: string };

/** Make a counter-offer. */
export function counterTv(world: World, talksId: string, ask: TvTerms): TvNegotiationResult {
  const t = world.tvTalks?.[talksId];
  const net = world.networks[t?.networkId ?? ''];
  if (!t || t.status !== 'open' || !net) return { status: 'walked', message: 'These talks are over.' };
  t.rounds++;
  ask = { ...ask, shows: Math.max(1, Math.min(roomFor(net, t.covers), Math.round(ask.shows))) };
  const ceiling = networkCeiling(world, t, ask);
  const target = Math.max(ask.target, t.baseTarget * 0.8);
  if (ask.fee <= ceiling * 1.02) return { status: 'accepted', message: `${net.name}: "We have a deal."`, contract: sign(world, t, { ...ask, target }) };
  if (ask.fee > ceiling * 1.4) t.patience -= 2; else t.patience -= 1;
  if (t.patience <= 0 || t.rounds >= 5) return walk(world, t, `${net.name}: "We're too far apart. Let's talk another time."`);
  // More shows, a little less for each: their last offer in the same terms.
  const before = t.offer.fee * showDiscount(t.covers, ask.shows) / showDiscount(t.covers, t.offer.shows);
  const fee = round500(Math.min(ceiling, before + (ceiling - before) * (0.5 + 0.15 * t.rounds)));
  const stuck = fee <= before;
  t.offer = { ...ask, fee, target: Math.max(target, t.offer.clauses.length > ask.clauses.length ? t.baseTarget : target) };
  const lines = stuck
    ? [`"${formatMoney(fee)} is as high as we go."`, `"We're at our limit: ${formatMoney(fee)}."`]
    : ask.fee > ceiling * 1.4
    ? [`"That's not a serious number. We can do ${formatMoney(fee)}."`, `"Come on. ${formatMoney(fee)} is our offer."`]
    : [`"We can move a little: ${formatMoney(fee)}."`, `"Meet us at ${formatMoney(fee)} and we're close."`];
  return { status: 'counter', message: `${net.name}: ${new Rng(hashString(`${t.id}:${t.rounds}`)).pick(lines)}`, counter: t.offer };
}

/** Take the offer on the table. */
export function acceptTvTerms(world: World, talksId: string): TvContract | undefined {
  const t = world.tvTalks?.[talksId];
  if (!t || t.status !== 'open') return;
  return sign(world, t, t.offer);
}

export function walkAwayTv(world: World, talksId: string) {
  const t = world.tvTalks?.[talksId];
  if (t?.status === 'open') { t.status = 'walked'; (world.tvCooldown ??= {})[t.networkId] = world.day + 21; }
}

function walk(world: World, t: TvTalks, message: string): TvNegotiationResult {
  t.status = 'walked';
  (world.tvCooldown ??= {})[t.networkId] = world.day + COOLDOWN;
  return { status: 'walked', message };
}

function sign(world: World, t: TvTalks, terms: TvTerms): TvContract {
  const p = me(world);
  const net = world.networks[t.networkId];
  const current = dealOf(world, p.id, t.covers);
  // Cancelled, or new terms halfway through with the same network: the new deal takes over tomorrow.
  if (current && (current.cancelledDay !== undefined || (current.networkId === net.id && current.endDay - world.day > 56))) current.endDay = Math.min(current.endDay, world.day);
  // Otherwise it starts when the current one ends.
  const start = current ? current.endDay + 1 : world.day + 1;
  const c: TvContract = {
    id: newId(world, 'tv'), promotionId: p.id, networkId: net.id, covers: t.covers, shows: terms.shows,
    feePerEpisode: terms.fee, startDay: start, endDay: start + terms.weeks * 7 - 1, targetRating: terms.target,
    history: current?.networkId === net.id ? current.history.slice(-8) : [], clauses: [...terms.clauses], strikes: 0,
  };
  world.tvContracts[c.id] = c;
  t.status = 'signed';
  for (const o of Object.values(world.tvOffers)) if (o.promotionId === p.id && o.covers === t.covers && o.status === 'pending') o.status = 'declined';
  const special = t.covers === 'specials';
  addInbox(world, {
    category: 'tv', title: `${p.abbr} signs a ${dealName(t.covers)} with ${net.name}`,
    body: `${formatMoney(terms.fee)} per ${special ? 'special' : 'episode'} for ${terms.weeks} weeks, starting ${formatDate(world.startDate, start, false)}. ${roomText(t.covers, terms.shows)}${terms.target ? ` Target rating ${terms.target.toFixed(2)}.` : ''}${terms.clauses.length ? `\nClauses: ${terms.clauses.map((k) => `${CLAUSE_TEXT[k].name} (${CLAUSE_TEXT[k].rule})`).join('; ')}` : ''}`,
  });
  incidentPost(world, `tvsign:${c.id}`, p.id, 'insider', [`{promo} has signed a ${dealName(t.covers)} with ${net.name}.`, `Confirmed: {promo} is heading to ${net.name}.`], 'positive', {});
  incidentPost(world, `tvsign:${c.id}`, p.id, 'fan', [`{promo} on ${net.name}?! They're moving up.`, `Finally I can watch {promo} on ${net.name}.`], 'hype', {});
  if (world.press) world.press.relation = round1(clamp(world.press.relation + 2));
  p.popularity[p.homeRegion] = round1(clamp(p.popularity[p.homeRegion] + (net.type === 'broadcast' ? 1 : 0.4)));
  return c;
}

/** How much of the company a deal takes, in words. */
export const roomText = (covers: DealKind, shows: number) => (covers === 'specials'
  ? (shows === 1 ? 'It covers one special event a month.' : `It covers ${shows} special events a month.`)
  : shows === 1 ? 'It covers one TV show a week.' : `It covers ${shows} TV shows a week.`);

// ------------------------------------------------------------------ living with a deal

function cancel(world: World, c: TvContract, why: string) {
  if (c.cancelledDay !== undefined) return;
  const p = world.promotions[c.promotionId];
  const net = world.networks[c.networkId];
  const deal = dealName(c.covers);
  c.cancelledDay = world.day;
  c.endDay = Math.min(c.endDay, world.day + 28);
  addInbox(world, { category: 'tv', title: `${net.name} is cancelling your ${deal}`, body: `${why} Your last night on ${net.name} is before ${formatDate(world.startDate, c.endDay, false)}. Find another network, or you're off the air.` });
  incidentPost(world, `tvcancel:${c.id}`, p.id, 'insider', [`${net.name} has cancelled its ${deal} with {promo}.`, `Hearing ${net.name} pulled the plug on {promo}.`], 'negative', {});
  incidentPost(world, `tvcancel:${c.id}`, p.id, 'fan', [`They cancelled {promo}?? Where am I supposed to watch now?`, `${net.name} dropping {promo} is a disaster.`], 'negative', {});
  adjustConfidence(world, -4, `${net.name} cancelled your ${deal}`);
}

/** Days a network won't take your calls after you walk out on a deal. */
export const LEFT_COOLDOWN = 120;
/** A deal the network has already cancelled costs nothing to leave. */
const PENALTY_SHARE = 0.25;
const PENALTY_MAX = 8;

/** What ending a deal early costs: a quarter of the payments left, from one to eight of them for each show. */
export function leaveTvCost(world: World, c: TvContract): number {
  if (c.cancelledDay !== undefined) return 0;
  const weeks = Math.max(0, c.endDay - Math.max(world.day, c.startDay) + 1) / 7;
  const payments = weeks * c.shows * (c.covers === 'specials' ? 12 / 52 : 1);
  return round500(c.feePerEpisode * Math.min(PENALTY_MAX * c.shows, Math.max(1, payments * PENALTY_SHARE)));
}

/** The player ends a deal, or backs out of one that hasn't started. It takes effect at once. */
export function leaveTvDeal(world: World, contractId: string) {
  const c = world.tvContracts[contractId];
  if (!c || c.promotionId !== world.playerPromotionId || c.endDay < world.day) return;
  const p = me(world);
  const net = world.networks[c.networkId];
  const cost = leaveTvCost(world, c);
  const started = c.startDay <= world.day;
  p.money -= cost;
  if (started) { c.endDay = world.day - 1; c.leftDay = world.day; } else delete world.tvContracts[c.id];
  // Whatever else they had on the table goes with it.
  for (const o of Object.values(world.tvOffers)) if (o.promotionId === p.id && o.covers === c.covers && o.networkId === net.id && o.status === 'pending') o.status = 'declined';
  const talks = world.tvTalks?.[`${net.id}:${c.covers}`];
  if (talks?.status === 'open') talks.status = 'walked';
  addInbox(world, {
    category: 'tv', title: `You ended your ${dealName(c.covers)} with ${net.name}`,
    body: [
      cost ? `You paid ${formatMoney(cost)} to get out.` : 'It cost you nothing.',
      !started || dealOf(world, p.id, c.covers) ? '' : c.covers === 'specials' ? 'Your special events are sold on PPV again until you sign a new deal.' : 'Your TV shows play to live crowds only, without TV money, until you sign a new deal.',
    ].filter(Boolean).join(' '),
  });
  // They were leaving anyway: no hard feelings.
  if (c.cancelledDay !== undefined) return;
  (world.tvCooldown ??= {})[net.id] = Math.max(world.tvCooldown?.[net.id] ?? 0, world.day + LEFT_COOLDOWN);
  incidentPost(world, `tvleft:${c.id}`, p.id, 'insider', [`{promo} has walked out on its deal with ${net.name}.`, `Hearing {promo} paid to get out of its deal with ${net.name}.`], 'neutral', {});
  if (world.press) world.press.relation = round1(clamp(world.press.relation - 2));
  adjustConfidence(world, -3, `You walked out on ${net.name}`);
}

/** Weeks a network waits with nothing to put on before it gives up on a deal. */
const EMPTY_WEEKS = { tv: 5, specials: 17 };

/** Daily: a network with a deal and nothing of ours to show cancels it. */
export function dailyTvDeals(world: World) {
  for (const covers of ['tv', 'specials'] as DealKind[]) {
    const c = dealOf(world, world.playerPromotionId, covers);
    if (!c || c.cancelledDay !== undefined || showsFor(me(world), covers).length) continue;
    const last = Math.max(c.startDay, ...c.history.map((h) => h.day));
    if (world.day - last >= EMPTY_WEEKS[covers] * 7) cancel(world, c, `You have given them nothing to air for ${EMPTY_WEEKS[covers]} weeks.`);
  }
}

/** After one of the player's televised shows: check clauses and ratings. */
export function afterTvShow(world: World, ev: ScheduledEvent) {
  if (ev.promotionId !== world.playerPromotionId || !ev.card) return;
  const c = contractForEvent(world, ev);
  if (!c || c.cancelledDay !== undefined) return;
  const net = world.networks[c.networkId];
  const p = me(world);
  const broken: string[] = [];
  for (const k of c.clauses ?? []) {
    if (k === 'family' && ev.card.some((s) => s.kind === 'match' && HARDCORE_TYPES.includes(s.matchType))) broken.push('there was a weapons or cage match on a family-friendly channel');
    if (k === 'star_power') {
      const top = Object.values(world.wrestlers).filter((w) => worksFor(w, p.id) && !w.retired && (w.injuredUntil ?? -1) <= ev.day)
        .sort((a, b) => popularityIn(b, p.homeRegion) - popularityIn(a, p.homeRegion)).slice(0, 3).map((w) => w.id);
      const on = new Set(ev.card.flatMap(participantsOf));
      if (top.length && !top.some((id) => on.has(id))) broken.push('none of your top three stars appeared');
    }
  }
  if (broken.length) {
    c.strikes = (c.strikes ?? 0) + 1;
    if (c.strikes >= 3) cancel(world, c, `They warned you three times about the clauses in your deal (${broken.join('; ')}).`);
    else addInbox(world, { category: 'tv', title: `${net.name} is unhappy (warning ${c.strikes} of 3)`, body: `On ${ev.name}, ${broken.join(' and ')}. That breaks your deal. Three warnings and they cancel.` });
  }
  // Ratings collapse: cancel mid-deal.
  const since = c.history.filter((h) => h.day >= c.startDay);
  if (c.targetRating > 0 && since.length >= 8 && mean(since.slice(-8).map((h) => h.rating)) < c.targetRating * 0.55)
    cancel(world, c, `Ratings have averaged ${mean(since.slice(-8).map((h) => h.rating)).toFixed(2)} against a target of ${c.targetRating.toFixed(2)}.`);
}

export const perWhat = (covers: DealKind) => (covers === 'specials' ? 'special' : 'episode');
