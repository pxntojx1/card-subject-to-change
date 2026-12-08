import type { Promotion, TvContract, TvNetwork, TvOffer, World } from './types';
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

export function contractForTemplate(world: World, templateId: string): TvContract | undefined {
  return Object.values(world.tvContracts).find(
    (c) => c.showTemplateId === templateId && c.startDay <= world.day && c.endDay >= world.day,
  );
}

function makeOffer(world: World, c: Pick<TvContract, 'promotionId' | 'networkId' | 'showTemplateId'>, fee: number, target: number, expiresDay: number): TvOffer {
  const offer: TvOffer = {
    id: newId(world, 'offer'), promotionId: c.promotionId, networkId: c.networkId, showTemplateId: c.showTemplateId,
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
  const current = contractForTemplate(world, o.showTemplateId);
  if (current && current.networkId !== o.networkId) current.endDay = world.day;
  const start = current && current.networkId === o.networkId ? current.endDay + 1 : world.day + 1;
  const c: TvContract = {
    id: newId(world, 'tv'), promotionId: o.promotionId, networkId: o.networkId, showTemplateId: o.showTemplateId,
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
    const show = p.shows.find((s) => s.id === c.showTemplateId);
    const isPlayer = p.id === world.playerPromotionId;

    if (day === c.endDay - 28 && c.cancelledDay === undefined) {
      // Already renewed (a later contract exists for the same show)?
      const renewed = Object.values(world.tvContracts).some((o) => o.showTemplateId === c.showTemplateId && o.startDay > c.endDay);
      if (renewed) continue;
      const recent = c.history.slice(-8).map((h) => h.rating);
      const avg = recent.length ? mean(recent) : c.targetRating;
      const perf = c.targetRating > 0 ? avg / c.targetRating : 1;
      if (perf < 0.6) {
        if (isPlayer) addInbox(world, {
          category: 'tv', title: `${net.name} will not renew ${show?.name}`,
          body: `Ratings averaged ${avg.toFixed(2)} against a target of ${c.targetRating.toFixed(2)}. The deal ends in 4 weeks; find another network or the show becomes a live-only event.`,
        });
        continue;
      }
      const fee = Math.round((c.feePerEpisode * clamp(Math.pow(perf, 0.8), 0.7, 1.5)) / 500) * 500;
      const target = Math.round(avg * 0.9 * 100) / 100;
      const offer = makeOffer(world, c, fee, target, c.endDay);
      if (isPlayer) {
        addInbox(world, {
          category: 'tv', title: `${net.name} offers to renew ${show?.name}`,
          body: `New deal: ${fee.toLocaleString('en-US')} per episode for 52 weeks (was ${c.feePerEpisode.toLocaleString('en-US')}). Target rating ${target.toFixed(2)}. Ratings averaged ${avg.toFixed(2)}. Answer before the current deal ends.`,
          ref: { type: 'tv_offer', id: offer.id },
        });
      } else {
        acceptTvOffer(world, offer.id);
      }
    }

    if (day === c.endDay + 1 && isPlayer) {
      const continued = contractForTemplate(world, c.showTemplateId);
      if (!continued) addInbox(world, {
        category: 'tv', title: `${show?.name} is off ${net.name}`,
        body: 'The TV deal has ended. The show will run as a live event without TV money until you sign a new deal.',
      });
    }
  }

  // First day of the month: networks look at the player's untelevised weekly shows.
  if (new Date(Date.parse(`${world.startDate}T00:00:00Z`) + day * 86_400_000).getUTCDate() === 1) {
    const p = world.promotions[world.playerPromotionId];
    for (const show of p.shows.filter((s) => s.kind === 'weekly_tv')) {
      if (contractForTemplate(world, show.id)) continue;
      if (Object.values(world.tvOffers).some((o) => o.showTemplateId === show.id && o.status === 'pending')) continue;
      const candidates = Object.values(world.networks)
        .map((net) => ({ net, viewers: estimateViewers(p, net) }))
        .filter(({ net, viewers }) => tvRating(viewers, net) >= MIN_INTEREST[net.type])
        .sort((a, b) => b.viewers - a.viewers);
      if (!candidates.length || !rng.chance(0.6)) continue;
      const { net, viewers } = candidates[0];
      const fee = fairFee(viewers, net);
      const offer = makeOffer(world, { promotionId: p.id, networkId: net.id, showTemplateId: show.id }, fee,
        Math.round(tvRating(viewers, net) * 0.9 * 100) / 100, day + 14);
      addInbox(world, {
        category: 'tv', title: `${net.name} wants to air ${show.name}`,
        body: `They offer ${fee.toLocaleString('en-US')} per episode for 52 weeks (expected audience ~${Math.round(viewers / 1000)}K). The offer is open for 14 days.`,
        ref: { type: 'tv_offer', id: offer.id },
      });
    }
  }
}
