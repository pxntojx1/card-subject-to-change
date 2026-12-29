import type { DealKind, Promotion, ScheduledEvent, ShowTemplate, TvContract, TvNetwork, TvOffer, World } from './types';
import { eventsOf } from './eventindex';
import type { Rng } from './rng';
import { HOUSEHOLDS } from './economy';
import { clamp, mean, newId } from './util';
import { addInbox } from './inbox';

/**
 * TV MODEL
 * --------
 * viewers  = Σ_regions households · reach% · share
 * share    = 6% · (promotion popularity / 100)^1.5 · (0.75 + 0.5 · recentQuality / 100)
 * rating   = viewers / reachable households · 100   (shown like a Nielsen-style rating)
 *
 * Networks pay a fee per episode. ~4 weeks before a deal ends the network
 * compares the average rating with its target and offers a renewal
 * (better or worse money) or cancels.
 */

export function reachableHouseholds(net: TvNetwork): number {
  let total = 0;
  for (const [r, reach] of Object.entries(net.reach)) total += HOUSEHOLDS[r as keyof typeof HOUSEHOLDS] * 1e6 * (reach! / 100);
  return total;
}

export function estimateViewers(p: Promotion, net: TvNetwork, recentQuality = 50): number {
  let viewers = 0;
  for (const [r, reach] of Object.entries(net.reach)) {
    const region = r as keyof typeof HOUSEHOLDS;
    const share = 0.06 * Math.pow(p.popularity[region] / 100, 1.5) * (0.75 + (0.5 * recentQuality) / 100);
    viewers += HOUSEHOLDS[region] * 1e6 * (reach! / 100) * share;
  }
  return Math.round(viewers);
}

export function tvRating(viewers: number, net: TvNetwork): number {
  return Math.round((viewers / reachableHouseholds(net)) * 100 * 100) / 100;
}

/** What a network would pay per episode for a given audience. */
export function fairFee(viewers: number, net: TvNetwork): number {
  return Math.round((viewers * 0.3 * (net.prestige / 60)) / 500) * 500;
}

/** Minimum expected rating a network accepts when offering a new deal. */
const MIN_INTEREST: Record<TvNetwork['type'], number> = {
  broadcast: 2.0, cable: 1.0, streaming: 0.3, local: 0.2, ppv: 0,
};

export function initTvTargets(world: World) {
  for (const c of Object.values(world.tvContracts)) {
    const net = world.networks[c.networkId];
    const p = world.promotions[c.promotionId];
    c.targetRating = Math.round(tvRating(estimateViewers(p, net), net) * 0.9 * 100) / 100;
  }
}

/** Most shows a week a network finds room for. Only streaming services take specials, and those by the month. */
export const NETWORK_ROOM: Record<TvNetwork['type'], number> = { broadcast: 2, cable: 3, streaming: 4, local: 2, ppv: 0 };
export const SPECIALS_ROOM = 2;
export const roomFor = (net: TvNetwork, covers: DealKind) => (covers === 'specials' ? (net.type === 'streaming' ? SPECIALS_ROOM : 0) : NETWORK_ROOM[net.type]);

/** The TV shows a company wants on the air, in the order they get a place in its deal. */
export const tvShows = (p: Promotion): ShowTemplate[] => p.shows.filter((s) => s.kind === 'weekly_tv' && !s.offTv);

/** A company's running deal for its TV shows or its specials. */
export function dealOf(world: World, promotionId: string, covers: DealKind): TvContract | undefined {
  return Object.values(world.tvContracts).find((c) => c.promotionId === promotionId && c.covers === covers && c.startDay <= world.day && c.endDay >= world.day);
}

/** A deal already signed that starts when the current one ends. */
export function nextDealOf(world: World, promotionId: string, covers: DealKind): TvContract | undefined {
  return Object.values(world.tvContracts).find((c) => c.promotionId === promotionId && c.covers === covers && c.startDay > world.day);
}

/** The shows a TV deal puts on the air: the first ones on the list, as many as the network takes. */
export const showsOn = (world: World, c: TvContract): ShowTemplate[] => tvShows(world.promotions[c.promotionId]).slice(0, c.shows);

/** The deal a show goes out under, if it does. */
export function contractForTemplate(world: World, templateId: string): TvContract | undefined {
  for (const c of Object.values(world.tvContracts)) {
    if (c.startDay > world.day || c.endDay < world.day) continue;
    const p = world.promotions[c.promotionId];
    if (c.covers === 'tv' ? showsOn(world, c).some((s) => s.id === templateId) : p.shows.some((s) => s.id === templateId && s.kind === 'special')) return c;
  }
  return undefined;
}

/** The days a month's worth of specials is counted over. */
const MONTH = 27;

/**
 * The deal one night goes out under. A specials deal pays for so many a month: any extra ones
 * that close together are sold on PPV instead.
 */
export function contractForEvent(world: World, ev: ScheduledEvent): TvContract | undefined {
  if (ev.kind === 'weekly_tv') return contractForTemplate(world, ev.templateId);
  if (ev.kind !== 'special') return undefined;
  const c = dealOf(world, ev.promotionId, 'specials');
  if (!c) return undefined;
  const paid = new Set(c.history.map((h) => h.day));
  if (paid.has(ev.day)) return c;
  const next = eventsOf(world, ev.promotionId).filter((e) => e.kind === 'special' && !e.result && e.day <= ev.day && e.day >= world.day).map((e) => e.day).sort((a, b) => a - b);
  for (const day of next.length ? next : [ev.day]) {
    if ([...paid].filter((d) => d < day && d >= day - MONTH).length < c.shows) paid.add(day);
  }
  return paid.has(ev.day) ? c : undefined;
}

/** What a deal is called in the news and the inbox. */
export const dealName = (covers: DealKind) => (covers === 'specials' ? 'special events deal' : 'TV deal');

/** Deals from before they covered a whole company: one show each. */
type ShowDeal = TvContract & { showTemplateId?: string };

/**
 * One deal per company for its TV and one for its specials. Saves and databases with a deal for
 * each show keep the best one: it takes in every show that was on the air, for the same money in all.
 */
export function mergeDeals(world: World) {
  const old = (Object.values(world.tvContracts) as ShowDeal[]).filter((c) => c.showTemplateId !== undefined);
  if (!old.length) return;
  for (const c of old) delete world.tvContracts[c.id];
  for (const p of Object.values(world.promotions)) for (const covers of ['tv', 'specials'] as DealKind[]) {
    const mine = old.filter((c) => c.promotionId === p.id && c.endDay >= world.day
      && p.shows.some((s) => s.id === c.showTemplateId && (s.kind === 'special') === (covers === 'specials')));
    if (!mine.length) continue;
    const best = (list: ShowDeal[]) => [...list].sort((a, b) => b.feePerEpisode - a.feePerEpisode)[0];
    const join = (list: ShowDeal[]) => {
      // One deal for each show, the first to start.
      const each = [...new Map([...list].sort((a, b) => b.startDay - a.startDay).map((c) => [c.showTemplateId, c])).values()];
      const { showTemplateId: _, ...main } = best(each);
      const c: TvContract = {
        ...main, covers, shows: covers === 'tv' ? each.length : 1,
        feePerEpisode: each.length === 1 ? main.feePerEpisode : Math.round(mean(each.map((x) => x.feePerEpisode)) / 500) * 500 || main.feePerEpisode,
      };
      world.tvContracts[c.id] = c;
      return c;
    };
    const running = mine.filter((c) => c.startDay <= world.day);
    const later = mine.filter((c) => c.startDay > world.day);
    const now = running.length ? join(running) : undefined;
    if (later.length && (!now || later.some((c) => running.some((r) => r.showTemplateId === c.showTemplateId)))) {
      const next = join(later);
      if (now) next.startDay = Math.max(next.startDay, now.endDay + 1);
    }
    // A show that wasn't on the air stays off it.
    if (covers === 'tv') for (const s of p.shows) if (s.kind === 'weekly_tv' && !mine.some((c) => c.showTemplateId === s.id)) s.offTv = true;
  }
  for (const [id, o] of Object.entries(world.tvOffers)) if (!('covers' in o)) delete world.tvOffers[id];
  delete world.tvTalks;
}

function makeOffer(world: World, c: Pick<TvContract, 'promotionId' | 'networkId' | 'covers' | 'shows'>, fee: number, target: number, expiresDay: number): TvOffer {
  const offer: TvOffer = {
    id: newId(world, 'offer'), promotionId: c.promotionId, networkId: c.networkId, covers: c.covers, shows: c.shows,
    feePerEpisode: fee, lengthWeeks: 52, targetRating: target, expiresDay, status: 'pending',
  };
  world.tvOffers[offer.id] = offer;
  return offer;
}

export function acceptTvOffer(world: World, offerId: string) {
  const o = world.tvOffers[offerId];
  if (!o || o.status !== 'pending') return;
  o.status = 'accepted';
  // A renewal continues the current deal; a new deal starts tomorrow.
  const current = dealOf(world, o.promotionId, o.covers);
  if (current && current.networkId !== o.networkId) current.endDay = world.day;
  const start = current && current.networkId === o.networkId ? current.endDay + 1 : world.day + 1;
  const c: TvContract = {
    id: newId(world, 'tv'), promotionId: o.promotionId, networkId: o.networkId, covers: o.covers, shows: o.shows,
    feePerEpisode: o.feePerEpisode, startDay: start, endDay: start + o.lengthWeeks * 7 - 1,
    targetRating: o.targetRating, history: current?.networkId === o.networkId ? current.history.slice(-8) : [],
  };
  world.tvContracts[c.id] = c;
}

export function declineTvOffer(world: World, offerId: string) {
  const o = world.tvOffers[offerId];
  if (o && o.status === 'pending') o.status = 'declined';
}

/** Daily TV business: renewals, expirations, new interest. */
export function processTv(world: World, rng: Rng) {
  const day = world.day;
  for (const o of Object.values(world.tvOffers)) {
    if (o.status === 'pending' && day > o.expiresDay) o.status = 'expired';
  }

  for (const c of Object.values(world.tvContracts)) {
    const p = world.promotions[c.promotionId];
    const net = world.networks[c.networkId];
    const deal = dealName(c.covers);
    const per = c.covers === 'specials' ? 'special' : 'episode';
    const isPlayer = p.id === world.playerPromotionId;

    if (day === c.endDay - 28 && c.cancelledDay === undefined) {
      // Already renewed (a later contract exists for the same show)?
      if (nextDealOf(world, p.id, c.covers)) continue;
      const recent = c.history.slice(-8).map((h) => h.rating);
      const avg = recent.length ? mean(recent) : c.targetRating;
      const perf = c.targetRating > 0 ? avg / c.targetRating : 1;
      if (perf < 0.6) {
        if (isPlayer) addInbox(world, {
          category: 'tv', title: `${net.name} will not renew your ${deal}`,
          body: `Ratings averaged ${avg.toFixed(2)} against a target of ${c.targetRating.toFixed(2)}. The deal ends in 4 weeks; find another network before then.`,
        });
        continue;
      }
      const fee = Math.round((c.feePerEpisode * clamp(Math.pow(perf, 0.8), 0.7, 1.5)) / 500) * 500;
      const target = Math.round(avg * 0.9 * 100) / 100;
      const offer = makeOffer(world, c, fee, target, c.endDay);
      if (isPlayer) {
        addInbox(world, {
          category: 'tv', title: `${net.name} offers to renew your ${deal}`,
          body: `New deal: ${fee.toLocaleString('en-US')} per ${per} for 52 weeks (was ${c.feePerEpisode.toLocaleString('en-US')}). ${c.covers === 'tv' ? `Target rating ${target.toFixed(2)}. ` : ''}Ratings averaged ${avg.toFixed(2)}. Answer before the current deal ends.`,
          ref: { type: 'tv_offer', id: offer.id },
        });
      } else {
        acceptTvOffer(world, offer.id);
      }
    }

    if (day === c.endDay + 1 && isPlayer && c.leftDay === undefined) {
      if (!dealOf(world, p.id, c.covers)) addInbox(world, {
        category: 'tv', title: `Your ${deal} with ${net.name} is over`,
        body: c.covers === 'specials' ? 'Your special events are sold on PPV again until you sign a new deal.' : 'Your TV shows play to live crowds only, without TV money, until you sign a new deal.',
      });
    }
  }

  // First day of the month: networks look at the player's TV shows when there's no deal.
  if (new Date(Date.parse(`${world.startDate}T00:00:00Z`) + day * 86_400_000).getUTCDate() === 1) {
    const p = world.promotions[world.playerPromotionId];
    const want = tvShows(p).length;
    if (!want || dealOf(world, p.id, 'tv') || nextDealOf(world, p.id, 'tv')) return;
    if (Object.values(world.tvOffers).some((o) => o.covers === 'tv' && o.promotionId === p.id && o.status === 'pending')) return;
    const candidates = Object.values(world.networks)
      .map((net) => ({ net, viewers: estimateViewers(p, net) }))
      .filter(({ net, viewers }) => roomFor(net, 'tv') > 0 && (world.tvCooldown?.[net.id] ?? -1) <= day && tvRating(viewers, net) >= MIN_INTEREST[net.type])
      .sort((a, b) => b.viewers - a.viewers);
    if (!candidates.length || !rng.chance(0.6)) return;
    const { net, viewers } = candidates[0];
    const fee = fairFee(viewers, net);
    const shows = Math.min(want, roomFor(net, 'tv'));
    const offer = makeOffer(world, { promotionId: p.id, networkId: net.id, covers: 'tv', shows }, fee,
      Math.round(tvRating(viewers, net) * 0.9 * 100) / 100, day + 14);
    addInbox(world, {
      category: 'tv', title: `${net.name} wants ${p.abbr} on the air`,
      body: `They offer ${fee.toLocaleString('en-US')} per episode for 52 weeks (expected audience ~${Math.round(viewers / 1000)}K). The offer is open for 14 days.`,
      ref: { type: 'tv_offer', id: offer.id },
    });
  }
}
