// The world moves on: small companies open and fold, owners sell up, legends retire and new
// champions are crowned. Everything worth remembering goes into the chronicle.

import { eventsOf, removeEvent } from './eventindex';
import type { Promotion, PromotionSize, RegionId, World, Wrestler } from './types';
import { Rng, hashString } from './rng';
import { REGION_IDS, regionName } from './regions';
import { buildPromotion, createTitles, signWrestler, type PromotionDef } from './generate/world';
import { MATCH_STYLE_IDS } from './ratings/styles';
import { drawRating } from './ratings/wrestler';
import { activePromotions, contractsOf, worksFor } from './deals';
import { leaveDeal } from './contracts';
import { retireTitle } from './titles';
import { addInbox } from './inbox';
import { clamp, newId } from './util';
import { formatMoney } from './economy';

export type ChronicleKind = 'founded' | 'closed' | 'owner' | 'legend_retired' | 'world_champion' | 'debut';
export interface ChronicleEntry { day: number; kind: ChronicleKind; text: string; promotionId?: string; wrestlerId?: string }

export function chronicle(world: World, e: ChronicleEntry) {
  const c = (world.chronicle ??= []);
  c.push(e);
  if (c.length > 600) c.splice(0, c.length - 600);
}

const ADJ = ['Pacific', 'Northern', 'Capital', 'Iron', 'Golden', 'Midnight', 'Southern', 'Thunder', 'Union', 'Coastal', 'Steel', 'Red Line', 'Frontier', 'Harbor', 'Summit'];
const NOUN = ['Wrestling', 'Championship Wrestling', 'Pro Wrestling', 'Wrestling Alliance', 'Wrestling Club', 'Grappling Federation', 'Wrestling League'];
const SHOW = ['Uprising', 'Fight Night', 'Rumble Hour', 'Main Event', 'Brawl Live', 'Collision', 'Breakout', 'Showdown'];

/** Initials real companies use: a generated promotion never takes one. */
const REAL = new Set(['UFC', 'WWE', 'WWF', 'WCW', 'ECW', 'AEW', 'TNA', 'NJPW', 'AJPW', 'ROH', 'CMLL', 'AAA', 'NWA', 'MLW', 'GCW', 'PWG', 'WOW', 'NXT', 'CZW', 'AWA', 'USWA', 'SMW', 'GFW', 'NOAH', 'WWA', 'IWA', 'FMW', 'UWF', 'PWA', 'CWA', 'IWGP', 'PFL', 'WBA', 'WBC', 'IBF', 'WBO']);

function abbrOf(name: string, world: World): string {
  const base = name.split(/\s+/).filter((x) => /^[A-Z]/.test(x)).map((x) => x[0]).join('').slice(0, 4) || 'NEW';
  const taken = (a: string) => REAL.has(a) || Object.values(world.promotions).some((p) => p.abbr === a);
  let a = base, i = 2;
  while (taken(a)) a = `${base}${i++}`;
  return a;
}

/** A new company opens in the region with the most free talent per promotion. */
export function foundPromotion(world: World, rng: Rng, region?: RegionId): Promotion | undefined {
  const free = Object.values(world.wrestlers).filter((w) => !w.contract && !w.retired);
  const byRegion = (r: RegionId) => free.filter((w) => w.nationality === r).length / (1 + activePromotions(world).filter((p) => p.homeRegion === r).length);
  const home = region ?? [...REGION_IDS].sort((a, b) => byRegion(b) - byRegion(a))[0];
  const pool = free.filter((w) => w.nationality === home || rng.chance(0.25)).sort((a, b) => drawRating(b, home) - drawRating(a, home));
  if (pool.length < 10) return undefined;
  let name = '';
  for (let i = 0; i < 10 && (!name || Object.values(world.promotions).some((p) => p.name === name)); i++) name = `${rng.pick(ADJ)} ${rng.pick(NOUN)}`;
  const size: PromotionSize = 'local';
  const def: PromotionDef = {
    id: newId(world, 'p'), style: rng.pick(MATCH_STYLE_IDS), name, abbr: abbrOf(name, world), size, home,
    homePop: rng.int(8, 18), money: rng.int(40, 120) * 1000, ticketPrice: 15, rosterSize: 14, talentLevel: 40,
    tv: [[`${rng.pick(SHOW)}`, rng.int(3, 6), 90, null, 0]],
    specials: { name: `${rng.pick(ADJ)} Clash`, dow: 6, minutes: 150, venue: 'hall' },
    weeklyVenue: 'bar',
  };
  const p = buildPromotion(world, def);
  p.shows[0].name = `${p.abbr} ${p.shows[0].name}`;
  p.rosterTarget = 14;
  p.founded = world.day;
  const n = rng.int(10, 14);
  // A mix: a couple of names to sell tickets, the rest hungry kids.
  const picks = [...pool.slice(0, 3), ...pool.slice(3).sort(() => rng.next() - 0.5)].slice(0, n);
  for (const w of picks) signWrestler(w, p, world.day, rng);
  createTitles(world, p);
  chronicle(world, { day: world.day, kind: 'founded', text: `${p.name} (${p.abbr}) opened its doors in ${regionName(home)}.`, promotionId: p.id });
  addInbox(world, { category: 'news', title: `A new promotion: ${p.name}`, body: `${p.name} has opened in ${regionName(home)}, signing ${picks.length} wrestlers. Another place for talent to work, and another rival for fans.` });
  return p;
}

/** A company goes under: everyone is let go, its belts are retired, its shows cancelled. */
export function closePromotion(world: World, p: Promotion, why: string) {
  if (p.id === world.playerPromotionId || p.closed !== undefined) return;
  for (const w of Object.values(world.wrestlers)) {
    if (contractsOf(w).some((c) => c.promotionId === p.id)) leaveDeal(world, w, p.id, 'released');
    if (w.preContract?.promotionId === p.id) delete w.preContract;
    if (w.rivalOffer?.promotionId === p.id) delete w.rivalOffer;
  }
  for (const t of Object.values(world.titles)) if (t.promotionId === p.id && !t.retired) retireTitle(world, t);
  for (const e of [...eventsOf(world, p.id)]) if (!e.result) removeEvent(world, e);
  for (const [id, c] of Object.entries(world.tvContracts)) if (c.promotionId === p.id) delete world.tvContracts[id];
  for (const f of Object.values(world.feuds)) if (f.promotionId === p.id && !f.endedDay) f.endedDay = world.day;
  for (const s of Object.values(world.staff ?? {})) if (s.promotionId === p.id) { delete s.promotionId; s.salary = 0; }
  p.closed = world.day;
  p.shows = [];
  chronicle(world, { day: world.day, kind: 'closed', text: `${p.name} closed its doors ${why}.`, promotionId: p.id });
  addInbox(world, { category: 'news', title: `${p.name} has closed`, body: `${p.name} closed ${why}. Its wrestlers are free agents now.` });
}

/** New owners: money comes in, and sometimes the product changes. */
export function changeOwner(world: World, p: Promotion, rng: Rng, why: string) {
  // Enough to clear the debts and run for a while, whatever the company was worth.
  const fund = { local: 100_000, regional: 600_000, national: 6_000_000, global: 40_000_000 }[p.size];
  const cash = Math.round((fund + Math.max(0, -p.money) * 1.2) * rng.range(0.8, 1.3) / 1000) * 1000;
  p.money += cash;
  p.brokeWeeks = 0;
  let change = '';
  if (rng.chance(0.4)) {
    const to = rng.pick(MATCH_STYLE_IDS.filter((s) => s !== p.matchStyle));
    p.matchStyle = to;
    change = ' The new owners want a different product in the ring.';
  }
  if (rng.chance(0.3)) { p.contractPolicy = rng.pick(['exclusive', 'mixed', 'open'] as const); change += ' Contracts will be handled differently.'; }
  chronicle(world, { day: world.day, kind: 'owner', text: `${p.name} changed hands ${why}.${change}`, promotionId: p.id });
  addInbox(world, { category: 'news', title: `${p.name} has new owners`, body: `${p.name} was sold ${why}, bringing in ${formatMoney(cash)}.${change}` });
}

/** Weekly: money trouble ends companies (or brings new owners); now and then a new one opens. */
export function weeklyHistory(world: World) {
  const rng = new Rng(hashString(`${world.seed}:history:${world.day}`));
  world.startingPromotions ??= activePromotions(world).length;
  for (const p of activePromotions(world)) {
    if (p.id === world.playerPromotionId) continue;
    p.brokeWeeks = p.money < 0 ? (p.brokeWeeks ?? 0) + 1 : 0;
    const roster = Object.values(world.wrestlers).filter((w) => worksFor(w, p.id)).length;
    if ((p.brokeWeeks ?? 0) >= 20 || (roster < 4 && world.day - (p.founded ?? -999) > 90)) {
      // Small companies fold; big ones are worth buying.
      if (p.size === 'local' || p.size === 'regional' && rng.chance(0.5)) closePromotion(world, p, (p.brokeWeeks ?? 0) >= 20 ? 'after months in debt' : 'with nobody left to book');
      else changeOwner(world, p, rng, 'to pay off its debts');
    } else if (p.size === 'local' && world.day - (p.founded ?? -999) > 365 && rng.chance(p.popularity[p.homeRegion] < 12 ? 0.003 : 0.0008)) {
      // Small promoters burn out or lose their building.
      closePromotion(world, p, rng.chance(0.5) ? 'when the owner walked away' : 'after losing its building');
    } else if (rng.chance(0.0006)) changeOwner(world, p, rng, 'in a surprise deal');
  }
  // Openings: more likely when companies have closed and talent sits idle.
  const active = activePromotions(world).length;
  const idle = Object.values(world.wrestlers).filter((w) => !w.contract && !w.retired).length;
  const chance = (active < world.startingPromotions ? 0.04 : 0.006) * clamp(idle / 120, 0.3, 2);
  if (active < world.startingPromotions + 4 && rng.chance(chance)) foundPromotion(world, rng);
}

/** Retirement of someone the business will remember. */
export function noteRetirement(world: World, w: Wrestler) {
  if (Math.max(...Object.values(w.popularity)) < 70) return;
  chronicle(world, { day: world.day, kind: 'legend_retired', text: `${w.name} retired.`, wrestlerId: w.id });
}

/** A new top champion in one of the big companies. */
export function noteChampion(world: World, titleId: string, holders: string[]) {
  const t = world.titles[titleId];
  const p = t && world.promotions[t.promotionId];
  if (!t || !p || t.division !== 'world' || (p.size !== 'national' && p.size !== 'global')) return;
  chronicle(world, { day: world.day, kind: 'world_champion', text: `${holders.map((id) => world.wrestlers[id]?.name).join(' & ')} won the ${t.name}.`, promotionId: p.id, wrestlerId: holders[0] });
}

/** A blue-chip prospect breaks into the business. */
export function noteDebut(world: World, w: Wrestler) {
  if (w.hidden.potential < 85) return;
  chronicle(world, { day: world.day, kind: 'debut', text: `${w.name} made their debut. Scouts say they could be special.`, wrestlerId: w.id });
}
