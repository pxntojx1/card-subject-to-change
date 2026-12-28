/**
 * How companies rise and fall, for everyone in the world (the player too):
 *
 * - Popularity wears off a little every week; only good shows keep it up.
 * - Prestige follows popularity and the quality of recent shows.
 * - Companies that meet the bar for the next size pay to expand and move up: bigger venues,
 *   pricier tickets, a bigger roster. Those that lose their fans or sit in debt shrink back.
 * - AI owners take out part of the money above what the company needs to run, so the
 *   biggest companies don't pile up cash forever.
 */
import { eventsOf } from './eventindex';
import type { Promotion, PromotionSize, VenueSize, World } from './types';
import { GROWTH, adjustConfidence, growthStatus, sizeLabel } from './progression';
import { addInbox } from './inbox';
import { incidentPost } from './social';
import { REGION_IDS } from './regions';
import { formatMoney, productionOf, showCosts } from './economy';
import { contractForTemplate } from './tv';
import { clamp, mean } from './util';
import { worksFor, activePromotions } from './deals';

const SIZES: PromotionSize[] = ['local', 'regional', 'national', 'global'];

/** What it costs to step up to a size: new crew, offices, touring trucks. */
export const EXPANSION: Record<Exclude<PromotionSize, 'local'>, number> = { regional: 50_000, national: 500_000, global: 5_000_000 };

/** Below this home popularity for half a year, a company shrinks a size. */
export const SHRINK_AT: Record<Exclude<PromotionSize, 'local'>, number> = { regional: 15, national: 33, global: 60 };
/** Weeks of trouble (fans gone or in debt) before a company shrinks. */
export const TROUBLE_WEEKS = 26;

const TICKET: Record<PromotionSize, number> = { local: 15, regional: 25, national: 40, global: 60 };
const VENUE_UP: Record<VenueSize, VenueSize> = { bar: 'hall', hall: 'arena', arena: 'big_arena', big_arena: 'stadium', stadium: 'stadium' };
const VENUE_DOWN: Record<VenueSize, VenueSize> = { bar: 'bar', hall: 'bar', arena: 'hall', big_arena: 'arena', stadium: 'big_arena' };

/** Share of popularity that wears off each week without shows to keep it up. */
const EROSION = 0.0015;

const roster = (world: World, p: Promotion) => Object.values(world.wrestlers).filter((w) => worksFor(w, p.id) && !w.retired);

/** Weekly running costs: salaries plus a week's share of the shows. */
export function weeklyCosts(world: World, p: Promotion) {
  const payroll = roster(world, p).reduce((s, w) => s + (w.contract!.type === 'written' ? w.contract!.amount : 0), 0);
  const shows = p.shows.reduce((s, t) => {
    const c = showCosts(p, { ...t, production: productionOf(p, t) }, Boolean(contractForTemplate(world, t.id)) || (t.kind === 'special' && p.size !== 'local'));
    const perWeek = t.kind === 'taping' || t.frequency === 'once' ? 0 : t.frequency === 'weekly' ? 1 : t.frequency === 'monthly' ? 0.25 : 1 / 52;
    return s + (c.venue + c.crew + c.tv) * perWeek;
  }, 0);
  return payroll + shows;
}

/** Move a company one size up or down: venues, tickets and roster follow. */
export function resize(world: World, p: Promotion, to: PromotionSize) {
  const from = p.size;
  if (from === to) return;
  const up = SIZES.indexOf(to) > SIZES.indexOf(from);
  p.size = to;
  p.grewDay = world.day;
  const step = up ? VENUE_UP : VENUE_DOWN;
  for (const s of p.shows) s.venueSize = step[s.venueSize];
  for (const e of eventsOf(world, p.id)) if (!e.result && !e.taped && e.day > world.day) e.venueSize = step[e.venueSize];
  p.ticketPrice = up ? Math.max(p.ticketPrice, TICKET[to]) : Math.min(p.ticketPrice, TICKET[to]);
  if (p.rosterTarget) p.rosterTarget = Math.round(p.rosterTarget * (up ? 1.2 : 0.85));
  const mine = p.id === world.playerPromotionId;
  const size = sizeLabel(to).toLowerCase();
  if (up) {
    if (mine) {
      adjustConfidence(world, 10, `Grew from ${sizeLabel(from)} to ${sizeLabel(to)}`);
      addInbox(world, {
        category: 'system', title: `${p.name} is now a ${size} promotion`,
        body: `The company has outgrown its ${sizeLabel(from).toLowerCase()} roots. Expanding cost ${formatMoney(EXPANSION[to as keyof typeof EXPANSION])}. Your shows move to bigger venues, tickets go up to at least $${TICKET[to]}, bigger names will take your calls, and costs and salaries go up with it.`,
      });
    } else {
      addInbox(world, { category: 'news', title: `${p.name} is now a ${size} promotion`, body: `${p.name} has expanded from ${sizeLabel(from).toLowerCase()} to ${size}: bigger buildings, a bigger roster and bigger money for talent.` });
    }
    incidentPost(world, `grow:${p.id}:${world.day}`, p.id, 'insider', [
      '{promo} has officially gone {size}. Remarkable growth.',
      'Big news: {promo} is expanding. They are now a {size} promotion.',
    ], 'positive', { size });
    if (mine) incidentPost(world, `growfan:${world.day}`, p.id, 'fan', ['Been watching {promo} since the small rooms. So proud.', '{promo} going {size}? We did it, everyone.'], 'hype', { size });
  } else {
    if (mine) {
      adjustConfidence(world, -10, `Shrank from ${sizeLabel(from)} to ${sizeLabel(to)}`);
      addInbox(world, {
        category: 'system', title: `${p.name} is back to ${size}`,
        body: `Half a year of ${p.money < 0 ? 'debt' : 'falling crowds'} and the company can't keep up its ${sizeLabel(from).toLowerCase()} operation. Shows move to smaller venues and ticket prices come down. Win the fans back to grow again.`,
      });
    } else {
      addInbox(world, { category: 'news', title: `${p.name} downsizes`, body: `${p.name} is cutting back from ${sizeLabel(from).toLowerCase()} to ${size}: smaller venues and a smaller roster.` });
    }
    incidentPost(world, `shrink:${p.id}:${world.day}`, p.id, 'insider', [
      'Hearing {promo} is scaling back. Smaller buildings from here on.',
      'Tough times at {promo}: they are officially downsizing to {size}.',
    ], 'negative', { size });
  }
}

/** Can this AI company step up now? The same bar as the player, minus the owner's say. */
function aiReadyToGrow(world: World, p: Promotion) {
  const st = growthStatus(world, p);
  if (!st) return false;
  const next = GROWTH[p.size as keyof typeof GROWTH].next as keyof typeof EXPANSION;
  // They also want the cost of expanding plus half a year of running costs at the new size.
  return st.checks.filter((c) => !c.label.startsWith('Owner')).every((c) => c.ok) && p.money >= EXPANSION[next] + weeklyCosts(world, p) * 26 * 1.5;
}

/** Recent show quality, for prestige. */
function recentQuality(world: World, p: Promotion) {
  const shows = eventsOf(world, p.id).filter((e) => e.result && e.day >= world.day - 56);
  return shows.length ? mean(shows.map((e) => e.result!.rating)) : undefined;
}

/** Weekly: fans drift, prestige follows, companies grow or shrink, AI owners take their cut. */
export function weeklyGrowth(world: World) {
  for (const p of activePromotions(world)) {
    const mine = p.id === world.playerPromotionId;

    // Popularity wears off a little; shows put it back.
    for (const r of REGION_IDS) p.popularity[r] = clamp(p.popularity[r] * (1 - EROSION));

    // Prestige: how the business sees you, slow to build and slow to lose.
    const q = recentQuality(world, p);
    const target = 0.6 * p.popularity[p.homeRegion] + 0.4 * (q ?? p.popularity[p.homeRegion]);
    p.prestige = Math.round(clamp(p.prestige + (target - p.prestige) * 0.03) * 10) / 10;

    // Trouble: fans gone or in debt.
    const floor = p.size === 'local' ? -1 : SHRINK_AT[p.size];
    const trouble = p.popularity[p.homeRegion] < floor || p.money < 0;
    p.troubleWeeks = trouble ? (p.troubleWeeks ?? 0) + 1 : Math.max(0, (p.troubleWeeks ?? 0) - 2);
    if (p.size !== 'local' && (p.troubleWeeks ?? 0) >= TROUBLE_WEEKS) {
      resize(world, p, SIZES[SIZES.indexOf(p.size) - 1]);
      p.troubleWeeks = 0;
      continue;
    }

    if (mine) continue; // The player's growth is checked with the owner (progression.ts).

    // AI growth.
    if (p.size !== 'global' && (!p.grewDay || world.day - p.grewDay > 180) && aiReadyToGrow(world, p)) {
      const next = GROWTH[p.size as keyof typeof GROWTH].next as keyof typeof EXPANSION;
      p.money -= EXPANSION[next];
      resize(world, p, next);
      continue;
    }

    // Owners take part of what the company doesn't need: everything above a year of running costs.
    const reserve = weeklyCosts(world, p) * 52;
    if (p.money > reserve) p.money -= (p.money - reserve) * 0.02;
  }
}
