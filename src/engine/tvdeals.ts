// TV negotiation: the player pitches a show to a network, the network says
// whether it's interested, then both sides trade offers. Networks attach
// clauses (family-friendly content, stars on every episode) that pay more
// and must be respected; break them three times and the network walks.
// Streaming services can also buy the rights to specials instead of PPV.

import { lastEpisodes } from './eventindex';
import type { ScheduledEvent, ShowTemplate, TvClause, TvContract, TvNetwork, TvTalks, TvTerms, World } from './types';
import { Rng, hashString } from './rng';
import { addInbox } from './inbox';
import { contractForTemplate, estimateViewers, fairFee, tvRating } from './tv';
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
  family: { name: 'Family-friendly', rule: 'No no-DQ or cage matches on this show.' },
  star_power: { name: 'Star power', rule: 'One of your three most popular wrestlers on every episode.' },
};

const me = (world: World) => world.promotions[world.playerPromotionId];

export function templateOf(world: World, templateId: string): ShowTemplate | undefined {
  return me(world).shows.find((s) => s.id === templateId);
}

/** Can this network carry this show? Specials only go to streaming services. */
export function canCarry(net: TvNetwork, show: ShowTemplate) {
  if (show.frequency === 'once') return false;
  if (show.kind === 'special') return net.type === 'streaming';
  return show.kind === 'weekly_tv' && net.type !== 'ppv';
}

/** Can the player look for a (new) deal for this show right now? */
export function canShop(world: World, templateId: string) {
  const c = contractForTemplate(world, templateId);
  if (!c) return true;
  const renewed = Object.values(world.tvContracts).some((o) => o.showTemplateId === templateId && o.startDay > c.endDay);
  return !renewed && (c.endDay - world.day <= 56 || c.cancelledDay !== undefined);
}

function recentRating(world: World, templateId: string) {
  const past = lastEpisodes(world, templateId, 4);
  return past.length ? mean(past.map((e) => e.result!.rating)) : 50;
}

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

/** How keen a network is on airing one of the player's shows. */
export function networkInterest(world: World, net: TvNetwork, show: ShowTemplate): NetworkInterest {
  const p = me(world);
  const quality = recentRating(world, show.id);
  const viewers = estimateViewers(p, net, quality);
  const rating = tvRating(viewers, net);
  const reasons: string[] = [];
  const cool = world.tvCooldown?.[net.id] ?? -1;
  let score = 0;
  if (cool > world.day) {
    reasons.push(`Not taking your calls until ${formatDate(world.startDate, cool, false)}.`);
  } else if (!canCarry(net, show)) {
    reasons.push(show.kind === 'special' ? 'Only streaming services buy specials.' : "Doesn't air this kind of show.");
  } else {
    const min = MIN_INTEREST[net.type];
    const ratio = show.kind === 'special' ? clamp(ppvValue(world) / 40_000, 0, 3) + 0.5 : rating / min;
    score = 55 * Math.min(ratio, 1.6);
    if (ratio < 0.8) reasons.push(`Your audience would be too small for them (about ${Math.round(viewers / 1000)}K).`);
    else if (ratio >= 1.3) reasons.push('Your numbers would do well for them.');
    score += (quality - 50) * 0.6;
    if (quality >= 60) reasons.push('They like what they have seen of the show.');
    else if (quality < 45) reasons.push("They aren't impressed by the show's recent quality.");
    if (net.prestige - p.prestige > 35) { score -= 20; reasons.push(`${p.abbr} is small for a channel like this.`); }
    const need = MIN_PRODUCTION[net.type];
    if (productionOf(p, show) < need) { score -= 25; reasons.push(`They want at least ${PRODUCTION[need].label.toLowerCase()} production.`); }
    if (net.type === 'broadcast' && p.matchStyle === 'hardcore') { score -= 20; reasons.push('Your hardcore style worries their advertisers.'); }
    const rel = world.press?.relation ?? 50;
    score += (rel - 50) * 0.2;
    if (rel >= 65) reasons.push('Good press helps.');
    if (rel < 35) reasons.push('Your bad press worries them.');
    score = clamp(score);
  }
  const label = cool > world.day ? 'Not taking calls' : score >= 70 ? 'Very interested' : score >= 50 ? 'Interested' : score >= 35 ? 'Lukewarm' : 'Not interested';
  const clauses = NETWORK_CLAUSES[net.type];
  const base = show.kind === 'special' ? Math.max(fairFee(viewers, net) * FEE_SHARE * 2, ppvValue(world) * 1.1) : fairFee(viewers, net) * FEE_SHARE;
  const fee = round500(base * (0.85 + score / 250) * (1 + CLAUSE_BONUS * clauses.length));
  return { score, label, reasons, viewers, rating, fee };
}

/** Production a network expects before it puts a show on air. */
export const MIN_PRODUCTION: Record<TvNetwork['type'], ProductionLevel> = { broadcast: 4, cable: 3, streaming: 2, local: 1, ppv: 2 };

const round500 = (v: number) => Math.max(500, Math.round(v / 500) * 500);
const talksKey = (netId: string, templateId: string) => `${netId}:${templateId}`;

/** Pitch a show to a network. Returns the talks, or why they said no. */
export function pitchShow(world: World, networkId: string, templateId: string): { talks?: TvTalks; message: string } {
  const net = world.networks[networkId];
  const show = templateOf(world, templateId);
  if (!net || !show) return { message: 'Unknown show or network.' };
  if (!canShop(world, templateId)) return { message: `${show.name} is already on TV. You can look for a new deal in the last eight weeks of the current one.` };
  world.tvTalks ??= {};
  const key = talksKey(networkId, templateId);
  const open = world.tvTalks[key];
  if (open?.status === 'open') return { talks: open, message: 'Talks are already open.' };
  const i = networkInterest(world, net, show);
  if (i.label === 'Not taking calls') return { message: i.reasons[0] };
  if (i.score < 35) {
    (world.tvCooldown ??= {})[net.id] = world.day + 30;
    return { message: `${net.name} passed. ${i.reasons.find((r) => !r.startsWith('Good')) ?? ''} Try again in a month.` };
  }
  const rng = new Rng(hashString(`${world.seed}:tvpitch:${key}:${world.day}`));
  const maxFee = round500(i.fee * (0.95 + rng.next() * 0.15));
  const baseTarget = show.kind === 'special' ? 0 : Math.round(i.rating * 0.9 * 100) / 100;
  const talks: TvTalks = {
    id: key, networkId, templateId, maxFee, baseTarget, rounds: 0, patience: PATIENCE[net.type], status: 'open',
    offer: { fee: round500(maxFee * (0.72 + i.score / 500)), weeks: 52, target: baseTarget, clauses: [...NETWORK_CLAUSES[net.type]] },
  };
  world.tvTalks[key] = talks;
  return { talks, message: `${net.name} is ${i.label.toLowerCase()}. Here is their opening offer.` };
}

/** The most the network would pay for these terms. */
export function networkCeiling(world: World, t: TvTalks, ask: Pick<TvTerms, 'clauses' | 'target'>) {
  const wanted = NETWORK_CLAUSES[world.networks[t.networkId].type];
  const dropped = wanted.filter((c) => !ask.clauses.includes(c)).length;
  const softer = t.baseTarget > 0 && ask.target < t.baseTarget * 0.95 ? 0.88 : 1;
  return round500((t.maxFee / (1 + CLAUSE_BONUS * dropped * 1.3)) * softer);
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
  const ceiling = networkCeiling(world, t, ask);
  const target = Math.max(ask.target, t.baseTarget * 0.8);
  if (ask.fee <= ceiling * 1.02) return { status: 'accepted', message: `${net.name}: "We have a deal."`, contract: sign(world, t, { ...ask, target }) };
  if (ask.fee > ceiling * 1.4) t.patience -= 2; else t.patience -= 1;
  if (t.patience <= 0 || t.rounds >= 5) return walk(world, t, `${net.name}: "We're too far apart. Let's talk another time."`);
  const fee = round500(Math.min(ceiling, t.offer.fee + (ceiling - t.offer.fee) * (0.5 + 0.15 * t.rounds)));
  const stuck = fee <= t.offer.fee;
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
  const show = templateOf(world, t.templateId)!;
  const current = contractForTemplate(world, t.templateId);
  // Same network: continue after the current deal. New network: after the current one ends (or tomorrow).
  if (current?.cancelledDay !== undefined) current.endDay = Math.min(current.endDay, world.day);
  const start = current && current.endDay >= world.day ? current.endDay + 1 : world.day + 1;
  const c: TvContract = {
    id: newId(world, 'tv'), promotionId: p.id, networkId: net.id, showTemplateId: show.id,
    feePerEpisode: terms.fee, startDay: start, endDay: start + terms.weeks * 7 - 1, targetRating: terms.target,
    history: current?.networkId === net.id ? current.history.slice(-8) : [], clauses: [...terms.clauses], strikes: 0,
  };
  world.tvContracts[c.id] = c;
  t.status = 'signed';
  for (const o of Object.values(world.tvOffers)) if (o.showTemplateId === show.id && o.status === 'pending') o.status = 'declined';
  addInbox(world, {
    category: 'tv', title: `${show.name} signs with ${net.name}`,
    body: `${formatMoney(terms.fee)} per ${show.kind === 'special' ? 'special' : 'episode'} for ${terms.weeks} weeks, starting ${formatDate(world.startDate, start, false)}.${terms.target ? ` Target rating ${terms.target.toFixed(2)}.` : ''}${terms.clauses.length ? `\nClauses: ${terms.clauses.map((k) => `${CLAUSE_TEXT[k].name} (${CLAUSE_TEXT[k].rule})`).join('; ')}` : ''}`,
  });
  incidentPost(world, `tvsign:${c.id}`, p.id, 'insider', [`{promo} has signed a TV deal with ${net.name} for ${show.name}.`, `Confirmed: ${show.name} is heading to ${net.name}.`], 'positive', {});
  incidentPost(world, `tvsign:${c.id}`, p.id, 'fan', [`${show.name} on ${net.name}?! {promo} is moving up.`, `Finally I can watch {promo} on ${net.name}.`], 'hype', {});
  if (world.press) world.press.relation = round1(clamp(world.press.relation + 2));
  p.popularity[p.homeRegion] = round1(clamp(p.popularity[p.homeRegion] + (net.type === 'broadcast' ? 1 : 0.4)));
  return c;
}

// ------------------------------------------------------------------ living with a deal

function cancel(world: World, c: TvContract, why: string) {
  if (c.cancelledDay !== undefined) return;
  const p = world.promotions[c.promotionId];
  const net = world.networks[c.networkId];
  const show = p.shows.find((s) => s.id === c.showTemplateId);
  c.cancelledDay = world.day;
  c.endDay = Math.min(c.endDay, world.day + 28);
  addInbox(world, { category: 'tv', title: `${net.name} is cancelling ${show?.name}`, body: `${why} The last episode on ${net.name} airs before ${formatDate(world.startDate, c.endDay, false)}. Find another network, or the show goes back to live crowds only.` });
  incidentPost(world, `tvcancel:${c.id}`, p.id, 'insider', [`${net.name} has cancelled ${show?.name}. Bad news for {promo}.`, `Hearing ${net.name} pulled the plug on {promo}'s ${show?.name}.`], 'negative', {});
  incidentPost(world, `tvcancel:${c.id}`, p.id, 'fan', [`They cancelled ${show?.name}?? Where am I supposed to watch now?`, `${net.name} dropping {promo} is a disaster.`], 'negative', {});
  adjustConfidence(world, -4, `${net.name} cancelled ${show?.name}`);
}

/** After one of the player's televised shows: check clauses and ratings. */
export function afterTvShow(world: World, ev: ScheduledEvent) {
  if (ev.promotionId !== world.playerPromotionId || !ev.card) return;
  const c = contractForTemplate(world, ev.templateId);
  if (!c || c.cancelledDay !== undefined) return;
  const net = world.networks[c.networkId];
  const p = me(world);
  const broken: string[] = [];
  for (const k of c.clauses ?? []) {
    if (k === 'family' && ev.card.some((s) => s.kind === 'match' && HARDCORE_TYPES.includes(s.matchType))) broken.push('there was a weapons or cage match on a family-friendly show');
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

export const tvShowKind = (show: ShowTemplate) => (show.kind === 'special' ? 'special' : 'episode');
