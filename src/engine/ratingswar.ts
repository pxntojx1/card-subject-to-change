// The ratings war.
//
// Two wrestling shows on TV the same night, in the same places, split the audience. The
// stronger show (popularity where both air, recent quality, star power, what was advertised,
// and whether it went all out) keeps more of its viewers and takes some of the other's. The
// player can move a show to another night, to dodge a rival or to go straight at one, and
// can go all out on a big night. Rivals react: a promotion losing the war moves away or
// spends big; a strong one may come after the player.

import { episodesOf, eventsBetween, lastEpisodes, onDay, removeEvent } from './eventindex';
import { ensureSchedule, rescheduleEvent } from './schedule';
import { activePromotions } from './deals';
import { addInbox } from './inbox';
import { formatDate, weekdayName } from './calendar';
import { HOUSEHOLDS } from './economy';
import { showBuzz, AD_COST } from './promote';
import { drawRating } from './ratings/wrestler';
import { Rng, hashString } from './rng';
import { tapingPlanOf } from './tapings';
import { contractForEvent, contractForTemplate, reachableHouseholds } from './tv';
import type { Promotion, RatingsWarNight, RegionId, ScheduledEvent, ShowTemplate, TvNetwork, World } from './types';
import { clamp, mean } from './util';

/** At equal strength, each show loses this share of the audience the two have in common. */
const SPLIT = 0.3;
/** How long a show must stay on a night before it can move again. */
export const MOVE_COOLDOWN_DAYS = 56;
/** Weeks for the old audience to find a show on its new night. */
const HABIT_DAYS = 28;

/** Average rating of a show's last four episodes (50 if it never aired). */
export function recentQuality(world: World, templateId: string): number {
  const past = lastEpisodes(world, templateId, 4);
  return past.length ? mean(past.map((e) => e.result!.rating)) : 50;
}

const network = (world: World, ev: ScheduledEvent): TvNetwork | undefined => {
  const c = contractForEvent(world, ev);
  return c ? world.networks[c.networkId] : undefined;
};

/** Share of A's potential audience that B's network also reaches. */
export function overlap(a: TvNetwork, b: TvNetwork): number {
  let all = 0;
  let shared = 0;
  for (const [r, reach] of Object.entries(a.reach)) {
    const hh = HOUSEHOLDS[r as RegionId];
    all += hh * reach!;
    shared += hh * Math.min(reach!, b.reach[r as RegionId] ?? 0);
  }
  return all ? shared / all : 0;
}

/** The televised shows of other promotions that air the same night in the same places. */
export function rivalsOn(world: World, ev: ScheduledEvent): { ev: ScheduledEvent; overlap: number }[] {
  const net = network(world, ev);
  if (!net) return [];
  return onDay(world, ev.day)
    .filter((e) => e.promotionId !== ev.promotionId)
    .map((e) => ({ ev: e, net: network(world, e) }))
    .filter((x): x is { ev: ScheduledEvent; net: TvNetwork } => Boolean(x.net))
    .map((x) => ({ ev: x.ev, overlap: overlap(net, x.net) }))
    .filter((x) => x.overlap >= 0.1);
}

function popularityOn(p: Promotion, net: TvNetwork): number {
  let all = 0;
  let pop = 0;
  for (const [r, reach] of Object.entries(net.reach)) {
    const w = HOUSEHOLDS[r as RegionId] * reach!;
    all += w;
    pop += w * p.popularity[r as RegionId];
  }
  return all ? pop / all : 0;
}

/**
 * How hard a show pulls viewers on a contested night: popularity where it airs, recent
 * quality, the stars on the card, advertised matches, and an all-out effort.
 */
export function nightStrength(world: World, ev: ScheduledEvent): number {
  const p = world.promotions[ev.promotionId];
  const net = network(world, ev);
  if (!net) return 0;
  const pop = popularityOn(p, net);
  const card = ev.card ?? [];
  const ids = [...new Set(card.flatMap((s) => (s.kind === 'match' ? s.sides.flat() : s.participants)))];
  const stars = ids.map((id) => drawRating(world.wrestlers[id], ev.region)).sort((a, b) => b - a).slice(0, 3);
  const draw = stars.length ? mean(stars) : pop;
  const quality = recentQuality(world, ev.templateId);
  const buzz = ev.adverts?.length ? showBuzz(world, ev).viewers : 0;
  return Math.pow(Math.max(1, 0.6 * pop + 0.4 * draw), 1.5) * (0.75 + quality / 200) * (1 + buzz) * (ev.allOut ? 1.3 : 1);
}

/** Multiplier on a show's viewers from the shows it airs against (1 = no competition). */
export function competition(world: World, ev: ScheduledEvent): number {
  const mine = nightStrength(world, ev);
  let f = 1;
  for (const r of rivalsOn(world, ev)) {
    const theirs = nightStrength(world, r.ev);
    f *= 1 - SPLIT * r.overlap * (theirs / Math.max(1, mine + theirs)) * 2;
  }
  return clamp(f, 0.5, 1);
}

/** Viewers still learning where a show moved. */
export function habit(world: World, ev: ScheduledEvent): number {
  const t = world.promotions[ev.promotionId]?.shows.find((s) => s.id === ev.templateId);
  if (t?.movedDay === undefined) return 1;
  const since = ev.day - t.movedDay;
  return since >= HABIT_DAYS ? 1 : 0.82 + 0.18 * (since / HABIT_DAYS);
}

/** End of the day: log the player's head-to-head nights. */
export function recordRatingsWar(world: World) {
  const me = world.playerPromotionId;
  for (const ev of onDay(world, world.day)) {
    if (ev.promotionId !== me || !ev.result?.viewers) continue;
    for (const r of rivalsOn(world, ev)) {
      if (!r.ev.result?.viewers) continue;
      const list = (world.ratingsWar ??= []);
      if (list.some((n) => n.eventId === ev.id && n.rivalEventId === r.ev.id)) continue;
      const night: RatingsWarNight = {
        day: world.day, eventId: ev.id, rivalId: r.ev.promotionId, rivalEventId: r.ev.id, rivalShow: r.ev.name,
        mine: ev.result.viewers, theirs: r.ev.result.viewers,
        mineRating: fine(ev.result.viewers, network(world, ev)!), theirsRating: fine(r.ev.result.viewers, network(world, r.ev)!),
        lostMine: Math.round(ev.result.viewers / Math.max(0.5, ev.result.competition ?? 1) - ev.result.viewers),
        lostTheirs: Math.round(r.ev.result.viewers / Math.max(0.5, r.ev.result.competition ?? 1) - r.ev.result.viewers),
      };
      list.push(night);
      if (list.length > 300) list.shift();
      const rec = warRecord(world, night.rivalId);
      // Mark the moments that matter: first night, a lead that changed hands.
      const prev = rec.nights[rec.nights.length - 2];
      const won = wonNight(night);
      if (!prev || wonNight(prev) !== won) {
        addInbox(world, {
          category: 'tv', title: won ? `You beat ${world.promotions[night.rivalId].abbr} head to head` : `${world.promotions[night.rivalId].abbr} won the night`,
          body: `${ev.name} drew a ${night.mineRating.toFixed(2)} rating (${fmt(night.mine)} viewers) against ${night.rivalShow}'s ${night.theirsRating.toFixed(2)} (${fmt(night.theirs)}). Ratings war record: ${rec.wins}-${rec.losses}.`,
        });
      }
    }
  }
}

/** TV rating to three decimals, so close nights still have a winner. */
const fine = (v: number, net: TvNetwork) => Math.round((v / reachableHouseholds(net)) * 100 * 1000) / 1000;

const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1000)}K`);

/** The player won the night on ratings (older saves: on viewers). */
export const wonNight = (n: RatingsWarNight) => (n.mineRating !== undefined ? n.mineRating > n.theirsRating : n.mine > n.theirs);

/** Head-to-head record against one rival. */
export function warRecord(world: World, rivalId: string) {
  const nights = (world.ratingsWar ?? []).filter((n) => n.rivalId === rivalId);
  const wins = nights.filter(wonNight).length;
  let streak = 0;
  for (let i = nights.length - 1; i >= 0; i--) {
    const w = wonNight(nights[i]);
    if (i === nights.length - 1) streak = w ? 1 : -1;
    else if ((streak > 0) === w) streak += w ? 1 : -1;
    else break;
  }
  return { nights, wins, losses: nights.length - wins, streak };
}

/** Every rival the player has faced, most recent first. */
export function warRivals(world: World): string[] {
  const seen: string[] = [];
  for (const n of [...(world.ratingsWar ?? [])].reverse()) if (!seen.includes(n.rivalId)) seen.push(n.rivalId);
  return seen;
}

/** Each night of the week: the TV wrestling that airs where this show airs. */
export function weekGrid(world: World, templateId: string): { dow: number; shows: { pid: string; name: string; overlap: number }[] }[] {
  const p = world.promotions[world.playerPromotionId];
  const c = contractForTemplate(world, templateId);
  const net = c ? world.networks[c.networkId] : undefined;
  return [0, 1, 2, 3, 4, 5, 6].map((dow) => ({
    dow,
    shows: activePromotions(world).filter((o) => o.id !== p.id).flatMap((o) => o.shows
      .filter((s) => s.kind === 'weekly_tv' && s.dayOfWeek === dow)
      .map((s) => {
        const oc = contractForTemplate(world, s.id);
        return { pid: o.id, name: s.name, overlap: net && oc ? overlap(net, world.networks[oc.networkId]) : 0 };
      })
      .filter((x) => x.overlap >= 0.1)),
  }));
}

/** Why a show can't move nights now (undefined = it can). */
export function moveProblem(world: World, t: ShowTemplate, dow: number): string | undefined {
  if (t.kind !== 'weekly_tv') return 'Only weekly TV shows move nights.';
  if (t.dayOfWeek === dow) return 'It already airs that night.';
  if (t.movedDay !== undefined && world.day - t.movedDay < MOVE_COOLDOWN_DAYS)
    return `It moved recently. You can move it again on ${formatDate(world.startDate, t.movedDay + MOVE_COOLDOWN_DAYS, false)}.`;
  const p = world.promotions[world.promotions[world.playerPromotionId].id];
  if (p.shows.some((s) => s !== t && s.frequency === 'weekly' && s.dayOfWeek === dow && s.records?.showId !== t.id)) return 'Another of your weekly shows is on that night.';
  if (tapingPlanOf(p, t.id)?.frequency === 'weekly' && tapingPlanOf(p, t.id)!.dayOfWeek === dow) return 'You tape it that night. Change the taping night first.';
  return undefined;
}

/**
 * Move a weekly show to another night, from next week on. Booked cards move with it;
 * the regulars take a few weeks to follow.
 */
export function moveShowNight(world: World, pid: string, templateId: string, dow: number): string {
  const p = world.promotions[pid];
  const t = p.shows.find((s) => s.id === templateId);
  if (!t) return 'Show not found.';
  const why = pid === world.playerPromotionId ? moveProblem(world, t, dow) : undefined;
  if (why) return why;
  const shift = dow - t.dayOfWeek;
  t.dayOfWeek = dow;
  t.movedDay = world.day;
  const evs = episodesOf(world, t.id).filter((e) => !e.result && e.day > world.day);
  for (const e of evs) {
    let day = e.day + shift;
    if (day <= world.day) day += 7;
    // A taping of this very show can share the date.
    const clash = () => onDay(world, day).some((o) => o !== e && o.promotionId === pid && o.records?.showId !== t.id);
    // An episode already recorded has to air somewhere: the next free night.
    while (e.taped && clash()) day++;
    if (clash()) removeEvent(world, e); else rescheduleEvent(world, e, day);
  }
  if (pid === world.playerPromotionId) ensureSchedule(world);
  return '';
}

/** What going all out costs for this show. */
export const allOutCost = (world: World, ev: ScheduledEvent) => AD_COST[world.promotions[ev.promotionId].size] * 2;

/** Spend big on one night: surprise appearances, a bigger production, more promotion. */
export function goAllOut(world: World, ev: ScheduledEvent): string {
  if (ev.allOut) return 'Already going all out.';
  if (ev.result || ev.day < world.day) return 'That show is over.';
  if (ev.taped) return 'That episode is already recorded.';
  const p = world.promotions[ev.promotionId];
  const cost = allOutCost(world, ev);
  if (p.money < cost) return "You can't afford it.";
  p.money -= cost;
  ev.allOut = cost;
  return '';
}

/** Weekly: AI promotions fight back, or pick a fight. */
export function aiRatingsWar(world: World) {
  const rng = new Rng(hashString(`${world.seed}:war:${world.day}`));
  const me = world.promotions[world.playerPromotionId];
  for (const rivalId of warRivals(world)) {
    const rival = world.promotions[rivalId];
    const rec = warRecord(world, rivalId);
    const last = rec.nights.slice(-6);
    const theyWon = last.filter((n) => !wonNight(n)).length;
    const next = eventsBetween(world, world.day + 1, world.day + 7).find((e) => e.promotionId === rivalId && !e.result && network(world, e));
    if (!next) continue;
    const hit = onDay(world, next.day).some((e) => e.promotionId === me.id && network(world, e));
    if (!hit) continue;
    if (last.length >= 4 && theyWon <= 1 && rng.chance(0.3)) {
      // Losing badly: get out of the way.
      const t = rival.shows.find((s) => s.id === next.templateId)!;
      const free = [0, 1, 2, 3, 4, 5, 6].filter((d) => !activePromotions(world).some((o) => o.shows.some((s) => s.kind === 'weekly_tv' && s.dayOfWeek === d && contractForTemplate(world, s.id))));
      const dow = free.length ? rng.pick(free) : (t.dayOfWeek + 1) % 7;
      moveShowNight(world, rivalId, t.id, dow);
      addInbox(world, { category: 'tv', title: `${rival.abbr} is moving ${t.name}`, body: `After losing the ratings war to you, ${rival.name} is moving ${t.name} to ${weekdayName(dow)}s.` });
    } else if (theyWon < last.length - 1 || rng.chance(0.25)) {
      // A night that matters: they spend.
      next.allOut = AD_COST[rival.size] * 2;
    }
  }
  // A strong rival may come after the player.
  const myShow = me.shows.find((s) => s.kind === 'weekly_tv' && contractForTemplate(world, s.id));
  if (!myShow || !rng.chance(0.03)) return;
  const myNet = world.networks[contractForTemplate(world, myShow.id)!.networkId];
  const attacker = activePromotions(world)
    .filter((o) => o.id !== me.id && o.popularity[me.homeRegion] > me.popularity[me.homeRegion] * 1.2)
    .flatMap((o) => o.shows.filter((s) => s.kind === 'weekly_tv' && s.dayOfWeek !== myShow.dayOfWeek && !o.shows.some((x) => x !== s && x.dayOfWeek === myShow.dayOfWeek))
      .map((s) => ({ o, s, c: contractForTemplate(world, s.id) })))
    .filter((x) => x.c && overlap(world.networks[x.c.networkId], myNet) >= 0.3 && (x.s.movedDay === undefined || world.day - x.s.movedDay > 180))[0];
  if (!attacker) return;
  moveShowNight(world, attacker.o.id, attacker.s.id, myShow.dayOfWeek);
  addInbox(world, {
    category: 'tv', title: `${attacker.o.abbr} is coming after you`,
    body: `${attacker.o.name} is moving ${attacker.s.name} to ${weekdayName(myShow.dayOfWeek)}s, head to head with ${myShow.name}. The ratings war is on.`,
  });
}

